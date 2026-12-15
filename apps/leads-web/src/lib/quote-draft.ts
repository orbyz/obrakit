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

export interface QuoteEstimate {
  estimated_material_cost: string;
  estimated_labor_cost: string;
  estimated_other_cost: string;
  contingency_percent: string;
  target_margin_percent: string;
}

export const emptyQuoteEstimate: QuoteEstimate = {
  estimated_material_cost: "",
  estimated_labor_cost: "",
  estimated_other_cost: "",
  contingency_percent: "0",
  target_margin_percent: "",
};

export interface DraftQuote {
  title: string;
  discount_percent: string;
  tax_percent: string;
  sections: DraftSection[];
  estimate?: QuoteEstimate;
}

function decimal(integerDigits: number, precision: number) {
  const pattern = new RegExp(`^\\d{1,${integerDigits}}(?:\\.\\d{1,${precision}})?$`);
  return z.string().trim().transform((value) => value.replace(",", "."))
    .pipe(z.string().regex(pattern, "Introduce un número dentro del rango permitido."));
}

const percent = decimal(3, 2).refine((value) => Number(value) <= 100, "Introduce un porcentaje entre 0 y 100.");

const blankAmount = z.literal("").transform(() => null);
const costAmount = z.union([decimal(9, 2), blankAmount]);
const targetMargin = decimal(3, 2).refine((value) => Number(value) < 100, "El margen objetivo debe ser inferior al 100 %.");

export const quoteEstimateSchema = z.object({
  estimated_material_cost: costAmount,
  estimated_labor_cost: costAmount,
  estimated_other_cost: costAmount,
  contingency_percent: z.union([percent, z.literal("").transform(() => "0")]),
  target_margin_percent: z.union([targetMargin, blankAmount]),
});

export function readQuoteEstimate(record: Partial<Record<keyof QuoteEstimate, string | number | null>>): QuoteEstimate {
  return {
    estimated_material_cost: String(record.estimated_material_cost ?? ""),
    estimated_labor_cost: String(record.estimated_labor_cost ?? ""),
    estimated_other_cost: String(record.estimated_other_cost ?? ""),
    contingency_percent: String(record.contingency_percent ?? 0),
    target_margin_percent: String(record.target_margin_percent ?? ""),
  };
}

export const quoteDraftSchema = z.object({
  title: z.string().trim().min(1, "Escribe el título del presupuesto.").max(200),
  discount_percent: percent,
  tax_percent: percent,
  estimate: quoteEstimateSchema.optional(),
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
    netSales: Number(base) / 100,
    total: Number(base + tax) / 100,
  };
}

export function previewQuoteEstimate(estimate: QuoteEstimate, netSales: number) {
  const validated = quoteEstimateSchema.safeParse(estimate);
  if (!validated.success) return null;

  const values = validated.data;
  const costs = [values.estimated_material_cost, values.estimated_labor_cost, values.estimated_other_cost];
  if (costs.every((value) => value === null)) return null;

  const directCost = costs.reduce((total, cost) => total + scaledInteger(cost ?? "0", 2), BigInt(0));
  const contingency = roundRatio(directCost * scaledInteger(values.contingency_percent, 2), 10000);
  const estimatedCost = directCost + contingency;
  const sales = BigInt(Math.round(netSales * 100));
  const expectedProfit = sales - estimatedCost;
  const targetMarginPercent = values.target_margin_percent === null ? null : Number(values.target_margin_percent);
  const targetDivisor = values.target_margin_percent === null
    ? null
    : BigInt(10000) - scaledInteger(values.target_margin_percent, 2);

  return {
    directCost: Number(directCost) / 100,
    contingency: Number(contingency) / 100,
    contingencyPercent: Number(values.contingency_percent),
    estimatedCost: Number(estimatedCost) / 100,
    expectedProfit: Number(expectedProfit) / 100,
    expectedMargin: sales > 0 ? Number(expectedProfit) / Number(sales) : null,
    targetMarginPercent,
    targetPrice: targetDivisor === null ? null : Number((estimatedCost * BigInt(10000) + targetDivisor - BigInt(1)) / targetDivisor) / 100,
  };
}
