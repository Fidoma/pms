import { env } from "./env.ts";
import { UserError } from "./errors.ts";

export interface HabenContact {
  id: string;
  kundennummer: string | null;
  name: string;
  ort: string;
  land: string;
  email: string;
  archived: boolean;
}

export interface HabenArticle {
  id: string;
  number: string;
  description: string;
  detail: string;
  unit: string;
  unitPrice: number;
  taxRate: number;
  priceIncludesTax: boolean;
  arbeitskosten: boolean;
  archived: boolean;
}

export interface HabenInvoiceSummary {
  id: string;
  status: "draft" | "final";
  listStatus: "entwurf" | "offen" | "teilbezahlt" | "bezahlt" | "ausgebucht" | "ueberfaellig" | "storniert" | "storno" | "korrektur";
  number: string | null;
  net: number;
  url: string;
}

export interface HabenInvoice extends HabenInvoiceSummary {
  correctsId: string | null;
  lines: Array<{ position: number; net: number }>;
}

type Page<T> = { data: T[]; total: number };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${env().HABEN_API_URL.replace(/\/$/, "")}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env().HABEN_API_TOKEN}`,
      ...(env().HABEN_API_HOST ? { Host: env().HABEN_API_HOST } : {}),
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    let message = `Haben-API antwortet mit ${response.status}.`;
    try {
      const body = (await response.json()) as { error?: { message?: string } };
      if (body.error?.message) message = body.error.message;
    } catch {
      // Antworten eines Proxys sind nicht zwingend JSON.
    }
    throw new UserError(message);
  }
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

export const listHabenContacts = async () => (await request<Page<HabenContact>>("/kontakte?limit=500")).data;
export const listHabenArticles = async () => (await request<Page<HabenArticle>>("/artikel?limit=500")).data;
export const listHabenInvoices = async () => (await request<Page<HabenInvoiceSummary>>("/rechnungen?externalSource=pms&limit=500")).data;
export const getHabenInvoice = (id: string) => request<HabenInvoice>(`/rechnungen/${encodeURIComponent(id)}`);

export function createHabenContact(input: { name: string; email?: string; strasse?: string; plz?: string; ort?: string; land?: string }) {
  return request<HabenContact>("/kontakte", { method: "POST", body: JSON.stringify(input) });
}

export function createHabenInvoice(input: {
  contactId: string;
  reservationId: string;
  serviceFrom: string;
  serviceTo: string;
  lines: Array<{ description: string; detail: string; itemNumber: string; quantity: number; unit: string; unitPrice: number; taxRate: number; arbeitskosten?: boolean }>;
}) {
  return request<HabenInvoice>("/rechnungen", {
    method: "POST",
    body: JSON.stringify({
      contactId: input.contactId,
      externalSource: "pms",
      externalId: input.reservationId,
      sellerOrderReference: `PMS-${input.reservationId.slice(0, 8).toUpperCase()}`,
      serviceFrom: input.serviceFrom,
      serviceTo: input.serviceTo,
      priceMode: "brutto",
      lines: input.lines,
    }),
  });
}
