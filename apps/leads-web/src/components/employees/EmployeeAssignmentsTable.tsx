"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";
import { Tabs } from "@/components/ui/tabs/Tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { assignmentStatusConfig } from "@/lib/constants/assignment-status";
import { isProjectClosed } from "@/lib/constants/project-status";
import type { EmployeeAssignment } from "@/types";

import { AssignmentStatusActions } from "./AssignmentStatusActions";

const assignmentTabs = ["current", "planned", "history"] as const;
type AssignmentTab = (typeof assignmentTabs)[number];

const assignmentTabConfig = {
  current: { label: "Actuales", emptyTitle: "No hay asignaciones actuales." },
  planned: { label: "Planificadas", emptyTitle: "No hay asignaciones planificadas." },
  history: { label: "Histórico", emptyTitle: "No hay asignaciones en el histórico." },
};

interface EmployeeAssignmentsTableProps {
  assignments: readonly EmployeeAssignment[];
}

function formatDate(date: string | null) {
  if (!date) return "-";

  return new Date(date).toLocaleDateString("es-ES", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function EmployeeAssignmentsTable({
  assignments,
}: EmployeeAssignmentsTableProps) {
  const [selectedTab, setSelectedTab] = useState<AssignmentTab>("current");
  const groupedAssignments = {
    current: [
      ...assignments.filter(({ status }) => status === "active"),
      ...assignments.filter(({ status }) => status === "paused"),
    ],
    planned: assignments.filter(({ status }) => status === "planned"),
    history: assignments.filter(
      ({ status }) => status === "finished" || status === "cancelled",
    ),
  };
  const visibleAssignments = groupedAssignments[selectedTab];
  const activeTab = assignmentTabConfig[selectedTab];

  return (
    <>
      <Tabs
        value={selectedTab}
        onChange={setSelectedTab}
        items={assignmentTabs.map((value) => ({
          value,
          label: `${assignmentTabConfig[value].label} (${groupedAssignments[value].length})`,
        }))}
      />

      {visibleAssignments.length === 0 ? (
        <EmptyState title={activeTab.emptyTitle} />
      ) : (
        <Table className="min-w-[800px] table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[24%]">Obra</TableHead>
              <TableHead className="w-[18%]">Rol</TableHead>
              <TableHead className="w-[14%]">Estado</TableHead>
              <TableHead className="w-[14%]">Fecha inicio</TableHead>
              <TableHead className="w-[14%]">Fecha fin</TableHead>
              <TableHead className="w-[16%]">Acciones</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {visibleAssignments.map((assignment) => (
              <TableRow key={assignment.id}>
                <TableCell
                  className="max-w-0 truncate"
                  title={assignment.project?.name}
                >
                  {assignment.project?.name ?? "Obra no disponible"}
                </TableCell>

                <TableCell
                  className="max-w-0 truncate"
                  title={assignment.role}
                >
                  {assignment.role}
                </TableCell>

                <TableCell>
                  <Badge
                    variant={
                      assignmentStatusConfig[assignment.status].badgeVariant
                    }
                  >
                    {assignmentStatusConfig[assignment.status].label}
                  </Badge>
                </TableCell>

                <TableCell className="whitespace-nowrap">
                  {formatDate(assignment.start_date)}
                </TableCell>

                <TableCell className="whitespace-nowrap">
                  {formatDate(assignment.end_date)}
                </TableCell>

                <TableCell>
                  {assignment.project && !isProjectClosed(assignment.project.status) && (
                    <AssignmentStatusActions
                      assignmentId={assignment.id}
                      status={assignment.status}
                    />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
