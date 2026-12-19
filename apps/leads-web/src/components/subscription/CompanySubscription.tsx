import { PlanComparisonSheet } from "@/components/subscription/PlanComparisonSheet";
import { Alert } from "@/components/ui/alert/Alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageSection } from "@/components/ui/page-section/PageSection";
import type { CurrentSubscription } from "@/lib/subscription/access";
import { getActiveProjectsCount, getPlanLimits } from "@/lib/subscription/limits";
import { createClient } from "@/lib/supabase/server";

const euro = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const madridDate = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "Europe/Madrid" });

function dateLabel(value: string | null | undefined) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? madridDate.format(date) : null;
}

function statusLabel(subscription: CurrentSubscription) {
  switch (subscription?.status) {
    case "active":
      return { label: "Activa", variant: "success" } as const;
    case "trialing":
      return Date.parse(subscription.trial_ends_at ?? "") > Date.now()
        ? { label: "En evaluación", variant: "primary" } as const
        : { label: "Evaluación finalizada", variant: "warning" } as const;
    case "past_due":
      return { label: "Pago pendiente", variant: "warning" } as const;
    case "canceled":
      return { label: "Cancelada", variant: "neutral" } as const;
    case "expired":
      return { label: "Vencida", variant: "warning" } as const;
    default:
      return { label: "Estado no disponible", variant: "neutral" } as const;
  }
}

async function getCommercialPlans() {
  const supabase = await createClient();
  return supabase.from("plans")
    .select("slug, nombre, descripcion, precio_mensual, precio_anual")
    .eq("activo", true)
    .or("precio_mensual.gt.0,precio_anual.gt.0")
    .order("precio_mensual")
    .order("nombre");
}

export async function CompanySubscription({ subscription, showUsage = true }: {
  subscription: CurrentSubscription;
  showUsage?: boolean;
}) {
  const slug = subscription?.plan?.slug;
  const limit = slug ? getPlanLimits(slug)?.activeProjects : undefined;
  const canShowUsage = showUsage && limit !== undefined;
  const [{ data: plans, error }, usage] = await Promise.all([
    getCommercialPlans(),
    canShowUsage ? getActiveProjectsCount().catch(() => null) : Promise.resolve(null),
  ]);
  const status = statusLabel(subscription);
  const isTrial = subscription?.status === "trialing";
  const endDate = dateLabel(isTrial ? subscription.trial_ends_at : subscription?.current_period_end);
  const interval = subscription?.billing_interval === "monthly" ? "Mensual"
    : subscription?.billing_interval === "yearly" ? "Anual" : null;

  return (
    <PageSection id="suscripcion" className="scroll-mt-24" title="Suscripción" actions={
      <PlanComparisonSheet>
        {subscription?.plan?.nombre && !plans?.some((plan) => plan.slug === slug) && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3 text-sm">
            <Badge variant="neutral">Plan actual</Badge>
            <span className="break-words font-medium">{subscription.plan.nombre}</span>
          </div>
        )}
        {error ? (
          <Alert variant="error">No se pudo cargar el catálogo de planes. Vuelve a cargar la página.</Alert>
        ) : !plans?.length ? (
          <p className="text-sm text-muted">No hay planes comerciales disponibles en este momento.</p>
        ) : plans.map((plan) => {
          const capacity = getPlanLimits(plan.slug)?.activeProjects;
          return (
            <Card key={plan.slug} className="space-y-3 rounded-xl p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="break-words text-base font-semibold">{plan.nombre}</h3>
                {plan.slug === slug && <Badge variant="success">Plan actual</Badge>}
              </div>
              {plan.descripcion && <p className="text-sm text-muted">{plan.descripcion}</p>}
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {Number(plan.precio_mensual) > 0 && (
                  <div><dt className="text-muted">Mensual</dt><dd className="font-semibold">{euro.format(Number(plan.precio_mensual))} / mes</dd></div>
                )}
                {Number(plan.precio_anual) > 0 && (
                  <div><dt className="text-muted">Anual</dt><dd className="font-semibold">{euro.format(Number(plan.precio_anual))} / año</dd></div>
                )}
              </dl>
              {capacity !== undefined && (
                <p className="border-t border-border pt-3 text-sm">
                  {capacity === null ? "Sin límite de obras activas" : `Hasta ${capacity} obras activas`}
                </p>
              )}
            </Card>
          );
        })}
      </PlanComparisonSheet>
    }>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <p className="break-words text-xl font-semibold">{subscription?.plan?.nombre || "Plan actual no disponible"}</p>
        {subscription && <Badge variant={status.variant}>{status.label}</Badge>}
      </div>
      {(interval || endDate || canShowUsage) && (
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {interval && <div><dt className="text-muted">Periodicidad</dt><dd className="mt-1 font-medium">{interval}</dd></div>}
          {endDate && (
            <div>
              <dt className="text-muted">{isTrial ? "Fin de la evaluación" : "Fin del período"}</dt>
              <dd className="mt-1 font-medium">{endDate}</dd>
            </div>
          )}
          {canShowUsage && (
            <div>
              <dt className="text-muted">Obras activas</dt>
              <dd className="mt-1 font-medium">
                {usage === null ? "Uso no disponible" : limit === null ? `${usage} · Sin límite` : `${usage} de ${limit}`}
              </dd>
            </div>
          )}
        </dl>
      )}
    </PageSection>
  );
}
