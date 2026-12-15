import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { getLeadById } from "@/app/actions/leads";
import { getQuoteDraft } from "@/app/actions/quote-drafts";
import { QuoteDraftEditor } from "@/components/quotes/QuoteDraftEditor";
import { PageHeader } from "@/components/ui/page-header/PageHeader";

export default async function QuoteDraftPage({
  params,
}: {
  params: Promise<{ id: string; quoteId: string }>;
}) {
  const { id, quoteId } = await params;
  const lead = await getLeadById(id);
  if (!lead) notFound();

  const isNew = quoteId === "nuevo";
  if (lead.estado === "cerrado") redirect(isNew ? `/leads/${id}` : `/presupuestos/${quoteId}`);
  const saved = isNew ? null : await getQuoteDraft(id, quoteId);
  if (!isNew && !saved) redirect(`/presupuestos/${quoteId}`);

  const clientName = saved?.clientName ?? lead.nombre;
  const address = saved ? saved.address : lead.direccion;

  return (
    <div className="mx-auto max-w-6xl">
      <Link href={`/leads/${id}`} className="mb-4 inline-flex text-sm text-muted hover:text-text">
        ← Volver a la oportunidad
      </Link>
      <PageHeader
        actions={saved && (
          <Link href={`/presupuestos/${quoteId}`} className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-sm font-medium text-text hover:bg-surface-muted">
            Vista para el cliente
          </Link>
        )}
        title={isNew ? "Crear presupuesto" : "Editar presupuesto"}
        description={address ? `${clientName} · ${address}` : clientName}
      />
      <QuoteDraftEditor key={quoteId} leadId={id} quoteId={isNew ? null : quoteId} saved={saved} />
    </div>
  );
}
