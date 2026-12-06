const dateFormat = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });
export const formatDate = (value: string | Date) => dateFormat.format(new Date(value));
export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Unbekannter Fehler");
