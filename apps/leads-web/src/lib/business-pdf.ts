import pdfMake from "pdfmake";
import fonts from "pdfmake/build/vfs_fonts.js";
import type { TDocumentDefinitions } from "pdfmake/interfaces";

pdfMake.setUrlAccessPolicy(() => false);
pdfMake.setLocalAccessPolicy(() => false);
pdfMake.addFonts({
  Roboto: {
    normal: Buffer.from(String(fonts["Roboto-Regular.ttf"]), "base64"),
    bold: Buffer.from(String(fonts["Roboto-Medium.ttf"]), "base64"),
  },
});

export function renderBusinessPdf(
  definition: TDocumentDefinitions,
): Promise<Buffer> {
  return pdfMake.createPdf(definition).getBuffer();
}
