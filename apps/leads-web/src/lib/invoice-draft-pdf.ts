import type {
  Content,
  TableCell,
  TDocumentDefinitions,
} from "pdfmake/interfaces";

import type { Tenant } from "@/types";

import { renderBusinessPdf } from "./business-pdf";
import {
  calculateInvoiceDraft,
  calculateInvoiceLineBase,
  formatInvoiceCents,
  type InvoiceDraft,
  type InvoiceOrigin,
} from "./invoice-draft";

const ink = "#1C2A43";
const muted = "#475569";
const border = "#E2E8F0";
const shade = "#F1F5F9";
const accent = "#F19A06";
const number = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 3 });

type Business = Pick<
  Tenant,
  | "nombre"
  | "nombre_legal"
  | "nombre_comercial"
  | "nif"
  | "direccion"
  | "codigo_postal"
  | "ciudad"
  | "provincia"
  | "pais"
>;

function numeric(text: string): TableCell {
  return { text, alignment: "right" };
}

function heading(text: string, right = false): TableCell {
  return {
    text,
    bold: true,
    fillColor: shade,
    alignment: right ? "right" : "left",
  };
}

function party(
  label: string,
  name: string | null,
  taxId: string | null,
  address: string[],
  missingLegalName = false,
): Content {
  return {
    stack: [
      {
        text: label,
        color: muted,
        bold: true,
        fontSize: 9,
        margin: [0, 0, 0, 4],
      },
      { text: name || "Nombre pendiente", bold: true, fontSize: 11 },
      ...(missingLegalName
        ? [{ text: "Nombre fiscal pendiente", color: muted }]
        : []),
      { text: taxId ? `NIF ${taxId}` : "NIF pendiente", color: muted },
      ...address.filter(Boolean).map((text) => ({ text })),
      ...(!address[0]
        ? [{ text: "Domicilio fiscal pendiente", color: muted }]
        : []),
    ],
  };
}

