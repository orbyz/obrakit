"use client";

import type { EmployeeAssignment } from "@/types";

import { EmployeeWorkWeekDialog } from "./EmployeeWorkWeekDialog";

interface EmployeeWorkLogDialogProps {
  assignments: EmployeeAssignment[];
  weekStart: string;
}

export function EmployeeWorkLogDialog({
  assignments,
  weekStart,
}: EmployeeWorkLogDialogProps) {
  return <EmployeeWorkWeekDialog assignments={assignments} initialWeekStart={weekStart} />;
}
