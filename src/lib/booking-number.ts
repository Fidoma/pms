const counterPattern = /0*1$/;

export function validBookingNumberFormat(format: string): boolean {
  return format.length >= 1 && format.length <= 50 && /^[A-Za-z0-9._/-]+$/.test(format) && counterPattern.test(format);
}

export function formatBookingNumber(format: string, sequence: number, year: number): string {
  if (!validBookingNumberFormat(format)) throw new Error("Ungültiges Buchungsnummernformat.");
  const counter = format.match(counterPattern)![0];
  const prefix = format.slice(0, -counter.length).replace(/yyyy/gi, String(year)).replace(/yy/gi, String(year).slice(-2));
  return `${prefix}${String(sequence).padStart(counter.length, "0")}`;
}
