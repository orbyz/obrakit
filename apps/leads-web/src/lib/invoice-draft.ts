import { z } from "zod";

export const maxInvoiceLines = 100;

const text = (max: number) => z.string().trim().max(max);
const quantity = z
  .string()
  .regex(
    /^(?:0|[1-9]\d{0,4})(?:\.\d{1,3})?$/,
    "Introduce una cantidad con hasta tres decimales.",
  )
  .refine((value) => Number(value) > 0, "La cantidad debe ser mayor que cero.");
const price = z
  .string()
  .regex(
    /^(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?$/,
    "Introduce un precio con hasta dos decimales.",
  );
const draftDate = z.union([z.literal(""), z.iso.date()]);

export const invoiceDraftSchema = z
  .object({
    title: text(160).min(1, "Introduce el título del borrador."),
    clientName: text(150),
    clientTaxId: text(30),
    clientAddress: text(240),
    operationDate: draftDate,
    dueDate: draftDate,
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
          vatRate: z.enum(["4", "10", "21"]),
        }),
      )
      .max(maxInvoiceLines),
  })
  .refine(
    ({ lines }) => new Set(lines.map((line) => line.id)).size === lines.length,
    "Hay conceptos repetidos en el borrador.",
  );

export type InvoiceDraft = z.infer<typeof invoiceDraftSchema>;
export type InvoiceDraftLine = InvoiceDraft["lines"][number];

export const emptyInvoiceDraft: InvoiceDraft = {
  title: "",
  clientName: "",
  clientTaxId: "",
  clientAddress: "",
  operationDate: "",
  dueDate: "",
  lines: [],
};

function scaled(value: string, places: number) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(places, "0"));
}

export function calculateInvoiceDraft(draft: Pick<InvoiceDraft, "lines">) {
  const taxableByRate = new Map<string, bigint>();

  for (const line of draft.lines) {
    const lineBase =
      (scaled(line.quantity, 3) * scaled(line.unitPrice, 2) + BigInt(500)) /
      BigInt(1000);
    taxableByRate.set(
      line.vatRate,
      (taxableByRate.get(line.vatRate) ?? BigInt(0)) + lineBase,
    );
  }

  let baseCents = BigInt(0);
  let vatCents = BigInt(0);
  for (const [vatRate, taxable] of taxableByRate) {
    baseCents += taxable;
    vatCents += (taxable * BigInt(vatRate) + BigInt(50)) / BigInt(100);
  }
  return { baseCents, vatCents, totalCents: baseCents + vatCents };
}

const euro = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
});

export function formatInvoiceCents(cents: bigint | number) {
  return euro.format(Number(cents) / 100);
}
