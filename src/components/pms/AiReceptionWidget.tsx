import type { RealtimeSession } from "@openai/agents/realtime";
import { useServerFn } from "@tanstack/react-start";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { receptionInstructions } from "../../ai-reception/instructions.ts";
import { createAvailabilityTool } from "../../ai-reception/tools/availability-tool.ts";
import { createPricingTool } from "../../ai-reception/tools/pricing-tool.ts";
import { errorMessage } from "../../lib/format.ts";
import { getAiPrices, getAiRoomAvailability, startAiReceptionSession } from "../../server/functions/ai-reception.ts";
import { Icon } from "../Icon.tsx";
import { aiChatMessages, type AiChatMessage } from "./ai-reception-chat.ts";

type ConnectionState = "idle" | "connecting" | "connected" | "error";

const MICROPHONE_IDLE_TIMEOUT_MS = 30_000;
const SESSION_IDLE_TIMEOUT_MS = 10 * 60_000;

function realtimeErrorMessage(value: unknown): string {
  let current = value;
  for (let depth = 0; depth < 4; depth += 1) {
    if (current instanceof Error) return current.message;
    if (!current || typeof current !== "object") break;
    if ("message" in current && typeof current.message === "string") return current.message;
    if (!("error" in current)) break;
    current = current.error;
  }
  return "Die Realtime-Verbindung hat einen unbekannten Fehler gemeldet.";
}

