import type { EstadoLead, OrigenLead, Seguimiento, TipoObra } from "@/types";

export const leadStatuses = {
  nuevo: { label: "Nuevo", column: "Nuevas", variant: "primary" },
  en_curso: { label: "En curso", column: "En curso", variant: "warning" },
  cerrado: { label: "Cerrado", column: "Cerradas", variant: "success" },
} as const satisfies Record<EstadoLead, { label: string; column: string; variant: string }>;

export const leadTypes: Record<TipoObra, string> = {
  bano: "Baño",
  cocina: "Cocina",
  pintura: "Pintura",
  integral: "Integral",
  otro: "Otro",
};

export const leadOrigins: Record<OrigenLead, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  recomendacion: "Recomendación",
  web: "Web",
  otro: "Otro",
};

export const followUpLabels: Record<Seguimiento["tipo"], string> = {
  llamada: "Llamada",
  whatsapp: "WhatsApp",
  visita: "Visita",
  presupuesto: "Presupuesto",
  nota: "Nota",
};

export function getOpportunityAction({ id, estado, projectId, quoteId }: {
  id: string;
  estado: EstadoLead;
  projectId?: string | null;
  quoteId?: string | null;
}) {
  if (projectId) return { label: "Ver obra", href: `/obras/${projectId}` };
  if (estado === "cerrado") return { label: "Ir a generar obra", href: `/leads/${id}#conversion-a-obra` };
  if (quoteId) return { label: "Ver presupuesto", href: `/presupuestos/${quoteId}` };
  return null;
}
