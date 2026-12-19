import { ArrowRight, UserRound } from "lucide-react";
import Link from "next/link";

import { Alert } from "@/components/ui/alert/Alert";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import { PageSection } from "@/components/ui/page-section/PageSection";
import UserForm from "@/components/user/UserForm";
import { createClient } from "@/lib/supabase/server";

export default async function UsuarioPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = user
    ? await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle()
    : { data: null };
  const email = user?.email ?? "";

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <PageHeader title="Usuario" />
        {profile ? (
          <Card className="flex items-center gap-4 rounded-xl p-4 sm:p-6">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <UserRound size={24} aria-hidden="true" />
            </span>
            <h2 className="min-w-0 break-words text-xl font-bold tracking-tight text-text sm:text-2xl">
              {profile.full_name?.trim() || email || "Mi cuenta"}
            </h2>
          </Card>
        ) : (
          <Alert variant="error">No se pudo cargar tu perfil. Vuelve a cargar la página.</Alert>
        )}
      </div>
      {profile && <UserForm profile={profile} email={email} />}
      <PageSection title="Suscripción" actions={
        <Link href="/empresa#suscripcion"
          className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          Ver plan de la empresa <ArrowRight size={16} aria-hidden="true" />
        </Link>
      }>
        <p className="text-sm text-muted">Consulta el plan, el uso y las opciones de suscripción de tu empresa.</p>
      </PageSection>
    </div>
  );
}
