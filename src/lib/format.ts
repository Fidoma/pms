export const dateFormats = ["DD.MM.YYYY", "MM/DD/YYYY", "YYYY-MM-DD"] as const;
export type DateFormat = (typeof dateFormats)[number];

export const dateFormatLabels: Record<DateFormat, string> = {
  "DD.MM.YYYY": "TT.MM.JJJJ",
  "MM/DD/YYYY": "MM/TT/JJJJ",
  "YYYY-MM-DD": "JJJJ-MM-TT",
};

function isoDate(value: string | Date): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Europe/Berlin" }).format(new Date(value));
}

export function formatDate(value: string | Date, format: DateFormat = "DD.MM.YYYY"): string {
  const [year, month, day] = isoDate(value).split("-");
  if (format === "MM/DD/YYYY") return `${month}/${day}/${year}`;
  if (format === "YYYY-MM-DD") return `${year}-${month}-${day}`;
  return `${day}.${month}.${year}`;
}

export function parseDate(value: string, format: DateFormat): string | null {
  const match =
    format === "DD.MM.YYYY"
      ? /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value)
      : format === "MM/DD/YYYY"
        ? /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value)
        : /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const [year, month, day] =
    format === "DD.MM.YYYY" ? [match[3], match[2], match[1]] : format === "MM/DD/YYYY" ? [match[3], match[1], match[2]] : [match[1], match[2], match[3]];
  const iso = `${year}-${month}-${day}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === iso ? iso : null;
}

export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Unbekannter Fehler");

export function formatRoomCleaning(value: string | Date | null, today: string, format: DateFormat = "DD.MM.YYYY"): string {
  if (!value) return "Noch nicht protokolliert";
  const cleanedDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(value));
  const days = Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${cleanedDay}T00:00:00Z`)) / 86_400_000));
  const age = days === 0 ? "heute" : days === 1 ? "vor 1 Tag" : `vor ${days} Tagen`;
  return `Zuletzt gereinigt: ${formatDate(value, format)} · ${age}`;
}