export function AiReceptionWidget({ configured }: { configured: boolean }) {
  const startSession = useServerFn(startAiReceptionSession);
  const loadAvailability = useServerFn(getAiRoomAvailability);
  const loadPrices = useServerFn(getAiPrices);
  const sessionRef = useRef<RealtimeSession | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const microphoneTimeoutRef = useRef<number | null>(null);
  const sessionTimeoutRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ConnectionState>("idle");
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [muted, setMuted] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [activity, setActivity] = useState("Bereit für Text- oder Sprachchat.");
  const [error, setError] = useState<string | null>(null);

  function clearMicrophoneTimeout() {
    if (microphoneTimeoutRef.current !== null) {
      window.clearTimeout(microphoneTimeoutRef.current);
      microphoneTimeoutRef.current = null;
    }
  }

  function clearSessionTimeout() {
    if (sessionTimeoutRef.current !== null) {
      window.clearTimeout(sessionTimeoutRef.current);
      sessionTimeoutRef.current = null;
    }
  }

  function muteMicrophone(reason: string) {
    clearMicrophoneTimeout();
    const session = sessionRef.current;
    if (!session || session.muted !== false) return;
    session.mute(true);
    setMuted(true);
    setActivity(reason);
  }

  function endInactiveSession() {
    clearMicrophoneTimeout();
    clearSessionTimeout();
    sessionRef.current?.close();
    sessionRef.current = null;
    setState("idle");
    setVoiceEnabled(false);
    setMuted(true);
    setSpeaking(false);
    setBusy(false);
    setActivity("Sitzung nach 10 Minuten ohne Aktivität automatisch beendet.");
  }

  function refreshSessionTimeout() {
    clearSessionTimeout();
    sessionTimeoutRef.current = window.setTimeout(endInactiveSession, SESSION_IDLE_TIMEOUT_MS);
  }

  function armMicrophoneTimeout() {
    clearMicrophoneTimeout();
    microphoneTimeoutRef.current = window.setTimeout(() => {
      muteMicrophone("Mikrofon nach 30 Sekunden ohne Sprache automatisch ausgeschaltet.");
    }, MICROPHONE_IDLE_TIMEOUT_MS);
  }

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) muteMicrophone("Mikrofon beim Verlassen des Tabs automatisch ausgeschaltet.");
    };
    const handlePageHide = () => {
      clearMicrophoneTimeout();
      clearSessionTimeout();
      sessionRef.current?.close();
      sessionRef.current = null;
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      handlePageHide();
    };
  }, []);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);

  function stop() {
    clearMicrophoneTimeout();
    clearSessionTimeout();
    sessionRef.current?.close();
    sessionRef.current = null;
    setState("idle");
    setVoiceEnabled(false);
    setMuted(true);
    setSpeaking(false);
    setBusy(false);
    setInput("");
    setMessages([]);
    setActivity("Sitzung beendet; der lokale Chatverlauf wurde verworfen.");
  }

  function closePanel() {
    if (sessionRef.current) stop();
    setOpen(false);
  }

  async function start(forceText = false) {
    if (!configured) {
      setError("Bitte zuerst OPENAI_API_KEY konfigurieren.");
      return;
    }
    const canUseVoice = !forceText && typeof window !== "undefined" && window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia);
    sessionRef.current?.close();
    sessionRef.current = null;
    setState("connecting");
    setVoiceEnabled(canUseVoice);
    setMuted(true);
    setMessages([]);
    setError(null);
    setActivity("Sicherer Chat wird aufgebaut …");
    try {
      const credential = await startSession();
      const { RealtimeAgent, RealtimeSession, tool } = await import("@openai/agents/realtime");
      const availabilityTool = createAvailabilityTool({ tool, loadAvailability, reportError: setError });
      const priceTool = createPricingTool({ tool, loadPrices, reportError: setError });
      const agent = new RealtimeAgent({
        name: "PMS KI-Rezeption",
        voice: credential.voice,
        instructions: receptionInstructions(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date())),
        tools: [availabilityTool, priceTool],
      });
      const session = new RealtimeSession(agent, {
        model: credential.model,
        transport: canUseVoice ? "webrtc" : "websocket",
        historyStoreAudio: false,
        tracingDisabled: true,
        config:
          canUseVoice
            ? {
                outputModalities: ["audio"],
                reasoning: { effort: "low" },
                audio: {
                  input: {
                    noiseReduction: { type: "near_field" },
                    transcription: {
                      model: "gpt-4o-transcribe",
                      language: "de",
                    },
                    turnDetection: { type: "semantic_vad", eagerness: "auto", createResponse: true, interruptResponse: true },
                  },
                  output: { voice: credential.voice },
                },
              }
            : { outputModalities: ["text"], reasoning: { effort: "low" } },
      });
      sessionRef.current = session;
      session.on("history_updated", (history) => setMessages(aiChatMessages(history)));
      session.on("transport_event", (event) => {
        if (event.type === "input_audio_buffer.speech_started") {
          clearMicrophoneTimeout();
          refreshSessionTimeout();
        }
        if (event.type === "input_audio_buffer.speech_stopped") {
          session.mute(true);
          setMuted(true);
          setActivity("Spracheingabe erkannt – Mikrofon automatisch ausgeschaltet.");
        }
      });
      session.on("agent_start", () => {
        refreshSessionTimeout();
        setBusy(true);
      });
      session.on("agent_end", () => {
        refreshSessionTimeout();
        setBusy(false);
        setActivity(canUseVoice && !session.muted ? "Mikrofon aktiv – ich höre zu." : "Bereit für Ihre nächste Nachricht.");
      });
      session.on("agent_tool_start", (_context, _agent, calledTool) => {
        setActivity(calledTool.name === "preise_ermitteln" ? "Zimmerpreise werden gelesen …" : "Zimmerverfügbarkeit wird geprüft …");
      });
      session.on("agent_tool_end", () => setActivity("PMS-Abfrage abgeschlossen."));
      session.on("audio_start", () => setSpeaking(true));
      session.on("audio_stopped", () => setSpeaking(false));
      session.on("audio_interrupted", () => {
        setSpeaking(false);
        setActivity("Antwort unterbrochen – ich höre zu.");
      });
      session.on("error", (event) => {
        setState("error");
        setBusy(false);
        setError(`KI-Rezeption: ${realtimeErrorMessage(event)}`);
      });
      await session.connect({ apiKey: credential.clientSecret, model: credential.model });
      if (canUseVoice) session.mute(true);
      setState("connected");
      refreshSessionTimeout();
      setActivity(canUseVoice ? "Verbunden – schreiben oder Mikrofon aktivieren." : "Textchat verbunden; Sprache benötigt localhost oder HTTPS.");
    } catch (cause) {
      clearMicrophoneTimeout();
      clearSessionTimeout();
      sessionRef.current?.close();
      sessionRef.current = null;
      if (canUseVoice) {
        setVoiceEnabled(false);
        setActivity("Mikrofon nicht verfügbar; Textchat wird aufgebaut …");
        await start(true);
        return;
      }
      setState("error");
      setBusy(false);
      setError(errorMessage(cause));
      setActivity("Sitzung konnte nicht gestartet werden.");
    }
  }

  function sendText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || state !== "connected" || busy) return;
    try {
      sessionRef.current?.sendMessage(text);
      refreshSessionTimeout();
      setInput("");
      setBusy(true);
      setError(null);
      setActivity("Antwort wird erstellt …");
    } catch (cause) {
      setBusy(false);
      setError(`Nachricht konnte nicht gesendet werden: ${errorMessage(cause)}`);
    }
  }

  function toggleMute() {
    if (!voiceEnabled) return;
    const next = !muted;
    sessionRef.current?.mute(next);
    setMuted(next);
    if (next) clearMicrophoneTimeout();
    else {
      armMicrophoneTimeout();
      refreshSessionTimeout();
    }
    setActivity(next ? "Mikrofon stummgeschaltet." : "Mikrofon aktiv – ich höre zu.");
  }

  return (
    <aside className={`ai-reception${open ? " open" : ""}`} aria-label="KI-Rezeption">
      {open && (
        <div className="ai-reception-panel">
          <div className="ai-reception-head">
            <div>
              <strong>KI-Rezeption</strong>
              <span>Text oder Sprache · nur Verfügbarkeit und Preise</span>
            </div>
            <button type="button" className="icon-btn" aria-label="KI-Rezeption schließen" onClick={closePanel}>×</button>
          </div>
          <div className={`ai-reception-state ${state}`} aria-live="polite">
            <span className={speaking || busy ? "speaking" : ""} aria-hidden="true" />
            <p>{activity}</p>
          </div>
          {!configured && !error && <p className="ai-reception-error">OPENAI_API_KEY ist noch nicht konfiguriert.</p>}
          {error && <p className="ai-reception-error" role="alert">{error}</p>}
          {state === "connected" && (
            <>
              <div className="ai-reception-chat" aria-live="polite">
                {messages.length === 0 && (
                  <p className="ai-reception-chat-empty">
                    Fragen Sie per Text oder Mikrofon nach einem freien Zimmer oder dem Übernachtungspreis.
                  </p>
                )}
                {messages.map((message) => (
                  <p className={`ai-reception-message ${message.role}`} key={message.id}>
                    <span>{message.role === "user" ? "Sie" : "KI-Rezeption"}</span>
                    {message.text}
                  </p>
                ))}
                <div ref={messagesEndRef} />
              </div>
              <form className="ai-reception-chat-form" onSubmit={sendText}>
                <label className="sr-only" htmlFor="ai-reception-message">Nachricht</label>
                <input
                  id="ai-reception-message"
                  value={input}
                  maxLength={1_000}
                  placeholder={muted ? "Nachricht schreiben …" : "Mikrofon aktiv …"}
                  autoComplete="off"
                  onChange={(event) => setInput(event.target.value)}
                />
                <button
                  type="button"
                  className={`ai-reception-microphone${!muted ? " active" : ""}`}
                  aria-label={muted ? "Mikrofon aktivieren" : "Mikrofon stummschalten"}
                  aria-pressed={!muted}
                  title={voiceEnabled ? (muted ? "Mikrofon aktivieren" : "Mikrofon stummschalten") : "Mikrofon benötigt localhost oder HTTPS"}
                  disabled={!voiceEnabled}
                  onClick={toggleMute}
                >
                  <Icon name={muted ? "microphone" : "microphone-active"} size={19} />
                </button>
                <button type="submit" className="ai-reception-send" aria-label="Nachricht senden" disabled={!input.trim() || busy}>
                  <Icon name="send" size={19} />
                </button>
              </form>
            </>
          )}
          <div className="ai-reception-actions">
            {state !== "connected" ? (
              <button type="button" className="btn" disabled={state === "connecting" || !configured} onClick={() => void start()}>
                {state === "connecting" ? "Chat verbindet …" : "Chat starten"}
              </button>
            ) : (
              <button type="button" className="btn secondary" onClick={stop}>Sitzung beenden</button>
            )}
          </div>
          <p className="ai-reception-privacy">Audio und Chat werden nicht im PMS gespeichert. Das Mikrofon schaltet sich nach einer Spracheingabe, nach 30 Sekunden Stille oder beim Tabwechsel automatisch aus. Die Sitzung endet nach 10 Minuten ohne Aktivität. Buchungen sind nicht möglich.</p>
        </div>
      )}
      <button type="button" className="ai-reception-trigger" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M4 5h16v11H9l-5 4z" />
          <path d="M8 9h8M8 12h5" />
        </svg>
        KI-Rezeption
      </button>
    </aside>
  );
}
