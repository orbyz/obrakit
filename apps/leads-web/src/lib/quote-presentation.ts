import { formatQuoteAmount } from "./quote-draft";
import type { QuoteDocument } from "./quote-records";

const quantity = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 3 });
const percent = new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "Europe/Madrid" });

export function presentQuote({ quote, business }: QuoteDocument) {
  return {
    id: quote.id,
    title: quote.title,
    isDraft: quote.status === "draft",
    clientName: quote.client_name,
    address: quote.site_address,
    business,
    date: date.format(new Date(quote.document_date ?? quote.updated_at)),
    sections: quote.quote_sections.filter((section) => section.quote_items.length > 0).map((section) => ({
      id: section.id,
      title: section.title,
      subtotal: formatQuoteAmount(section.quote_items.reduce((cents, item) => cents + Math.round(Number(item.line_total) * 100), 0) / 100),
      items: section.quote_items.map((item) => ({
        id: item.id,
        description: item.description,
        quantity: quantity.format(Number(item.quantity)),
        unit: item.unit,
        unitPrice: formatQuoteAmount(Number(item.unit_price)),
        amount: formatQuoteAmount(Number(item.line_total)),
      })),
    })),
    totals: [
      { label: "Subtotal", amount: formatQuoteAmount(Number(quote.subtotal)) },
      { label: `Descuento (${percent.format(Number(quote.discount_percent) / 100)})`, amount: formatQuoteAmount(Number(quote.discount_amount)) },
      { label: `Impuesto (${percent.format(Number(quote.tax_percent) / 100)})`, amount: formatQuoteAmount(Number(quote.tax_amount)) },
    ],
    total: formatQuoteAmount(Number(quote.total)),
  };
}

export type PresentedQuote = ReturnType<typeof presentQuote>;
