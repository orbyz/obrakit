export const quoteStatus = {
  draft: { label: "Borrador", variant: "neutral" },
  ready: { label: "Listo para enviar", variant: "secondary" },
  sent: { label: "Enviado", variant: "warning" },
  accepted: { label: "Aceptado", variant: "success" },
} as const;

export type QuoteStatus = keyof typeof quoteStatus;
