import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { createRealtimeClientSecret } from "../ai-reception/session.ts";
import { authMiddleware } from "../middleware.ts";
import { availabilityInputSchema, findAvailableRooms, findPrices, priceLookupInputSchema } from "../pms/index.ts";

export const startAiReceptionSession = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "no-store");
    return createRealtimeClientSecret(context.user.id);
  });

export const getAiRoomAvailability = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(availabilityInputSchema)
  .handler(({ data }) => findAvailableRooms(data));

export const getAiPrices = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(priceLookupInputSchema)
  .handler(({ data }) => findPrices(data));
