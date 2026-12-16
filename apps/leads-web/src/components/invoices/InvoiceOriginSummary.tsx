import Link from "next/link";

import { type InvoiceOrigin } from "@/lib/invoice-draft";

export function InvoiceOriginSummary({ origin }: { origin: InvoiceOrigin }) {
  return (
    <div className="mb-4 flex flex-wrap gap-x-6 gap-y-2 break-words text-sm text-muted">
      {origin.quote && (
        <p>
          Presupuesto{" "}
          <Link
            className="font-medium text-text underline underline-offset-2"
            href={`/presupuestos/${origin.quote.id}`}
          >
            {origin.quote.label}
          </Link>
        </p>
      )}
      {origin.project && (
        <p>
          Obra{" "}
          <Link
            className="font-medium text-text underline underline-offset-2"
            href={`/obras/${origin.project.id}`}
          >
            {origin.project.label}
          </Link>
        </p>
      )}
    </div>
  );
}
