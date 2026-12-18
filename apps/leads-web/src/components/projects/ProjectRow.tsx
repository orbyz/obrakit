import { TableCell, TableRow } from "@/components/ui/table";
import { formatCurrency } from "@/lib/formatters/currency";
import { formatDate } from "@/lib/formatters/date";
import type { ProjectDirectoryEntry } from "@/lib/project-directory";

import { ProjectDirectoryActions } from "./ProjectDirectoryActions";
import { ProjectStatusBadge } from "./ProjectStatusBadge";

export function ProjectRow({ project }: { project: ProjectDirectoryEntry }) {

  return (
    <TableRow>
      <TableCell className="min-w-40 break-words font-medium">{project.name}</TableCell>
      <TableCell>{project.client_name || "—"}</TableCell>
      <TableCell>
        <ProjectStatusBadge status={project.status} />
      </TableCell>
      <TableCell className="whitespace-nowrap text-muted">
        {project.planned_start_date ? formatDate(project.planned_start_date, "Europe/Madrid") : "—"}
      </TableCell>
      <TableCell className="whitespace-nowrap tabular-nums">
        {project.approved_budget == null ? "—" : formatCurrency(project.approved_budget)}
      </TableCell>
      <TableCell className="whitespace-nowrap tabular-nums">
        {formatCurrency(project.totalCost)}
        {project.hasUncalculatedLaborCost && <span className="block text-xs text-muted">Provisional</span>}
      </TableCell>
      <TableCell className="min-w-56">
        <ProjectDirectoryActions id={project.id} name={project.name} />
      </TableCell>
    </TableRow>
  );
}
