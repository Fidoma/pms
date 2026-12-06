export type TaxRate = number;
export type UnitLabel = string;

export const formatEuro = (cents: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(cents / 100);
export const formatDecimal = (value: number) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 }).format(value);
export const formatEuroInput = (cents: number) => new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100);
export const formatMillis = (value: number) => formatDecimal(value / 1000);

export function parseEuro(value: string) {
  const normalized = value.trim().replace(/\./g, "").replace(",", ".");
  const number = Number(normalized);
  return Number.isFinite(number) ? Math.round(number * 100) : null;
}

export function parseMillis(value: string) {
  const normalized = value.trim().replace(/\./g, "").replace(",", ".");
  const number = Number(normalized);
  return Number.isFinite(number) ? Math.round(number * 1000) : null;
}

export function grossPrice(cents: number, taxRate: number, includesTax: boolean) {
  return includesTax ? cents : Math.round((cents * (10_000 + taxRate)) / 10_000);
}

export function addDays(value: string, amount: number) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
