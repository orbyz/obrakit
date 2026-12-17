"use client";

import { useState, useTransition } from "react";

import { generateVerifactuTestRecord } from "@/app/actions/verifactu-test";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/forms";
import { toast } from "@/components/ui/toast/toast";

export function VerifactuTestButton({
  draftId,
  revision,
  blocked,
}: {
  draftId: string;
  revision: number;
  blocked: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function generate() {
    setError(null);
    startTransition(async () => {
      try {
        const response = await generateVerifactuTestRecord(draftId, revision);
        if (!response.ok) {
          setError(response.message);
          return;
        }
        toast.success("Registro de prueba guardado");
      } catch {
        setError("No se pudo confirmar el guardado del registro de prueba.");
      }
    });
  }

  return (
    <div className="space-y-3">
      <Button disabled={pending || blocked} onClick={generate}>
        {pending ? "Generando…" : "Generar registro de prueba"}
      </Button>
      {blocked && (
        <p className="text-sm text-muted">
          Completa los datos pendientes para generar el registro.
        </p>
      )}
      {error && (
        <div role="alert">
          <Alert variant="error">{error}</Alert>
        </div>
      )}
    </div>
  );
}
