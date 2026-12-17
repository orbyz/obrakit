import { z } from "zod";

export const invoiceDashboardFilters = z.object({
  q: z.string().trim().max(160).catch(""),
  origen: z.enum(["todos", "manual", "presupuesto", "obra"]).catch("todos"),
  revision: z.enum(["todos", "por-completar", "listos"]).catch("todos"),
  orden: z.enum(["recientes", "antiguos"]).catch("recientes"),
});

export type InvoiceDashboardFilters = z.output<typeof invoiceDashboardFilters>;

export function invoiceDashboardHref(
  filters: InvoiceDashboardFilters,
  page = 1,
) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.origen !== "todos") params.set("origen", filters.origen);
  if (filters.revision !== "todos") params.set("revision", filters.revision);
  if (filters.orden !== "recientes") params.set("orden", filters.orden);
  if (page > 1) params.set("pagina", String(page));
  const query = params.toString();
  return query ? `/facturacion?${query}` : "/facturacion";
}
