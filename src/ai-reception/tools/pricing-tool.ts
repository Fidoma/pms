import type { tool as createRealtimeTool } from "@openai/agents/realtime";
import { z } from "zod";
import { errorMessage } from "../../lib/format.ts";

const parameters = z.object({
  searchTerm: z.string().max(100).nullable().describe("Artikel oder Leistung, beispielsweise Übernachtung; null für einen reinen Zimmerpreis"),
  roomNumber: z.string().max(50).nullable().describe("Konkrete Zimmernummer aus dem Gespräch; null für den Vergleich aller passenden Zimmer"),
  nights: z.number().int().min(1).max(366).describe("Anzahl der zu berechnenden Übernachtungen oder Einheiten"),
  guests: z.number().int().min(1).max(100).nullable().describe("Personenzahl für den Zimmerpreis; null nur bei sonstigen Leistungen"),
});

type Input = z.infer<typeof parameters>;
type ToolFactory = typeof createRealtimeTool;

export function createPricingTool({
  tool,
  loadPrices,
  reportError,
}: {
  tool: ToolFactory;
  loadPrices: (options: { data: Input }) => Promise<unknown>;
  reportError: (message: string | null) => void;
}) {
  return tool({
    name: "preise_ermitteln",
    description:
      "PROAKTIVE Leseabfrage: Sofort und ohne Preamble aufrufen. Liest belegungsabhängige Zimmerpreise; roomNumber begrenzt eine Folgefrage auf das zuvor genannte Zimmer.",
    parameters,
    execute: async (toolInput) => {
      try {
        const result = await loadPrices({ data: toolInput });
        reportError(null);
        return JSON.stringify(result);
      } catch (cause) {
        reportError(`Preise konnten nicht gelesen werden: ${errorMessage(cause)}`);
        return JSON.stringify({ error: "Die PMS-Preise konnten technisch nicht gelesen werden. Bitte später erneut versuchen." });
      }
    },
  });
}
