import type { RealtimeItem } from "@openai/agents/realtime";
import { describe, expect, it } from "vitest";
import { aiChatMessages } from "./ai-reception-chat.ts";

describe("KI-Rezeption-Chat", () => {
  it("zeigt nur Benutzer- und Assistententexte", () => {
    const history = [
      { itemId: "system", type: "message", role: "system", content: [{ type: "input_text", text: "intern" }] },
      { itemId: "user", type: "message", role: "user", status: "completed", content: [{ type: "input_text", text: "Ist ein Zimmer frei?" }] },
      { itemId: "assistant", type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "Für welchen Zeitraum?" }] },
      { itemId: "voice-user", type: "message", role: "user", status: "completed", content: [{ type: "input_audio", audio: null, transcript: "Von Montag bis Mittwoch." }] },
      { itemId: "voice-assistant", type: "message", role: "assistant", status: "completed", content: [{ type: "output_audio", transcript: "Für wie viele Personen?" }] },
      { itemId: "tool", type: "function_call", status: "completed", arguments: "{}", name: "test", output: "intern" },
    ] as RealtimeItem[];

    expect(aiChatMessages(history)).toEqual([
      { id: "user", role: "user", text: "Ist ein Zimmer frei?" },
      { id: "assistant", role: "assistant", text: "Für welchen Zeitraum?" },
      { id: "voice-user", role: "user", text: "Von Montag bis Mittwoch." },
      { id: "voice-assistant", role: "assistant", text: "Für wie viele Personen?" },
    ]);
  });
});
