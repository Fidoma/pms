const dateFormat = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });
export const formatDate = (value: string | Date) => dateFormat.format(new Date(value));
export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Unbekannter Fehler");

export function formatRoomCleaning(value: string | Date | null, today: string): string {
  if (!value) return "Noch nicht protokolliert";
  const cleanedDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(value));
  const days = Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${cleanedDay}T00:00:00Z`)) / 86_400_000));
  const age = days === 0 ? "heute" : days === 1 ? "vor 1 Tag" : `vor ${days} Tagen`;
  return `Zuletzt gereinigt: ${formatDate(value)} · ${age}`;
}
