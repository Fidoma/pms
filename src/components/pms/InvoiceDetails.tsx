import { formatDate, type DateFormat } from "../../lib/format.ts";
import { formatEuro } from "../../lib/money.ts";
import type { getPmsInvoiceDetails } from "../../server/functions/pms.ts";

type Invoice = Awaited<ReturnType<typeof getPmsInvoiceDetails>>;

const statusLabels: Record<Invoice["listStatus"], string> = {
  entwurf: "Entwurf",
  offen: "Offen",
  teilbezahlt: "Teilbezahlt",
  bezahlt: "Bezahlt",
  ausgebucht: "Ausgebucht",
  ueberfaellig: "Überfällig",
  storniert: "Storniert",
  storno: "Storno",
  korrektur: "Korrektur",
};

export const invoiceStatusLabel = (status: Invoice["listStatus"]) => statusLabels[status];

const quantity = (value: number) =>
  new Intl.NumberFormat("de-DE", { minimumFractionDigits: value % 1000 === 0 ? 0 : 1, maximumFractionDigits: 3 }).format(value / 1000);

/** Rechnungsdaten aus der Haben-API; Festschreiben und Buchhaltungsaktionen bleiben in Haben. */
export function InvoiceDetails({ invoice, dateFormat }: { invoice: Invoice; dateFormat: DateFormat }) {
  const draft = invoice.status === "draft";
  return (
    <div className="invoice-view">
      <header className="invoice-view-head">
        <div>
          <div className="eyebrow">{draft ? "Rechnungsentwurf" : "Rechnung"}</div>
          <h3>{invoice.number ?? "Noch nicht festgeschrieben"}</h3>
          <p>{invoice.customer}</p>
        </div>
        <span className={`invoice-status invoice-status-${invoice.listStatus}`}>{invoiceStatusLabel(invoice.listStatus)}</span>
      </header>

      {invoice.intro && <p className="invoice-copy">{invoice.intro}</p>}

      <dl className="invoice-meta">
        <div><dt>Rechnungsdatum</dt><dd>{formatDate(invoice.issueDate, dateFormat)}</dd></div>
        <div><dt>Fällig am</dt><dd>{formatDate(invoice.dueDate, dateFormat)}</dd></div>
        {invoice.serviceFrom && invoice.serviceTo && <div><dt>Leistungszeitraum</dt><dd>{formatDate(invoice.serviceFrom, dateFormat)} – {formatDate(invoice.serviceTo, dateFormat)}</dd></div>}
      </dl>

      <div className="invoice-lines-wrap">
        <table className="invoice-lines">
          <thead>
            <tr><th>Pos.</th><th>Leistung</th><th className="num">Menge</th><th className="num">Einzelpreis</th><th className="num">Netto</th></tr>
          </thead>
          <tbody>
            {invoice.lines.map((line) => (
              <tr key={line.position}>
                <td>{line.position}</td>
                <td>
                  <strong>{line.description}</strong>
                  {line.detail && <small>{line.detail}</small>}
                  {line.itemNumber && <small>Art.-Nr. {line.itemNumber}</small>}
                </td>
                <td className="num">{quantity(line.quantity)} {line.unit}</td>
                <td className="num">{formatEuro(line.unitPrice)}</td>
                <td className="num">{formatEuro(line.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="invoice-totals">
        <div><dt>Netto</dt><dd>{formatEuro(invoice.net)}</dd></div>
        <div><dt>Umsatzsteuer</dt><dd>{formatEuro(invoice.tax)}</dd></div>
        <div className="invoice-total"><dt>Gesamt</dt><dd>{formatEuro(invoice.gross)}</dd></div>
        {!draft && <div><dt>Bezahlt</dt><dd>{formatEuro(invoice.paid)}</dd></div>}
        {!draft && <div><dt>Offen</dt><dd>{formatEuro(invoice.open)}</dd></div>}
      </dl>

      {invoice.note && <p className="invoice-copy invoice-note">{invoice.note}</p>}
      <div className="banner">
        {draft
          ? "Der Entwurf ist noch änderbar. Rechnungsnummer, PDF, E-Rechnung und Buchung entstehen erst beim Festschreiben in Haben."
          : "Die Rechnung ist festgeschrieben. Buchhaltungsaktionen und das Original-PDF bleiben in Haben."}
      </div>
      <div className="actions">
        <a className="btn btn-primary" href={invoice.url} target="_blank" rel="noreferrer">
          {draft ? "In Haben prüfen und festschreiben" : "In Haben öffnen"}
        </a>
      </div>
    </div>
  );
}
