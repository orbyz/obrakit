import type { Tenant } from "@/types";

import {
  calculateInvoiceDraft,
  maxInvoiceTotalCents,
  type InvoiceDraft,
} from "./invoice-draft";

export const invoiceCompanyFields = ["nombre_legal", "nif", "direccion", "codigo_postal", "ciudad"] as const;
type InvoiceCompanyField = (typeof invoiceCompanyFields)[number];
type Business = Pick<Tenant, InvoiceCompanyField>;

type ReviewIssue = {
  field: string;
  message: string;
  companyField?: InvoiceCompanyField;
  target:
    | "empresa"
    | "clientName"
    | "clientTaxId"
    | "clientAddress"
    | "operationDate"
    | "dueDate"
    | "conceptos";
};

const reviewDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function hasSpanishTaxIdFormat(value: string) {
  const nif = value.toUpperCase().replace(/[\s-]/g, "");
  return /^(?:\d{8}[A-Z]|[XYZKLM]\d{7}[A-Z]|[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J])$/.test(
    nif,
  );
}

export function getMissingInvoiceCompanyBasics(business: Business) {
  const pending: ReviewIssue[] = [];

  if (!business.nombre_legal?.trim()) {
    pending.push({
      field: "Empresa",
      message: "Completa el nombre legal del emisor.",
      target: "empresa",
      companyField: "nombre_legal",
    });
  }
  if (!business.nif?.trim()) {
    pending.push({
      field: "Empresa",
      message: "Introduce el NIF del emisor.",
      target: "empresa",
      companyField: "nif",
    });
  } else if (!hasSpanishTaxIdFormat(business.nif)) {
    pending.push({
      field: "Empresa",
      message: "Revisa el formato del NIF del emisor.",
      target: "empresa",
      companyField: "nif",
    });
  }
  const addressFields = ["direccion", "codigo_postal", "ciudad"] as const;
  const addressField = addressFields.find((field) => !business[field]?.trim());
  if (addressField) {
    pending.push({
      field: "Empresa",
      message:
        "Completa el domicilio fiscal del emisor con dirección, código postal y localidad.",
      target: "empresa",
      companyField: addressField,
    });
  }
  return pending;
}

export function getMissingInvoiceDraftBasics(
  draft: Pick<
    InvoiceDraft,
    "clientName" | "clientTaxId" | "clientAddress" | "operationDate" | "lines"
  >,
  business: Business,
) {
  const pending = getMissingInvoiceCompanyBasics(business);
  if (!draft.clientName) {
    pending.push({
      field: "Cliente",
      message:
        "Introduce el nombre o la razón social que figurará en la factura.",
      target: "clientName",
    });
  }
  if (!draft.clientTaxId) {
    pending.push({
      field: "Cliente",
      message:
        "Introduce el NIF del cliente para la factura completa nacional.",
      target: "clientTaxId",
    });
  } else if (!hasSpanishTaxIdFormat(draft.clientTaxId)) {
    pending.push({
      field: "Cliente",
      message:
        "Revisa el formato del NIF del cliente. Esta revisión está pensada para facturas nacionales.",
      target: "clientTaxId",
    });
  }
  if (!draft.clientAddress) {
    pending.push({
      field: "Cliente",
      message: "Introduce su domicilio fiscal.",
      target: "clientAddress",
    });
  }
  if (!draft.operationDate) {
    pending.push({
      field: "Fechas",
      message: "Indica cuándo se realizó la operación.",
      target: "operationDate",
    });
  }
  if (draft.lines.length === 0) {
    pending.push({
      field: "Conceptos",
      message: "Añade al menos un concepto para revisar la factura.",
      target: "conceptos",
    });
  }

  return pending;
}

export function reviewInvoiceDraft(
  draft: InvoiceDraft,
  business: Business,
  storedTotalCents: string,
  now = new Date(),
) {
  const pending = getMissingInvoiceDraftBasics(draft, business);
  const warnings: ReviewIssue[] = [];
  const totals = calculateInvoiceDraft(draft);
  const today = reviewDate.format(now);

  if (draft.operationDate && draft.operationDate > today) {
    warnings.push({
      field: "Fechas",
      message:
        "La fecha de la operación es posterior a hoy. Comprueba que sea la prevista para este documento.",
      target: "operationDate",
    });
  }
  if (
    draft.operationDate &&
    draft.dueDate &&
    draft.dueDate < draft.operationDate
  ) {
    warnings.push({
      field: "Fechas",
      message:
        "El vencimiento previsto es anterior a la fecha de la operación.",
      target: "dueDate",
    });
  }
  if (draft.lines.length > 0 && totals.totalCents === BigInt(0)) {
    warnings.push({
      field: "Importes",
      message: "El total es de 0 €. Comprueba los precios y el descuento.",
      target: "conceptos",
    });
  }
  if (totals.totalCents > maxInvoiceTotalCents) {
    pending.push({
      field: "Importes",
      message: "El total supera el importe admitido por el editor.",
      target: "conceptos",
    });
  } else if (totals.totalCents !== BigInt(storedTotalCents)) {
    pending.push({
      field: "Importes",
      message:
        "El total recalculado difiere del guardado. Guarda de nuevo el borrador y vuelve a revisarlo.",
      target: "conceptos",
    });
  }
  if (totals.vatBreakdown.some(({ rate }) => ![4, 10, 21].includes(rate))) {
    warnings.push({
      field: "IVA",
      message:
        "Hay un tipo de IVA fuera del 4 %, 10 % o 21 %. Verifica su tratamiento fiscal antes de emitir.",
      target: "conceptos",
    });
  }

  return { pending, warnings, totals };
}
