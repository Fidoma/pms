import { createHabenInvoice, getHabenInvoice, listHabenInvoices, updateHabenInvoice } from "../haben-api.ts";

export const listPmsInvoices = listHabenInvoices;
export const getPmsInvoice = getHabenInvoice;

export async function createPmsInvoiceDraft(input: Parameters<typeof createHabenInvoice>[0]) {
  return createHabenInvoice(input);
}

export async function updatePmsInvoiceDraft(id: string, input: Parameters<typeof updateHabenInvoice>[1]) {
  return updateHabenInvoice(id, input);
}

export async function pmsInvoiceAccounting(rootIds: string[]) {
  const invoices = await Promise.all(rootIds.map((id) => getHabenInvoice(id)));
  const active = invoices.filter((invoice) => invoice.status === "final" && invoice.listStatus !== "storniert");
  return {
    documents: active.map((invoice) => ({ id: invoice.id, rootId: invoice.correctsId, status: invoice.status, net: invoice.net })),
    lines: active.flatMap((invoice) => invoice.lines.map((line) => ({ invoiceId: invoice.id, position: line.position, net: line.net }))),
  };
}
