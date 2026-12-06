import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { parseEuro } from "../../lib/money.ts";

export type PriceKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "00" | "decimal" | "backspace" | "clear";

export function enterPriceKey(current: string, key: PriceKey, replaceCurrent: boolean): { value: string; replaceCurrent: boolean } {
  if (key === "clear") return { value: "", replaceCurrent: false };
  if (key === "backspace") return { value: current.slice(0, -1), replaceCurrent: false };
  if (key === "decimal") {
    if (!replaceCurrent && current.includes(",")) return { value: current, replaceCurrent: false };
    return { value: replaceCurrent || !current ? "0," : `${current},`, replaceCurrent: false };
  }

  let value = replaceCurrent ? "" : current;
  for (const digit of key) {
    const decimals = value.split(",")[1];
    if (decimals && decimals.length >= 2) break;
    if (value.replace(/\D/g, "").length >= 11) break;
    value = value === "0" && !value.includes(",") ? digit : `${value}${digit}`;
  }
  return { value: value || "0", replaceCurrent: false };
}

export function PriceKeypadDialog({ value, position, onApply, onClose }: { value: string; position: number; onApply: (value: string) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(value);
  const [replaceCurrent, setReplaceCurrent] = useState(true);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function press(key: PriceKey) {
    const next = enterPriceKey(draft, key, replaceCurrent);
    setDraft(next.value);
    setReplaceCurrent(next.replaceCurrent);
  }

  function apply() {
    if (parseEuro(draft) !== null) onApply(draft);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    const key = event.key === "." || event.key === "," ? "decimal" : event.key === "Backspace" ? "backspace" : event.key === "Delete" ? "clear" : event.key;
    if (/^[0-9]$/.test(key)) {
      event.preventDefault();
      press(key as PriceKey);
    } else if (["decimal", "backspace", "clear"].includes(key)) {
      event.preventDefault();
      press(key as PriceKey);
    } else if (event.key === "Enter") {
      event.preventDefault();
      apply();
    }
  }

  const keys: Array<{ key: PriceKey; label: string; title?: string }> = [
    { key: "7", label: "7" },
    { key: "8", label: "8" },
    { key: "9", label: "9" },
    { key: "backspace", label: "⌫", title: "Letzte Stelle löschen" },
    { key: "4", label: "4" },
    { key: "5", label: "5" },
    { key: "6", label: "6" },
    { key: "clear", label: "C", title: "Preis leeren" },
    { key: "1", label: "1" },
    { key: "2", label: "2" },
    { key: "3", label: "3" },
    { key: "decimal", label: ",", title: "Dezimalkomma" },
    { key: "0", label: "0" },
    { key: "00", label: "00" },
  ];

  return createPortal(
    <dialog ref={dialog} className="price-keypad-dialog" aria-labelledby="price-keypad-title" onClose={onClose} onKeyDown={onKeyDown}>
      <header>
        <div>
          <h2 id="price-keypad-title">Preis eingeben</h2>
          <span>Position {position}</span>
        </div>
        <button type="button" className="icon-btn icon-btn-plain" aria-label="Preiseingabe schließen" onClick={onClose}>
          ×
        </button>
      </header>
      <output className="price-keypad-display" aria-live="polite">{draft || "0"} €</output>
      <div className="price-keypad-grid">
        {keys.map(({ key, label, title }) => (
          <button type="button" key={key} title={title} aria-label={title} onClick={() => press(key)}>
            {label}
          </button>
        ))}
        <button type="button" className="price-keypad-cancel" onClick={onClose}>Abbrechen</button>
        <button type="button" className="price-keypad-apply" disabled={parseEuro(draft) === null} onClick={apply}>Übernehmen</button>
      </div>
    </dialog>,
    document.body,
  );
}
