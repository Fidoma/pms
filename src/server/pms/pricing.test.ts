import { describe, expect, it } from "vitest";
import { publicPriceOffers } from "./pricing-model.ts";

const article = {
  id: "standard",
  number: "NACHT",
  description: "Übernachtung ohne Frühstück",
  detail: "interner Text",
  unit: "Nacht",
  unitPrice: 5_000,
  taxRate: 1_900,
  priceIncludesTax: true,
};

describe("KI-Preisermittlung", () => {
  it("berechnet den Gesamtpreis centgenau und entfernt interne Artikeldaten", () => {
    const [offer] = publicPriceOffers([article], article.id, { searchTerm: null, nights: 3 });
    expect(offer).toMatchObject({ description: article.description, unitPriceCents: 5_000, totalCents: 15_000, nights: 3 });
    expect(offer).not.toHaveProperty("id");
    expect(offer).not.toHaveProperty("detail");
  });

  it("liefert für einen unbekannten Suchbegriff kein erfundenes Angebot", () => {
    expect(publicPriceOffers([article], article.id, { searchTerm: "Frühstücksbuffet", nights: 1 })).toEqual([]);
  });
});
