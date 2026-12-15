"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { advanceQuoteStatus, copyQuoteToDraft } from "@/app/actions/quote-drafts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/forms/Alert";
import { PageSection } from "@/components/ui/page-section/PageSection";
import type { QuoteStatus } from "@/lib/quote-status";

const steps = {
  draft: {
    next: "ready",
    label: "Preparar envío",
    help: "Revisa los conceptos y el total. Al preparar el envío, quedará guardada la versión que verá el cliente y podrás descargar el PDF para compartir.",
  },
  ready: {
    next: "sent",
    label: "Marcar como enviado",
    help: "Comparte el PDF con el cliente. Registra el envío cuando lo hayas hecho.",
  },
  sent: {
    next: "accepted",
    label: "Registrar aceptación",
    help: "Cuando el cliente confirme esta versión, registra su aceptación para cerrar la oportunidad con este importe.",
  },
} as const;

export function QuoteWorkflow({
  leadId, quoteId, status, revision, total,
}: {
  leadId: string;
  quoteId: string;
  status: Exclude<QuoteStatus, "accepted">;
  revision: number;
  total: string;
}) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const step = steps[status];

  function advance() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await advanceQuoteStatus({ leadId, quoteId, revision, status: step.next });
        if (result.error) {
          setError(result.error);
          return;
        }
        setDialogOpen(false);
        router.refresh();
      } catch {
        setError("No se pudo actualizar el estado. Comprueba el presupuesto antes de intentarlo otra vez.");
      }
    });
  }

  function revise() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await copyQuoteToDraft(quoteId, crypto.randomUUID());
        if ("href" in result) router.push(result.href);
        else setError(result.error);
      } catch {
        setError("No se pudo crear la revisión. Comprueba la lista de presupuestos.");
      }
    });
  }

  return (
    <PageSection
      title="Seguimiento del presupuesto"
      description={step.help}
      className="mb-5"
      actions={
        <div className="flex flex-wrap gap-2">
          {status !== "draft" && <Button variant="outline" onClick={revise} disabled={pending}>Crear revisión</Button>}
          {status === "sent" ? (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild><Button disabled={pending}>{step.label}</Button></DialogTrigger>
              <DialogContent>
                <DialogTitle>Registrar aceptación</DialogTitle>
                <DialogDescription>Confirma que el cliente aceptó este presupuesto por {total}. Esto cerrará la oportunidad.</DialogDescription>
                {error && <div role="alert" className="mt-4"><Alert variant="error">{error}</Alert></div>}
                <DialogFooter>
                  <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={pending}>Cancelar</Button>
                  <Button onClick={advance} disabled={pending}>{pending ? "Registrando…" : "Confirmar aceptación"}</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          ) : (
            <Button onClick={advance} disabled={pending}>{pending ? "Actualizando…" : step.label}</Button>
          )}
        </div>
      }
    >
      {error && !dialogOpen && <div role="alert"><Alert variant="error">{error}</Alert></div>}
    </PageSection>
  );
}
