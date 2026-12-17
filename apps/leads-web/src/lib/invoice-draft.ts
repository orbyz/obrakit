import { z } from "zod";

export const maxInvoiceLines = 500;
export const maxInvoiceTotalCents = BigInt("9999999999999999");

export const invoiceOriginKind = z.enum(["presupuesto", "obra"]);
export const invoiceOriginSelection = z.object({
  kind: invoiceOriginKind,
  id: z.uuid(),
});
export type InvoiceOriginSelection = z.infer<typeof invoiceOriginSelection>;

const originReference = z.object({ id: z.uuid(), label: z.string() });
const invoiceOrigin = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("presupuesto"),
    quote: originReference,
    project: originReference.nullable(),
  }),
  z.object({
    kind: z.literal("obra"),
    quote: originReference.nullable(),
    project: originReference,
  }),
]);
export type InvoiceOrigin = z.infer<typeof invoiceOrigin>;

const text = (max: number) => z.string().trim().max(max);
const quantity = z
  .string()
  .regex(
    /^(?:0|[1-9]\d{0,8})(?:\.\d{1,3})?$/,
    "Introduce una cantidad con hasta tres decimales.",
  )
  .refine((value) => Number(value) > 0, "La cantidad debe ser mayor que cero.");
const price = z
  .string()
  .regex(
    /^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/,
    "Introduce un precio con hasta dos decimales.",
  );
const percentage = z
  .string()
  .regex(
    /^\d{1,3}(?:\.\d{1,2})?$/,
    "Introduce un porcentaje con hasta dos decimales.",
  )
  .refine(
    (value) => Number(value) <= 100,
    "Introduce un porcentaje entre 0 y 100.",
  );
const draftDate = z.union([z.literal(""), z.iso.date()]);

export const invoiceDraftSchema = z
  .object({
    title: text(200).min(1, "Introduce el título del borrador."),
    clientName: text(240),
    clientTaxId: text(30),
    clientAddress: text(240),
    operationDate: draftDate,
    dueDate: draftDate,
    discountPercent: percentage.default("0"),
    lines: z
      .array(
        z.object({
          id: z.uuid(),
          description: text(2000).min(
            1,
            "Introduce la descripción de cada concepto.",
          ),
          quantity,
          unitPrice: price,
          unit: text(20).default(""),
          vatRate: percentage,
        }),
      )
      .max(
        maxInvoiceLines,
        `El borrador admite hasta ${maxInvoiceLines} conceptos.`,
      ),
  })
  .refine(
    ({ lines }) => new Set(lines.map((line) => line.id)).size === lines.length,
    "Hay conceptos repetidos en el borrador.",
  )
  .refine(
    (draft) =>
      new TextEncoder().encode(JSON.stringify(draft)).length <= 800 * 1024,
    "El borrador es demasiado grande. Reduce el número de conceptos o acorta las descripciones.",
  );

export const storedInvoiceDraftSchema = invoiceDraftSchema.extend({
  origin: invoiceOrigin.optional(),
});

export type InvoiceDraft = z.infer<typeof invoiceDraftSchema>;
export type InvoiceDraftLine = InvoiceDraft["lines"][number];

export const emptyInvoiceDraft: InvoiceDraft = {
  title: "",
  clientName: "",
  clientTaxId: "",
  clientAddress: "",
  operationDate: "",
  dueDate: "",
  discountPercent: "0",
  lines: [],
};

function scaled(value: string, places: number) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(places, "0"));
}

export function calculateInvoiceLineBase(
  line: Pick<InvoiceDraftLine, "quantity" | "unitPrice">,
) {
  return (
    (scaled(line.quantity, 3) * scaled(line.unitPrice, 2) + BigInt(500)) /
    BigInt(1000)
  );
}

export function calculateInvoiceDraft(
  draft: Pick<InvoiceDraft, "lines" | "discountPercent">,
) {
  const scale = BigInt(10000);
  const taxableByRate = new Map<bigint, bigint>();

  for (const line of draft.lines) {
    const lineBase = calculateInvoiceLineBase(line);
    const rate = scaled(line.vatRate, 2);
    taxableByRate.set(rate, (taxableByRate.get(rate) ?? BigInt(0)) + lineBase);
  }

  const discountRate = scaled(draft.discountPercent, 2);
  let subtotalCents = BigInt(0);
  let discountCents = BigInt(0);
  let vatCents = BigInt(0);

  // Cumulative rounding keeps the overall discount identical to the accepted
  // quote, while assigning every cent to a tax rate when the draft uses several.
  const sortedRates = [...taxableByRate].sort(([a], [b]) => Number(a - b));
  const vatBreakdown = sortedRates.map(([vatRate, taxable]) => {
    subtotalCents += taxable;
    const accumulatedDiscount =
      (subtotalCents * discountRate + scale / BigInt(2)) / scale;
    const netTaxable = taxable - (accumulatedDiscount - discountCents);
    discountCents = accumulatedDiscount;
    const taxCents = (netTaxable * vatRate + scale / BigInt(2)) / scale;
    vatCents += taxCents;
    return {
      rate: Number(vatRate) / 100,
      baseCents: netTaxable,
      vatCents: taxCents,
    };
  });

  const baseCents = subtotalCents - discountCents;
  return {
    subtotalCents,
    discountCents,
    baseCents,
    vatCents,
    totalCents: baseCents + vatCents,
    vatBreakdown,
  };
}

const euro = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
});

const groupedEuro = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  useGrouping: "always",
});

export function formatInvoiceCents(
  cents: bigint | number | string,
  { groupThousands = false } = {},
) {
  const value = BigInt(cents);
  const units = value / BigInt(100);
  const fraction = String(value % BigInt(100)).padStart(2, "0");
  return (groupThousands ? groupedEuro : euro)
    .formatToParts(units)
    .map((part) => (part.type === "fraction" ? fraction : part.value))
    .join("");
}
