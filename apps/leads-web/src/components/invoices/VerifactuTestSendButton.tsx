"use client";

import { useState, useTransition } from "react";

import { sendVerifactuTestRecord } from "@/app/actions/verifactu-test-send";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/forms";

export function VerifactuTestSendButton({ draftId }: { draftId: string }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function send() {
    setMessage(null);
    startTransition(async () => {
      try {
        const response = await sendVerifactuTestRecord(draftId);
        if (!response.ok) setMessage(response.message);
      } catch {
        setMessage(
          "No se pudo confirmar el envío de prueba. Recarga para consultar el estado.",
        );
      }
    });
  }

  return (
    <div className="space-y-3">
      <Button variant="outline" disabled={pending} onClick={send}>
        {pending ? "Enviando a la AEAT…" : "Enviar a la AEAT (pruebas)"}
      </Button>
      {message && (
        <div role="alert">
          <Alert variant="error">{message}</Alert>
        </div>
      )}
    </div>
  );
}
