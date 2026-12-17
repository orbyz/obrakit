"use client";

import type { EmployeeAssignment } from "@/types";

import { EmployeeWorkWeekDialog } from "./EmployeeWorkWeekDialog";

interface EmployeeWorkLogDialogProps {
  assignments: EmployeeAssignment[];
  weekStart: string;
  onExternalClose?: () => void;
}

export function EmployeeWorkLogDialog({
  assignments,
  weekStart,
  onExternalClose,
}: EmployeeWorkLogDialogProps) {
  return <EmployeeWorkWeekDialog assignments={assignments} initialWeekStart={weekStart} onExternalClose={onExternalClose} />;
}
