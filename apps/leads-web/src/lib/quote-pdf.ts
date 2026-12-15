import pdfMake from "pdfmake";
import fonts from "pdfmake/build/vfs_fonts.js";
import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";

import type { PresentedQuote } from "./quote-presentation";

const ink = "#172033";
const muted = "#4B5563";
const line = "#DCE2E9";

pdfMake.setUrlAccessPolicy(() => false);
pdfMake.setLocalAccessPolicy(() => false);
pdfMake.addFonts({
  Roboto: {
    normal: Buffer.from(String(fonts["Roboto-Regular.ttf"]), "base64"),
    bold: Buffer.from(String(fonts["Roboto-Medium.ttf"]), "base64"),
  },
});

function sectionTable(section: PresentedQuote["sections"][number]): Content {
  const numeric = (text: string): TableCell => ({ text, alignment: "right" });
  return {
    margin: [0, 0, 0, 16],
    layout: {
      hLineWidth: () => 0.6,
      hLineColor: () => line,
      vLineWidth: () => 0,
      paddingLeft: () => 6,
      paddingRight: () => 6,
      paddingTop: () => 5,
      paddingBottom: () => 5,
    },
    table: {
      headerRows: 2,
      keepWithHeaderRows: 1,
      widths: ["*", 54, 60, 86, 86],
      body: [
        [{ text: section.title, fontSize: 11, bold: true, colSpan: 5, fillColor: "#E8EDF4" }, {}, {}, {}, {}],
        ["Concepto", "Cantidad", "Unidad", "Precio unitario", "Importe"].map((text, index) => ({
          text, bold: true, color: muted, fillColor: "#F6F8FB",
          alignment: index > 2 ? "right" : "left",
        })),
        ...section.items.map((item) => [
          item.description, item.quantity, item.unit, numeric(item.unitPrice), numeric(item.amount),
        ]),
        [{ text: "Subtotal", colSpan: 4, alignment: "right", bold: true }, {}, {}, {}, numeric(section.subtotal)],
      ],
    },
  };
}

export async function generateQuotePdf(quote: PresentedQuote): Promise<Buffer> {
  const definition: TDocumentDefinitions = {
    info: { title: quote.title, author: quote.business.name, subject: quote.isDraft ? "Presupuesto · Borrador" : "Presupuesto" },
    pageSize: "A4",
    pageMargins: [38, 42, 38, 44],
    defaultStyle: { font: "Roboto", fontSize: 10, color: ink, lineHeight: 1.15 },
    footer: (page, pages) => ({
      text: `${page} / ${pages}`,
      alignment: "right",
      fontSize: 8,
      color: muted,
      margin: [38, 14, 38, 0],
    }),
    content: [
      {
        columns: [
          { width: "*", stack: [
            { text: quote.isDraft ? "PRESUPUESTO · BORRADOR" : "PRESUPUESTO", bold: true, color: muted, fontSize: 9, margin: [0, 0, 0, 6] },
            { text: quote.title, fontSize: 20, bold: true, margin: [0, 0, 0, 7] },
            { text: quote.date, color: muted },
          ] },
          { width: 185, alignment: "right", stack: [
            { text: quote.business.name, fontSize: 12, bold: true, margin: [0, 0, 0, 4] },
            ...quote.business.details.map((text) => ({ text, color: muted, fontSize: 9 })),
          ] },
        ],
        columnGap: 18,
        margin: [0, 0, 0, 18],
      },
      {
        stack: [
          { text: "Cliente", color: muted },
          { text: quote.clientName, bold: true },
          ...(quote.address ? [{ text: quote.address }] : []),
        ],
        margin: [0, 0, 0, 18],
      },
      ...quote.sections.map(sectionTable),
      ...(quote.sections.length === 0 ? [{ text: "El presupuesto todavía no tiene conceptos.", color: muted }] : []),
      {
        unbreakable: true,
        margin: [0, 12, 0, 0],
        columns: [
          { text: "", width: "*" },
          {
            width: 220,
            layout: "lightHorizontalLines",
            table: {
              widths: ["*", "auto"],
              body: [
                ...quote.totals.map(({ label, amount }): TableCell[] => [
                  { text: label, margin: [3, 4] },
                  { text: amount, alignment: "right", margin: [3, 4] },
                ]),
                [
                  { text: "Total", bold: true, fontSize: 12, fillColor: "#E8EDF4", margin: [3, 5] },
                  { text: quote.total, bold: true, fontSize: 12, fillColor: "#E8EDF4", alignment: "right", margin: [3, 5] },
                ],
              ],
            },
          },
        ],
      },
    ],
  };

  return pdfMake.createPdf(definition).getBuffer();
}
