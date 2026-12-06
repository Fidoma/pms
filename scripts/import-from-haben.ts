import postgres from "postgres";

const sourceUrl = process.env.HABEN_DATABASE_URL;
const targetUrl = process.env.DATABASE_URL;
if (!sourceUrl) throw new Error("HABEN_DATABASE_URL fehlt.");
if (!targetUrl) throw new Error("DATABASE_URL fehlt.");
if (sourceUrl === targetUrl) throw new Error("Quell- und Zieldatenbank dürfen nicht identisch sein.");

const source = postgres(sourceUrl, { max: 1 });
const target = postgres(targetUrl, { max: 1 });

const tables = [
  "pms_rooms",
  "pms_reservations",
  "pms_reservation_items",
  "pms_settings",
  "pms_tourism_reports",
  "pms_tourism_country_values",
] as const;

try {
  const [existing] = await target`select count(*)::int as amount from pms_rooms`;
  if ((existing?.amount ?? 0) > 0) throw new Error("Die PMS-Zieldatenbank enthält bereits Zimmer; der Import wurde nicht gestartet.");

  await target.begin(async (transaction) => {
    // postgres.js verliert in TransactionSql typseitig die Call-Signatur; zur Laufzeit ist es derselbe SQL-Tag.
    const tx = transaction as unknown as typeof target;
    for (const table of tables) {
      const rows = await source.unsafe<Record<string, unknown>[]>(`select * from ${table}`);
      if (rows.length === 0) continue;
      await tx`insert into ${tx(table)} ${tx(rows)} on conflict do nothing`;
      console.log(`${table}: ${rows.length} Zeilen übernommen`);
    }
  });
  console.log("PMS-Daten wurden übernommen. Die Haben-Datenbank blieb unverändert.");
} finally {
  await Promise.all([source.end(), target.end()]);
}
