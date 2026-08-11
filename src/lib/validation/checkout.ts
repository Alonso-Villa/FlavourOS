import { z } from "zod";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

export const tableCheckoutSchema = z.object({
  tableId: z.string().trim().min(1).max(160),
  cart: z
    .array(
      z.object({
        dishId: z.string().trim().min(1).max(160),
        quantity: z.number().int().min(1).max(20),
        modifierOptionIds: z
          .array(z.string().trim().min(1).max(160))
          .max(30)
          .default([]),
      }),
    )
    .min(1)
    .max(30),
  customer: z
    .object({
      name: text(80),
      phone: text(40),
      email: z
        .union([z.literal(""), z.string().trim().email().max(160)])
        .optional()
        .transform((value) => value || undefined),
    })
    .default({
      name: undefined,
      phone: undefined,
      email: undefined,
    }),
  tipSelection: z
    .discriminatedUnion("type", [
      z.object({ type: z.literal("none"), value: z.literal(0).optional() }),
      z.object({
        type: z.literal("percentage"),
        value: z.number().int().min(0).max(50),
      }),
      z.object({
        type: z.literal("fixed"),
        value: z.number().int().min(0).max(1_000_000),
      }),
    ])
    .optional(),
  promotionCode: text(48),
  requestId: z.string().trim().min(16).max(128),
});

export type TableCheckoutInput = z.infer<typeof tableCheckoutSchema>;
