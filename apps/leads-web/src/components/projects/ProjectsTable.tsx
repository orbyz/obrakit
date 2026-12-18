import { Card } from "@/components/ui/card";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ProjectDirectoryEntry } from "@/lib/project-directory";

import { ProjectRow } from "./ProjectRow";

export function ProjectsTable({ projects }: { projects: ProjectDirectoryEntry[] }) {
  return (
    <Card className="overflow-hidden p-0">
      <Table size="md">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Obra</TableHead>
            <TableHead>Cliente</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Inicio previsto</TableHead>
            <TableHead>Presupuesto</TableHead>
            <TableHead>Coste registrado</TableHead>
            <TableHead>Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((project) => <ProjectRow key={project.id} project={project} />)}
        </TableBody>
      </Table>
    </Card>
  );
}
