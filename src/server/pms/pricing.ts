import { activeHostArticles } from "./host-data.ts";
import { getPmsSettings } from "./settings.ts";
import { priceLookupInputSchema, publicPriceOffers, type PriceLookupInput } from "./pricing-model.ts";

export { priceLookupInputSchema, type PriceLookupInput } from "./pricing-model.ts";

/** Liest die Preise aus der vorhandenen Haben-Artikelanbindung. */
export async function findPrices(input: PriceLookupInput) {
  const values = priceLookupInputSchema.parse(input);
  const [articles, settings] = await Promise.all([activeHostArticles(), getPmsSettings()]);
  return { currency: "EUR" as const, offers: publicPriceOffers(articles, settings.defaultArticleId, values) };
}
