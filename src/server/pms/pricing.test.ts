import { describe, expect, it } from "vitest";
import { publicPriceOffers, publicRoomRateOffers } from "./pricing-model.ts";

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
    const [offer] = publicPriceOffers([article], article.id, { searchTerm: null, roomNumber: null, nights: 3, guests: null });
    expect(offer).toMatchObject({ description: article.description, unitPriceCents: 5_000, totalCents: 15_000, nights: 3 });
    expect(offer).not.toHaveProperty("id");
    expect(offer).not.toHaveProperty("detail");
  });

  it("liefert für einen unbekannten Suchbegriff kein erfundenes Angebot", () => {
    expect(publicPriceOffers([article], article.id, { searchTerm: "Frühstücksbuffet", roomNumber: null, nights: 1, guests: null })).toEqual([]);
  });

  it("wählt den Zimmerpreis passend zur Personenzahl", () => {
    const rates = [
      { number: "1", name: "Doppelzimmer", capacity: 2, occupancy: 1, unitPrice: 5_000 },
      { number: "1", name: "Doppelzimmer", capacity: 2, occupancy: 2, unitPrice: 7_500 },
    ];
    expect(publicRoomRateOffers(rates, { searchTerm: null, roomNumber: null, nights: 2, guests: 2 })).toEqual([
      expect.objectContaining({ roomNumber: "1", guests: 2, unitPriceCents: 7_500, totalCents: 15_000 }),
    ]);
  });

  it("begrenzt eine Folgefrage auf das zuvor genannte Zimmer", () => {
    const rates = [
      { number: "1", name: "Garten", capacity: 2, occupancy: 1, unitPrice: 5_000 },
      { number: "2", name: "Hof", capacity: 2, occupancy: 1, unitPrice: 7_000 },
    ];
    expect(publicRoomRateOffers(rates, { searchTerm: null, roomNumber: "2", nights: 1, guests: 1 })).toEqual([
      expect.objectContaining({ roomNumber: "2", unitPriceCents: 7_000 }),
    ]);
  });
});
