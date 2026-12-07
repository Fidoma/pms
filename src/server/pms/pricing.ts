import { and, asc, eq, isNull } from "drizzle-orm";
import { activeHostArticles } from "./host-data.ts";
import { getPmsSettings } from "./settings.ts";
import { db, schema } from "./database.ts";
import { priceLookupInputSchema, publicPriceOffers, publicRoomRateOffers, type PriceLookupInput } from "./pricing-model.ts";

export { priceLookupInputSchema, type PriceLookupInput } from "./pricing-model.ts";

/** Liest Zimmerpreise aus dem PMS und ergänzende Leistungspreise aus Haben. */
export async function findPrices(input: PriceLookupInput) {
  const values = priceLookupInputSchema.parse(input);
  const [articles, settings, roomRates] = await Promise.all([
    activeHostArticles(),
    getPmsSettings(),
    db
      .select({
        number: schema.pmsRooms.number,
        name: schema.pmsRooms.name,
        capacity: schema.pmsRooms.capacity,
        occupancy: schema.pmsRoomRates.occupancy,
        unitPrice: schema.pmsRoomRates.unitPrice,
      })
      .from(schema.pmsRoomRates)
      .innerJoin(schema.pmsRooms, eq(schema.pmsRoomRates.roomId, schema.pmsRooms.id))
      .where(and(isNull(schema.pmsRooms.archivedAt), values.guests === null ? undefined : eq(schema.pmsRoomRates.occupancy, values.guests)))
      .orderBy(asc(schema.pmsRooms.number), asc(schema.pmsRoomRates.occupancy)),
  ]);
  return {
    currency: "EUR" as const,
    roomOffers: publicRoomRateOffers(roomRates, values),
    additionalOffers: publicPriceOffers(articles, settings.defaultArticleId, values),
  };
}
