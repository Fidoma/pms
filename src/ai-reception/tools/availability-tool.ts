import type { tool as createRealtimeTool } from "@openai/agents/realtime";
import { z } from "zod";
import { errorMessage } from "../../lib/format.ts";

const parameters = z.object({
  arrivalDate: z.string().describe("Anreise im Format JJJJ-MM-TT"),
  departureDate: z.string().describe("Abreise im Format JJJJ-MM-TT"),
  guests: z.number().int().min(1).max(100).describe("Anzahl der Gäste"),
  excludeRoomNumbers: z
    .array(z.string().max(50))
    .max(100)
    .nullable()
    .describe("Bereits im laufenden Gespräch ausgewählte Zimmernummern; null, wenn kein Zimmer ausgeschlossen werden soll"),
});

type Input = z.infer<typeof parameters>;
type ToolFactory = typeof createRealtimeTool;

export function createAvailabilityTool({
  tool,
  loadAvailability,
  reportError,
}: {
  tool: ToolFactory;
  loadAvailability: (options: { data: Input }) => Promise<unknown>;
  reportError: (message: string | null) => void;
}) {
  return tool({
    name: "zimmerverfuegbarkeit_pruefen",
    description:
      "PROAKTIVE Leseabfrage: Sofort und ohne Preamble aufrufen. Prüft echte Zimmerverfügbarkeit; excludeRoomNumbers verhindert, dass ein im Gespräch bereits ausgewähltes Zimmer erneut angeboten wird.",
    parameters,
    execute: async (toolInput) => {
      try {
        const result = await loadAvailability({ data: toolInput });
        reportError(null);
        return JSON.stringify(result);
      } catch (cause) {
        reportError(`Zimmerverfügbarkeit konnte nicht gelesen werden: ${errorMessage(cause)}`);
        return JSON.stringify({ error: "Die PMS-Zimmerverfügbarkeit konnte technisch nicht gelesen werden. Bitte später erneut versuchen." });
      }
    },
  });
}
