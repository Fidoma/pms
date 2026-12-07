import type { RealtimeSession } from "@openai/agents/realtime";
import { useServerFn } from "@tanstack/react-start";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { receptionInstructions } from "../../ai-reception/instructions.ts";
import { createAvailabilityTool } from "../../ai-reception/tools/availability-tool.ts";
import { createPricingTool } from "../../ai-reception/tools/pricing-tool.ts";
import { errorMessage } from "../../lib/format.ts";
import { getAiPrices, getAiRoomAvailability, startAiReceptionSession } from "../../server/functions/ai-reception.ts";
import { aiChatMessages, type AiChatMessage } from "./ai-reception-chat.ts";

type ConnectionState = "idle" | "connecting" | "connected" | "error";
type SessionMode = "chat" | "voice";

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
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ConnectionState>("idle");
  const [mode, setMode] = useState<SessionMode | null>(null);
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [activity, setActivity] = useState("Bereit für Text- oder Sprachchat.");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => sessionRef.current?.close(), []);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);

  function stop() {
    sessionRef.current?.close();
    sessionRef.current = null;
    setState("idle");
    setMode(null);
    setMuted(false);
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

  async function start(nextMode: SessionMode) {
    if (!configured) {
      setError("Bitte zuerst OPENAI_API_KEY konfigurieren.");
      return;
    }
    if (nextMode === "voice" && !navigator.mediaDevices?.getUserMedia) {
      setError("Sprachchat benötigt localhost oder HTTPS. Der Textchat funktioniert auch hier.");
      return;
    }
    sessionRef.current?.close();
    sessionRef.current = null;
    setState("connecting");
    setMode(nextMode);
    setMessages([]);
    setError(null);
    setActivity(nextMode === "chat" ? "Sicherer Textchat wird aufgebaut …" : "Sichere Sprachsitzung wird aufgebaut …");
    try {
      const credential = await startSession();
      const { RealtimeAgent, RealtimeSession, tool } = await import("@openai/agents/realtime");
      const availabilityTool = createAvailabilityTool({ tool, loadAvailability, reportError: setError });
      const priceTool = createPricingTool({ tool, loadPrices, reportError: setError });
      const agent = new RealtimeAgent({
        name: "PMS KI-Rezeption",
        voice: credential.voice,
        instructions: receptionInstructions,
        tools: [availabilityTool, priceTool],
      });
      const session = new RealtimeSession(agent, {
        model: credential.model,
        transport: nextMode === "chat" ? "websocket" : "webrtc",
        historyStoreAudio: false,
        tracingDisabled: true,
        config:
          nextMode === "chat"
            ? { outputModalities: ["text"] }
            : {
                outputModalities: ["audio"],
                audio: {
                  input: {
                    noiseReduction: { type: "near_field" },
                    transcription: {
                      model: "gpt-4o-mini-transcribe",
                      language: "de",
                      prompt: "Hotelrezeption, Zimmer, Anreise, Abreise, Übernachtung, Gästezahl, Preise",
                    },
                    turnDetection: { type: "semantic_vad", eagerness: "auto", createResponse: true, interruptResponse: true },
                  },
                  output: { voice: credential.voice },
                },
              },
      });
      sessionRef.current = session;
      session.on("history_updated", (history) => setMessages(aiChatMessages(history)));
      session.on("agent_start", () => setBusy(true));
      session.on("agent_end", () => {
        setBusy(false);
        setActivity(nextMode === "chat" ? "Antwort abgeschlossen." : "Ich höre zu.");
      });
      session.on("agent_tool_start", (_context, _agent, calledTool) => {
        setActivity(calledTool.name === "preise_ermitteln" ? "Preise werden aus Haben gelesen …" : "Zimmerverfügbarkeit wird geprüft …");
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
      setState("connected");
      setActivity(nextMode === "chat" ? "Textchat verbunden." : "Verbunden – Sie können jetzt sprechen.");
    } catch (cause) {
      sessionRef.current?.close();
      sessionRef.current = null;
      setState("error");
      setBusy(false);
      setError(errorMessage(cause));
      setActivity("Sitzung konnte nicht gestartet werden.");
    }
  }

  function sendText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || state !== "connected" || mode !== "chat" || busy) return;
    try {
      sessionRef.current?.sendMessage(text);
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
    const next = !muted;
    sessionRef.current?.mute(next);
    setMuted(next);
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
                    {mode === "voice"
                      ? "Das Gesprochene erscheint hier als flüchtiges Transkript."
                      : "Fragen Sie zum Beispiel nach einem freien Zimmer oder dem Übernachtungspreis."}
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
              {mode === "chat" && (
                <form className="ai-reception-chat-form" onSubmit={sendText}>
                  <label className="sr-only" htmlFor="ai-reception-message">Nachricht</label>
                  <input
                    id="ai-reception-message"
                    value={input}
                    maxLength={1_000}
                    placeholder="Nachricht schreiben …"
                    autoComplete="off"
                    onChange={(event) => setInput(event.target.value)}
                  />
                  <button type="submit" className="btn" disabled={!input.trim() || busy}>Senden</button>
                </form>
              )}
            </>
          )}
          <div className="ai-reception-actions">
            {state !== "connected" ? (
              <>
                <button type="button" className="btn" disabled={state === "connecting" || !configured} onClick={() => void start("chat")}>
                  {state === "connecting" && mode === "chat" ? "Chat verbindet …" : "Textchat starten"}
                </button>
                <button type="button" className="btn secondary" disabled={state === "connecting" || !configured} onClick={() => void start("voice")}>
                  {state === "connecting" && mode === "voice" ? "Sprache verbindet …" : "Sprachchat starten"}
                </button>
              </>
            ) : mode === "voice" ? (
              <>
                <button type="button" className="btn secondary" onClick={toggleMute}>{muted ? "Mikrofon aktivieren" : "Stummschalten"}</button>
                <button type="button" className="btn danger" onClick={stop}>Beenden</button>
              </>
            ) : (
              <button type="button" className="btn secondary" onClick={stop}>Chat beenden</button>
            )}
          </div>
          <p className="ai-reception-privacy">Audio und Chat werden nicht im PMS gespeichert. Der Chatverlauf wird beim Beenden verworfen. Buchungen sind nicht möglich.</p>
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