function formatDate(value: string) {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function itemTable(lines: InvoiceDraft["lines"]): Content {
  if (!lines.length)
    return { text: "El borrador todavía no tiene conceptos.", color: muted };
  return {
    layout: "lightHorizontalLines",
    table: {
      headerRows: 1,
      widths: ["*", 58, 52, 86, 45, 93],
      body: [
        [
          heading("Concepto"),
          heading("Cantidad", true),
          heading("Unidad"),
          heading("Precio sin IVA", true),
          heading("IVA", true),
          heading("Importe sin IVA", true),
        ],
        ...lines.map((item) => [
          item.description,
          numeric(number.format(Number(item.quantity))),
          item.unit || "-",
          numeric(
            formatInvoiceCents(
              calculateInvoiceLineBase({
                quantity: "1",
                unitPrice: item.unitPrice,
              }),
            ),
          ),
          numeric(`${number.format(Number(item.vatRate))} %`),
          numeric(formatInvoiceCents(calculateInvoiceLineBase(item))),
        ]),
      ],
    },
  };
}

function vatTable(
  rows: ReturnType<typeof calculateInvoiceDraft>["vatBreakdown"],
): Content {
  return {
    margin: [0, 16, 0, 0],
    layout: "lightHorizontalLines",
    table: {
      headerRows: 2,
      keepWithHeaderRows: 1,
      widths: ["*", 130, 130],
      body: [
        [
          {
            text: "Desglose de IVA",
            colSpan: 3,
            bold: true,
            fontSize: 11,
            margin: [0, 4, 0, 4],
          },
          {},
          {},
        ],
        [
          heading("Tipo"),
          heading("Base imponible", true),
          heading("Cuota", true),
        ],
        ...rows.map((row) => [
          `${number.format(row.rate)} %`,
          numeric(formatInvoiceCents(row.baseCents)),
          numeric(formatInvoiceCents(row.vatCents)),
        ]),
      ],
    },
  };
}

export function generateInvoiceDraftPdf(
  draft: InvoiceDraft & { origin?: InvoiceOrigin },
  business: Business,
): Promise<Buffer> {
  const legalName = business.nombre_legal?.trim();
  const businessName =
    legalName || business.nombre_comercial || business.nombre;
  const locality = [business.codigo_postal, business.ciudad]
    .filter(Boolean)
    .join(" ");
  const {
    subtotalCents,
    discountCents,
    baseCents,
    vatCents,
    vatBreakdown,
    totalCents,
  } = calculateInvoiceDraft(draft);

  const references = [
    draft.origin?.quote ? `Presupuesto · ${draft.origin.quote.label}` : "",
    draft.origin?.project ? `Obra · ${draft.origin.project.label}` : "",
  ].filter(Boolean);

  const definition: TDocumentDefinitions = {
    info: {
      title: `Borrador de factura - ${draft.title}`,
      subject: "Borrador de factura",
    },
    pageSize: "A4",
    pageMargins: [38, 42, 38, 44],
    defaultStyle: { font: "Roboto", fontSize: 9, color: ink, lineHeight: 1.15 },
    footer: (page, pages) => ({
      margin: [38, 12, 38, 0],
      color: muted,
      fontSize: 8,
      columns: [
        { text: "BORRADOR DE FACTURA · PENDIENTE DE EMISIÓN", bold: true },
        { text: `${page} / ${pages}`, alignment: "right", width: "auto" },
      ],
    }),
    content: [
      {
        table: {
          widths: ["*"],
          body: [
            [
              {
                text: "BORRADOR DE FACTURA",
                fillColor: accent,
                bold: true,
                fontSize: 11,
                margin: [8, 6, 8, 6],
              },
            ],
          ],
        },
        layout: "noBorders",
        margin: [0, 0, 0, 12],
      },
      { text: draft.title, bold: true, fontSize: 21, margin: [0, 0, 0, 6] },
      {
        text: "Documento pendiente de emisión",
        color: muted,
        margin: [0, 0, 0, 12],
      },
      ...(references.length
        ? [
            {
              text: references.join("\n"),
              color: muted,
              margin: [0, 0, 0, 12] as [number, number, number, number],
            },
          ]
        : []),
      {
        columns: [
          {
            width: "*",
            stack: [
              party(
                "Empresa emisora",
                businessName,
                business.nif,
                [
                  business.direccion ?? "",
                  locality,
                  business.provincia ?? "",
                  business.pais ?? "",
                ],
                !legalName,
              ),
            ],
          },
          {
            width: "*",
            stack: [
              party("Cliente", draft.clientName, draft.clientTaxId, [
                draft.clientAddress,
              ]),
            ],
          },
        ],
        columnGap: 20,
        margin: [0, 0, 0, 14],
      },
      {
        columns: [
          {
            text: `Fecha de la operación · ${draft.operationDate ? formatDate(draft.operationDate) : "Pendiente"}`,
          },
          {
            text: `Vencimiento previsto · ${draft.dueDate ? formatDate(draft.dueDate) : "Pendiente"}`,
          },
        ],
        columnGap: 20,
        margin: [0, 0, 0, 16],
      },
      { text: "Conceptos", bold: true, fontSize: 11, margin: [0, 0, 0, 6] },
      itemTable(draft.lines),
      ...(vatBreakdown.length ? [vatTable(vatBreakdown)] : []),
      {
        unbreakable: true,
        margin: [0, 14, 0, 0],
        columns: [
          { text: "", width: "*" },
          {
            width: 250,
            layout: {
              hLineWidth: () => 0.6,
              hLineColor: () => border,
              vLineWidth: () => 0,
            },
            table: {
              widths: ["*", "auto"],
              body: [
                ...(discountCents > BigInt(0)
                  ? [
                      ["Subtotal", numeric(formatInvoiceCents(subtotalCents))],
                      [
                        `Descuento (${number.format(Number(draft.discountPercent))} %)`,
                        numeric(`-${formatInvoiceCents(discountCents)}`),
                      ],
                    ]
                  : []),
                ["Base imponible", numeric(formatInvoiceCents(baseCents))],
                ["IVA", numeric(formatInvoiceCents(vatCents))],
                [
                  heading("Total del borrador"),
                  heading(formatInvoiceCents(totalCents), true),
                ],
              ],
            },
          },
        ],
      },
    ],
  };

  return renderBusinessPdf(definition);
}
