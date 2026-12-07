import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { createRealtimeClientSecret } from "../ai-reception/session.ts";
import { authMiddleware } from "../middleware.ts";
import { availabilityInputSchema, findAvailableRooms, findPrices, priceLookupInputSchema } from "../pms/index.ts";
import {
  bookingNumberInputSchema,
  cancelAiAction,
  confirmActionInputSchema,
  confirmAiAction,
  prepareAiCancellation,
  prepareAiChange,
  prepareAiReservation,
  prepareChangeInputSchema,
  prepareReservationInputSchema,
  searchAiReservation,
} from "../ai-reception/actions.ts";
import { z } from "zod";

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

export const prepareAiReservationAction = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(prepareReservationInputSchema)
  .handler(({ data, context }) => prepareAiReservation(context.user.id, data));

export const searchAiReservationAction = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(bookingNumberInputSchema)
  .handler(({ data }) => searchAiReservation(data.bookingNumber));

export const prepareAiChangeAction = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(prepareChangeInputSchema)
  .handler(({ data, context }) => prepareAiChange(context.user.id, data));

export const prepareAiCancellationAction = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(bookingNumberInputSchema)
  .handler(({ data, context }) => prepareAiCancellation(context.user.id, data.bookingNumber));

export const confirmAiReceptionAction = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(confirmActionInputSchema)
  .handler(({ data, context }) => confirmAiAction(context.user.id, data));

export const cancelAiReceptionAction = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ actionId: z.uuid() }))
  .handler(({ data, context }) => cancelAiAction(context.user.id, data.actionId));
