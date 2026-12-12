import { useEffect, useRef, useState } from "react";
import { dateFormatLabels, formatDate, parseDate, type DateFormat } from "../../lib/format.ts";
import type { FieldControlProps } from "../Field.tsx";

export function FormattedDateInput({
  control,
  label,
  value,
  format,
  disabled,
  onChange,
}: {
  control: FieldControlProps;
  label: string;
  value: string;
  format: DateFormat;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState(() => (value ? formatDate(value, format) : ""));
  const inputRef = useRef<HTMLInputElement>(null);
  const parsed = draft ? parseDate(draft, format) : null;

  useEffect(() => {
    setDraft(value ? formatDate(value, format) : "");
  }, [format, value]);

  useEffect(() => {
    inputRef.current?.setCustomValidity(draft && !parsed ? `Bitte das Datum im Format ${dateFormatLabels[format]} eingeben.` : "");
  }, [draft, format, parsed]);

  return (
    <input
      {...control}
      ref={inputRef}
      aria-label={label}
      aria-invalid={draft && !parsed ? true : control["aria-invalid"]}
      inputMode="numeric"
      autoComplete="off"
      placeholder={dateFormatLabels[format]}
      value={draft}
      required
      disabled={disabled}
      onChange={(event) => {
        const nextDraft = event.target.value;
        const nextDate = parseDate(nextDraft, format);
        setDraft(nextDraft);
        if (nextDate) onChange(nextDate);
        else if (!nextDraft) onChange("");
      }}
    />
  );
}
