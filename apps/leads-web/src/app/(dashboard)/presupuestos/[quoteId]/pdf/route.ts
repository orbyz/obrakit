import { generateQuotePdf } from "@/lib/quote-pdf";
import { presentQuote } from "@/lib/quote-presentation";
import { getQuoteDocument } from "@/lib/quote-records";
import { requireActiveSubscription } from "@/lib/subscription/access";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ quoteId: string }> }) {
  const { quoteId } = await params;
  const access = await requireActiveSubscription();
  if (!access.allowed) return new Response(null, { status: 404 });

  const document = await getQuoteDocument(quoteId);
  if (!document) return new Response(null, { status: 404 });

  const pdf = await generateQuotePdf(presentQuote(document));

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="presupuesto-${quoteId}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
