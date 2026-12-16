import {
  emptyInvoiceDraft,
  invoiceDraftSchema,
  type InvoiceOrigin,
  type InvoiceOriginSelection,
} from "@/lib/invoice-draft";
import { getQuoteRecord } from "@/lib/quote-records";
import { createClient } from "@/lib/supabase/server";

type ProjectSource = {
  id: string;
  name: string;
  client_name: string | null;
  approved_quote_id: string | null;
};

const projectFields = "id, name, client_name, approved_quote_id";

export async function listInvoiceOrigins(
  tenantId: string,
  kind: InvoiceOriginSelection["kind"],
  page: number,
  pageSize: number,
) {
  const supabase = await createClient();
  const offset = (page - 1) * pageSize;
  const query =
    kind === "presupuesto"
      ? supabase
          .from("quotes")
          .select("id, label:title, client:client_name", { count: "exact" })
          .eq("status", "accepted")
      : supabase
          .from("projects")
          .select("id, label:name, client:client_name", { count: "exact" });

  const { data, error, count } = await query
    .eq("tenant_id", tenantId)
    .order("updated_at", { ascending: false })
    .order("id")
    .range(offset, offset + pageSize - 1)
    .returns<Array<{ id: string; label: string; client: string | null }>>();
  if (error)
    throw new Error("No se pudieron cargar los orígenes para la factura.");
  return { entries: data ?? [], count: count ?? 0 };
}

type QuoteRecord = NonNullable<Awaited<ReturnType<typeof getQuoteRecord>>>;

export function prefillInvoiceDraft(
  quote: QuoteRecord | null,
  project: ProjectSource | null,
) {
  return invoiceDraftSchema.safeParse({
    ...emptyInvoiceDraft,
    title: quote?.title ?? project?.name ?? "",
    clientName: quote?.client_name ?? project?.client_name ?? "",
    discountPercent: String(quote?.discount_percent ?? 0),
    lines:
      quote?.quote_sections.flatMap((section) =>
        section.quote_items.map((item) => ({
          id: item.id,
          description: item.description,
          unit: item.unit,
          quantity: String(item.quantity),
          unitPrice: String(item.unit_price),
          vatRate: String(quote.tax_percent),
        })),
      ) ?? [],
  });
}

export async function getInvoiceOrigin(
  tenantId: string,
  selection: InvoiceOriginSelection,
) {
  const db = await createClient();
  const fromQuote = selection.kind === "presupuesto";
  const projectQuery = db
    .from("projects")
    .select(projectFields)
    .eq("tenant_id", tenantId);
  const { data: project, error } = await (
    fromQuote
      ? projectQuery.eq("approved_quote_id", selection.id)
      : projectQuery.eq("id", selection.id)
  ).maybeSingle<ProjectSource>();
  if (error) throw new Error("No se pudo consultar la obra vinculada.");

  const quoteId = fromQuote ? selection.id : project?.approved_quote_id;
  const quote = quoteId ? await getQuoteRecord(quoteId) : null;
  if (quoteId && (!quote || quote.status !== "accepted")) return null;

  const projectReference = project
    ? { id: project.id, label: project.name }
    : null;
  const quoteReference = quote ? { id: quote.id, label: quote.title } : null;

  if (fromQuote && quoteReference) {
    const origin: InvoiceOrigin = {
      kind: "presupuesto",
      quote: quoteReference,
      project: projectReference,
    };
    return { origin, quote, project };
  }
  if (!fromQuote && projectReference) {
    const origin: InvoiceOrigin = {
      kind: "obra",
      quote: quoteReference,
      project: projectReference,
    };
    return { origin, quote, project };
  }
  return null;
}
