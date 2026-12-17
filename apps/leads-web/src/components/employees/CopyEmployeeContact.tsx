"use client";

import { Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast/toast";

export function CopyEmployeeContact({ value, label }: { value: string; label: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copiado.`);
    } catch {
      toast.error("No se pudo copiar. Puedes seleccionar el texto y copiarlo manualmente.");
    }
  }

  return (
    <Button variant="outline" size="sm" className="size-8 shrink-0 p-0" aria-label={`Copiar ${label.toLocaleLowerCase("es-ES")}`} title={`Copiar ${label.toLocaleLowerCase("es-ES")}`} onClick={copy}>
      <Copy size={14} aria-hidden="true" />
    </Button>
  );
}
