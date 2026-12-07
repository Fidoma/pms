import type { tool as createRealtimeTool } from "@openai/agents/realtime";
import { z } from "zod";
import { errorMessage } from "../../lib/format.ts";
import type { PreparedActionView } from "../../server/ai-reception/actions.ts";

type ToolFactory = typeof createRealtimeTool;
type ServerCall<TInput, TOutput = unknown> = (options: { data: TInput }) => Promise<TOutput>;

const prepareParameters = z.object({
  arrivalDate: z.string().describe("Anreise im Format JJJJ-MM-TT"),
  departureDate: z.string().describe("Abreise im Format JJJJ-MM-TT"),
  guests: z.number().int().min(1).max(100),
  roomNumber: z.string().min(1).max(50),
  guestName: z.string().min(1).max(200),
  guestEmail: z.string().email().describe("Im Testmodus zwingend eine synthetische Adresse mit @example.test"),
});

const bookingNumberParameters = z.object({ bookingNumber: z.string().min(1).max(50) });

const changeParameters = z.object({
  bookingNumber: z.string().min(1).max(50),
  arrivalDate: z.string().nullable().describe("Neue Anreise oder null, wenn unverändert"),
  departureDate: z.string().nullable().describe("Neue Abreise oder null, wenn unverändert"),
  guests: z.number().int().min(1).max(100).nullable().describe("Neue Gästezahl oder null, wenn unverändert"),
  roomNumber: z.string().min(1).max(50).nullable().describe("Neue Zimmernummer oder null, wenn unverändert"),
});

const confirmParameters = z.object({
  actionId: z.string().uuid(),
  payloadHash: z.string().regex(/^[a-f0-9]{64}$/),
});

type ReservationToolDependencies = {
  tool: ToolFactory;
  prepareReservation: ServerCall<z.infer<typeof prepareParameters>, PreparedActionView>;
  searchReservation: ServerCall<z.infer<typeof bookingNumberParameters>>;
  prepareChange: ServerCall<z.infer<typeof changeParameters>, PreparedActionView>;
  prepareCancellation: ServerCall<z.infer<typeof bookingNumberParameters>, PreparedActionView>;
  confirmAction: ServerCall<z.infer<typeof confirmParameters>>;
  reportAction: (action: PreparedActionView | null) => void;
  reportError: (message: string | null) => void;
};

export function createReservationTools(dependencies: ReservationToolDependencies) {
  const { tool, reportAction, reportError } = dependencies;
  const runPreparation = async <TInput>(call: ServerCall<TInput, PreparedActionView>, input: TInput) => {
    try {
      const action = await call({ data: input });
      reportAction(action);
      reportError(null);
      return JSON.stringify(action);
    } catch (cause) {
      const message = errorMessage(cause);
      reportError(message);
      return JSON.stringify({ error: message });
    }
  };
  const confirmationTool = (name: "reservierung_bestaetigen" | "aenderung_bestaetigen" | "stornierung_bestaetigen") =>
    tool({
      name,
      description: "Schreibender Vorgang. Nur für die exakt vorbereitete Action-ID aufrufen. Benötigt zusätzlich eine ausdrückliche Freigabe über die Bestätigungskarte.",
      parameters: confirmParameters,
      needsApproval: true,
      execute: async (input) => {
        try {
          const result = await dependencies.confirmAction({ data: input });
          reportAction(null);
          reportError(null);
          return JSON.stringify(result);
        } catch (cause) {
          const message = errorMessage(cause);
          reportError(message);
          return JSON.stringify({ error: message });
        }
      },
    });

  return [
    tool({
      name: "reservierung_vorbereiten",
      description: "Erstellt nach Verfügbarkeits- und Preisprüfung einen unverbindlichen Buchungsvorschlag. Speichert noch keine Reservierung.",
      parameters: prepareParameters,
      execute: (input) => runPreparation(dependencies.prepareReservation, input),
    }),
    confirmationTool("reservierung_bestaetigen"),
    createReservationSearchTool(dependencies),
    tool({
      name: "aenderung_vorbereiten",
      description: "Bereitet eine Änderung vor, prüft Verfügbarkeit und Preis erneut und speichert noch nichts. Nicht genannte Werte bleiben unverändert.",
      parameters: changeParameters,
      execute: (input) => runPreparation(dependencies.prepareChange, input),
    }),
    confirmationTool("aenderung_bestaetigen"),
    tool({
      name: "stornierung_vorbereiten",
      description: "Bereitet die Stornierung einer intern gefundenen Reservierung vor und nennt nur zuverlässig bekannte Folgen. Speichert noch nichts.",
      parameters: bookingNumberParameters,
      execute: (input) => runPreparation(dependencies.prepareCancellation, input),
    }),
    confirmationTool("stornierung_bestaetigen"),
  ];
}

export function createReservationSearchTool({
  tool,
  searchReservation,
  reportError,
}: Pick<ReservationToolDependencies, "tool" | "searchReservation" | "reportError">) {
  return tool({
    name: "reservierung_suchen",
    description: "Sucht im angemeldeten internen Mitarbeiterbereich eine Reservierung anhand ihrer vollständigen Buchungsnummer.",
    parameters: bookingNumberParameters,
    execute: async (input) => {
      try {
        const result = await searchReservation({ data: input });
        reportError(null);
        return JSON.stringify(result);
      } catch (cause) {
        const message = errorMessage(cause);
        reportError(message);
        return JSON.stringify({ error: message });
      }
    },
  });
}
