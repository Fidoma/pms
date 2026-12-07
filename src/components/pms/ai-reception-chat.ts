import type { RealtimeItem } from "@openai/agents/realtime";

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
}

/** Reduziert den flüchtigen SDK-Verlauf auf die im Chat sichtbaren Textnachrichten. */
export function aiChatMessages(history: RealtimeItem[]): AiChatMessage[] {
  return history.flatMap((item) => {
    if (item.type !== "message" || item.role === "system") return [];
    const text = item.content
      .map((content) => {
        if (content.type === "input_text" || content.type === "output_text") return content.text;
        if (content.type === "input_audio" || content.type === "output_audio") return content.transcript ?? "";
        return "";
      })
      .join("")
      .trim();
    return text ? [{ id: item.itemId, role: item.role, text }] : [];
  });
}
