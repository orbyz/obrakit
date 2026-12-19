import { ArrowLeft, Building2 } from "lucide-react";
import Link from "next/link";
import { z } from "zod";

import EmpresaForm from "@/components/empresa/EmpresaForm";
import { companySections } from "@/components/empresa/company-sections";
import { CompanySubscription } from "@/components/subscription/CompanySubscription";
import { Alert } from "@/components/ui/alert/Alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import { PageSection } from "@/components/ui/page-section/PageSection";
import { getMissingInvoiceCompanyBasics, invoiceCompanyFields } from "@/lib/invoice-draft-review";
import { getCurrentSubscription, getCurrentTenant } from "@/lib/tenant/context";

export default async function EmpresaPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [tenant, subscription, params] = await Promise.all([getCurrentTenant(), getCurrentSubscription(), searchParams]);
  if (!tenant) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader title="Empresa" />
        <Alert variant="error">No se pudo cargar la información de la empresa. Vuelve a cargar la página.</Alert>
      </div>
    );
  }

  const field = invoiceCompanyFields.find((name) => name === params.campo);
  const draft = z.uuid().safeParse(params.borrador);
  const issues = getMissingInvoiceCompanyBasics(tenant);
  const name = tenant.nombre_comercial?.trim() || tenant.nombre_legal?.trim() || tenant.nombre;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {draft.success && (
        <Link href={`/facturacion/${draft.data}/revision`}
          className="inline-flex min-h-9 items-center gap-2 rounded text-sm font-medium hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <ArrowLeft size={17} aria-hidden="true" /> Volver a la revisión
        </Link>
      )}
      <div>
        <PageHeader title="Empresa" />
        <Card className="rounded-xl p-4 sm:p-6">
          <div className="flex flex-wrap items-start gap-4 sm:items-center">
            <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Building2 size={24} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="break-words text-xl font-bold tracking-tight text-text sm:text-2xl">{name}</h2>
            </div>
            <Badge variant={issues.length ? "warning" : "success"}>
              {issues.length ? "Faltan datos del emisor" : "Datos del emisor completos para la revisión"}
            </Badge>
          </div>
          {issues.length > 0 && (
            <ul className="mt-4 space-y-1 border-t border-border pt-3 text-sm text-muted">
              {issues.map(({ message }) => <li key={message}>{message}</li>)}
            </ul>
          )}
        </Card>
      </div>
      <CompanySubscription subscription={subscription} />
      {companySections.map(({ id, title, fields }) => {
        const initialField = fields.some(({ name }) => name === field) ? field : undefined;
        return (
          <PageSection key={id} id={id} title={title} className="scroll-mt-24" actions={
            <EmpresaForm key={initialField ?? id} title={title} initialField={initialField}
              issue={initialField ? issues.find((issue) => issue.companyField === initialField)?.message : undefined}
              fields={fields.map((field) => ({ ...field, value: tenant[field.name] ?? "" }))} />
          }>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {fields.map(({ name, label }) => {
                const value = tenant[name]?.trim();
                const display = name === "tipo_entidad" && value ? (value === "autonomo" ? "Autónomo" : "Empresa") : value;
                return (
                  <div key={name} className="min-w-0">
                    <dt className="text-sm text-muted">{label}</dt>
                    <dd className="mt-1 break-words text-sm font-medium text-text">{display || "Sin indicar"}</dd>
                  </div>
                );
              })}
            </dl>
          </PageSection>
        );
      })}
    </div>
  );
}
