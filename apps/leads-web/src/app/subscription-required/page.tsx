import { CompanySubscription } from "@/components/subscription/CompanySubscription";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import { hasActiveSubscription } from "@/lib/subscription/access";
import { getCurrentSubscription } from "@/lib/tenant/context";
import { redirect } from "next/navigation";

export default async function SubscriptionRequiredPage() {
  const subscription = await getCurrentSubscription();
  if (subscription && await hasActiveSubscription(subscription)) redirect("/empresa#suscripcion");

  const trialEnded = subscription?.status === "trialing" && subscription.trial_ends_at;

  return (
    <main className="mx-auto min-h-screen max-w-3xl space-y-5 px-4 py-10 sm:px-6">
      <PageHeader
        title={trialEnded ? "Tu período de prueba ha terminado" : "Necesitas una suscripción activa"}
        description="Consulta tu suscripción y compara las opciones para continuar utilizando ObraKit."
      />
      <CompanySubscription subscription={subscription} showUsage={false} />
    </main>
  );
}
