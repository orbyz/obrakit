import { z } from "zod";

export interface DraftItem {
  id: string;
  description: string;
  unit: string;
  quantity: string;
  unit_price: string;
}

export interface DraftSection {
  id: string;
  title: string;
  items: DraftItem[];
}

export interface DraftQuote {
  title: string;
  discount_percent: string;
  tax_percent: string;
  sections: DraftSection[];
}

function decimal(integerDigits: number, precision: number) {
  const pattern = new RegExp(`^\\d{1,${integerDigits}}(?:\\.\\d{1,${precision}})?$`);
  return z.string().trim().transform((value) => value.replace(",", "."))
    .pipe(z.string().regex(pattern, "Introduce un número dentro del rango permitido."));
}

const percent = decimal(3, 2).refine((value) => Number(value) <= 100, "Introduce un porcentaje entre 0 y 100.");

export const quoteDraftSchema = z.object({
  title: z.string().trim().min(1, "Escribe el título del presupuesto.").max(200),
  discount_percent: percent,
  tax_percent: percent,
  sections: z.array(z.object({
    title: z.string().trim().min(1, "Escribe el nombre del tipo de trabajo.").max(150),
    items: z.array(z.object({
      description: z.string().trim().min(1, "Describe el concepto.").max(2000),
      unit: z.string().trim().min(1, "Indica la unidad del concepto.").max(20),
      quantity: decimal(9, 3).refine((value) => Number(value) > 0, "La cantidad debe ser mayor que cero."),
      unit_price: decimal(10, 2),
    })),
  })),
});

const euro = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

export function formatQuoteAmount(amount: number) {
  return euro.format(amount);
}

function scaledInteger(value: string, precision: number): bigint {
  const decimalValue = value.trim().replace(",", ".");
  if (!/^\d{0,10}(?:\.\d*)?$/.test(decimalValue)) return BigInt(0);
  const [whole, fraction = ""] = decimalValue.split(".");
  if (fraction.length > precision) {
    return BigInt(0);
  }
  return BigInt((whole || "0") + fraction.padEnd(precision, "0"));
}

function roundRatio(amount: bigint, divisor: number) {
  return (amount + BigInt(divisor / 2)) / BigInt(divisor);
}

export function previewDraftTotals(draft: DraftQuote) {
  const sectionTotals = new Map<string, number>();
  let subtotal = BigInt(0);
  for (const section of draft.sections) {
    let sectionSubtotal = BigInt(0);
    for (const item of section.items) {
      sectionSubtotal += roundRatio(scaledInteger(item.quantity, 3) * scaledInteger(item.unit_price, 2), 1000);
    }
    sectionTotals.set(section.id, Number(sectionSubtotal) / 100);
    subtotal += sectionSubtotal;
  }

  const discount = roundRatio(subtotal * scaledInteger(draft.discount_percent, 2), 10000);
  const base = subtotal - discount;
  const tax = roundRatio(base * scaledInteger(draft.tax_percent, 2), 10000);
  return {
    sectionTotals,
    subtotal: Number(subtotal) / 100,
    discount: Number(discount) / 100,
    tax: Number(tax) / 100,
    total: Number(base + tax) / 100,
  };
}
