import { Badge } from "@/components/ui/badge";
import { PROJECT_STATUS } from "@/lib/constants/project-status";
import type { ProjectStatus } from "@/types";

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const { label, variant } = PROJECT_STATUS[status];
  return <Badge variant={variant}>{status === "in_progress" ? "En ejecución" : label}</Badge>;
}
