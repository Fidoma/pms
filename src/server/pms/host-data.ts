import { listHabenArticles, listHabenContacts } from "../haben-api.ts";

export async function activeHostCustomers() {
  return (await listHabenContacts()).filter((contact) => !contact.archived).map((contact) => ({ ...contact, isCustomer: true, ustId: "" }));
}

export async function activeHostArticles() {
  return (await listHabenArticles()).filter((article) => !article.archived).map((article) => ({ ...article, archivedAt: null }));
}

export async function hostContacts(ids: string[]) {
  if (ids.length === 0) return [];
  const wanted = new Set(ids);
  return (await listHabenContacts())
    .filter((contact) => wanted.has(contact.id))
    .map((contact) => ({ ...contact, country: contact.land, archivedAt: contact.archived ? new Date() : null, isCustomer: true }));
}

export async function hostArticles(ids: string[], _query?: unknown) {
  if (ids.length === 0) return [];
  const wanted = new Set(ids);
  return (await listHabenArticles())
    .filter((article) => wanted.has(article.id))
    .map((article) => ({ ...article, archivedAt: article.archived ? new Date() : null }));
}
