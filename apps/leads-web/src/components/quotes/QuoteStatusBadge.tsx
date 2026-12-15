import { Badge } from "@/components/ui/badge/Badge";
import { quoteStatus, type QuoteStatus } from "@/lib/quote-status";

export function QuoteStatusBadge({ status }: { status: QuoteStatus }) {
  const { label, variant } = quoteStatus[status];
  return <Badge variant={variant}>{label}</Badge>;
}
