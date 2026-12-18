import { ArrowRight, Info } from "lucide-react";
import Link from "next/link";

import { ProjectEditorSheet } from "./ProjectEditorSheet";

export function ProjectDirectoryActions({ id, name }: { id: string; name: string }) {
  const href = `/obras/${id}`;
  return (
    <div role="group" aria-label={`Acciones de ${name}`} className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Link href={`${href}#datos-de-la-obra`} className="inline-flex min-h-9 items-center gap-1.5 rounded text-sm text-muted hover:text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <Info size={16} aria-hidden="true" /> Consultar información de obra
      </Link>
      <ProjectEditorSheet projectId={id} compact />
      <Link href={href} className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded text-sm font-semibold text-text hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        Ver obra <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </div>
  );
}
