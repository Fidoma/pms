import { grossPrice } from "../../lib/money.ts";
import { z } from "zod";

export const priceLookupInputSchema = z.object({
  searchTerm: z.string().trim().max(100).nullable(),
  nights: z.number().int().min(1).max(366),
});

export type PriceLookupInput = z.input<typeof priceLookupInputSchema>;

type PriceArticle = {
  id: string;
  number: string;
  description: string;
  detail: string;
  unit: string;
  unitPrice: number;
  taxRate: number;
  priceIncludesTax: boolean;
};

const euro = (cents: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(cents / 100);

/** Gibt nur öffentliche Angebotsdaten aus; Artikel-IDs und interne Detailtexte bleiben serverseitig. */
export function publicPriceOffers(articles: PriceArticle[], defaultArticleId: string | null, input: PriceLookupInput) {
  const values = priceLookupInputSchema.parse(input);
  const term = values.searchTerm?.toLocaleLowerCase("de") ?? "";
  const matching = term
    ? articles.filter((article) => `${article.number} ${article.description} ${article.detail}`.toLocaleLowerCase("de").includes(term))
    : articles.filter((article) => article.id === defaultArticleId);
  const selected = (matching.length > 0 ? matching : term ? [] : articles).slice(0, 5);
  return selected.map((article) => {
    const unitPriceCents = grossPrice(article.unitPrice, article.taxRate, article.priceIncludesTax);
    const totalCents = unitPriceCents * values.nights;
    return {
      description: article.description,
      unit: article.unit,
      unitPriceCents,
      unitPrice: euro(unitPriceCents),
      nights: values.nights,
      totalCents,
      total: euro(totalCents),
      taxPercent: article.taxRate / 100,
    };
  });
}
