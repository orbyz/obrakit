import { Badge } from "@/components/ui/badge";
import type { TestSubmission } from "@/lib/verifactu/test-submissions";

const labels = {
  enviando: { text: "Enviando", variant: "neutral" },
  aceptado: { text: "Aceptado", variant: "success" },
  aceptado_con_errores: { text: "Aceptado con errores", variant: "warning" },
  rechazado: { text: "Rechazado", variant: "danger" },
  error_servicio: { text: "Error del servicio", variant: "danger" },
  sin_confirmar: { text: "Sin confirmación", variant: "warning" },
} as const;

export function VerifactuTestSubmissionStatus({
  submission,
}: {
  submission: TestSubmission;
}) {
  const { status } = submission;
  const label = labels[status];

  return (
    <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">Resultado de la AEAT en pruebas</p>
        <Badge variant={label.variant}>{label.text}</Badge>
      </div>
      {(submission.response_code || submission.response_detail) && (
        <p className="break-words text-muted">
          {submission.response_code && (
            <span className="font-medium">
              Código {submission.response_code}{" "}
            </span>
          )}
          {submission.response_detail}
        </p>
      )}
      {submission.csv && (
        <p className="break-all text-muted">CSV {submission.csv}</p>
      )}
      {status === "sin_confirmar" && (
        <p className="text-muted">
          Consulta el resultado en el portal de pruebas de la AEAT.
        </p>
      )}
    </div>
  );
}
