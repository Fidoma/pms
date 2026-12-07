import type { tool as createRealtimeTool } from "@openai/agents/realtime";
import { z } from "zod";
import { errorMessage } from "../../lib/format.ts";

const parameters = z.object({
  searchTerm: z.string().max(100).nullable().describe("Artikel oder Leistung, beispielsweise Übernachtung; null für den Standardartikel"),
  nights: z.number().int().min(1).max(366).describe("Anzahl der zu berechnenden Übernachtungen oder Einheiten"),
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
    description: "Liest echte Bruttopreise aus den aktiven Haben-Artikeln. Ohne Suchbegriff wird bevorzugt der PMS-Standardartikel verwendet.",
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
