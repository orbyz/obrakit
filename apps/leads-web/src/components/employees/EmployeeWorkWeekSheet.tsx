"use client";

import { useRef, useState, type FormEvent } from "react";

import { createEmployeeWorkWeekAction } from "@/app/actions/employee-worklogs";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/dialog/Sheet";
import { Input } from "@/components/ui/forms/Input";
import { Label } from "@/components/ui/forms/Label";
import { Select } from "@/components/ui/forms/Select";
import { toast } from "@/components/ui/toast/toast";
import { addCalendarDays as addDays, getCalendarWeekEnd } from "@/lib/formatters/calendar-week";
import type { EmployeeAssignment } from "@/types";



interface EmployeeWorkWeekSheetProps {
  assignments: EmployeeAssignment[];
  initialWeekStart: string;
  onExternalClose?: () => void;
}

const weekDayLabels = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const shortWeekDayLabels = ["L", "M", "X", "J", "V", "S", "D"];


function formatTime(time: string | null | undefined, fallback: string): string {
  return time ? time.slice(0, 5) : fallback;
}

function formatWeekRange(weekStart: string): string {
  return `${weekStart} — ${getCalendarWeekEnd(weekStart)}`;
}

function getDefaultSelectedDates(
  assignment: EmployeeAssignment | undefined,
  weekStart: string,
): string[] {
  if (!assignment || !weekStart) return [];

  const assignmentEndDate = assignment.end_date ?? "9999-12-31";

  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index);
    const isoWeekDay = index + 1;

    return {
      date,
      selected:
        assignment.work_days.includes(isoWeekDay) &&
        date >= assignment.start_date &&
        date <= assignmentEndDate,
    };
  })
    .filter((day) => day.selected)
    .map((day) => day.date);
}

function formatHabitualDays(workDays: number[]): string {
  return workDays
    .slice()
    .sort((a, b) => a - b)
    .map((day) => shortWeekDayLabels[day - 1])
    .join(" ");
}

function formatWorkedMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (remainder === 0) return `${hours} h`;

  return `${hours} h ${remainder.toString().padStart(2, "0")} min`;
}

function calculateWorkedMinutes(startTime: string, endTime: string, breakMinutes: number): number {
  const [startHours, startMinutes] = startTime.split(":").map(Number);
  const [endHours, endMinutes] = endTime.split(":").map(Number);

  return endHours * 60 + endMinutes - (startHours * 60 + startMinutes) - breakMinutes;
}

export function EmployeeWorkWeekSheet({ assignments, initialWeekStart, onExternalClose }: EmployeeWorkWeekSheetProps) {
  const [open, setOpen] = useState(Boolean(onExternalClose));
  const pendingRef = useRef(false);

  function cancel() {
    if (!pendingRef.current) setOpen(false);
  }

  return (
    <Sheet open={open} onOpenChange={(next) => next ? setOpen(true) : cancel()}>
      {!onExternalClose && <SheetTrigger asChild><Button>Nueva jornada</Button></SheetTrigger>}
      <SheetContent onCloseAutoFocus={onExternalClose ? (event) => {
        event.preventDefault();
        onExternalClose();
      } : undefined}>
        <header className="shrink-0 p-4 sm:p-6">
          <SheetTitle>Nueva jornada</SheetTitle>
          <SheetDescription className="mt-1">Confirma los días trabajados y el horario de la semana.</SheetDescription>
        </header>
        <WorkWeekForm assignments={assignments} initialWeekStart={initialWeekStart} onCancel={cancel}
          onSuccess={() => setOpen(false)} onPending={(value) => { pendingRef.current = value; }} />
      </SheetContent>
    </Sheet>
  );
}

function WorkWeekForm({ assignments, initialWeekStart, onCancel, onSuccess, onPending }: {
  assignments: EmployeeAssignment[];
  initialWeekStart: string;
  onCancel: () => void;
  onSuccess: () => void;
  onPending: (pending: boolean) => void;
}) {
  const activeAssignments = assignments.filter(
    (assignment) => assignment.status === "active",
  );
  const [assignmentId, setAssignmentId] = useState(activeAssignments[0]?.id ?? "");
  const [weekStart, setWeekStart] = useState(initialWeekStart);
  const selectedAssignment = activeAssignments.find(
    (assignment) => assignment.id === assignmentId,
  );
  const [selectedDates, setSelectedDates] = useState<string[]>(() =>
    getDefaultSelectedDates(selectedAssignment, weekStart),
  );
  const [startTime, setStartTime] = useState(() =>
    formatTime(selectedAssignment?.default_start_time, "08:00"),
  );
  const [endTime, setEndTime] = useState(() =>
    formatTime(selectedAssignment?.default_end_time, "17:00"),
  );
  const [breakMinutes, setBreakMinutes] = useState(
    () => selectedAssignment?.default_break_minutes ?? 60,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const weekDays = weekStart ? Array.from({ length: 7 }, (_, index) => ({
    date: addDays(weekStart, index),
    label: weekDayLabels[index],
  })) : [];
  const totalWorkedMinutes = Math.max(0,
    calculateWorkedMinutes(startTime, endTime, breakMinutes) * selectedDates.length);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const data = new FormData(event.currentTarget);
    busy.current = true;
    setPending(true);
    onPending(true);
    setError("");
    try {
      const result = await createEmployeeWorkWeekAction({ error: null, success: false }, data);
      if (result.success) {
        toast.success("Semana registrada correctamente.");
        onSuccess();
      } else {
        setError(result.error ?? "No se pudo registrar la semana.");
      }
    } catch {
      setError("No se pudo registrar la semana. Vuelve a intentarlo.");
    } finally {
      busy.current = false;
      setPending(false);
      onPending(false);
    }
  }

  function toggleDate(date: string) {
    setSelectedDates((currentDates) =>
      currentDates.includes(date)
        ? currentDates.filter((currentDate) => currentDate !== date)
        : [...currentDates, date].sort(),
    );
  }

  function handleAssignmentChange(nextAssignmentId: string) {
    setAssignmentId(nextAssignmentId);

    const nextAssignment = activeAssignments.find(
      (assignment) => assignment.id === nextAssignmentId,
    );

    if (!nextAssignment) return;

    setSelectedDates(getDefaultSelectedDates(nextAssignment, weekStart));
    setStartTime(formatTime(nextAssignment.default_start_time, "08:00"));
    setEndTime(formatTime(nextAssignment.default_end_time, "17:00"));
    setBreakMinutes(nextAssignment.default_break_minutes ?? 60);
  }

  function handleWeekChange(nextWeekStart: string) {
    setWeekStart(nextWeekStart);
    setSelectedDates(getDefaultSelectedDates(selectedAssignment, nextWeekStart));
  }

  if (activeAssignments.length === 0) return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="flex-1 px-4 text-sm text-muted sm:px-6">No existen asignaciones activas para registrar jornadas.</p>
      <footer className="flex shrink-0 justify-end border-t border-border p-4 sm:px-6">
        <Button variant="outline" onClick={onCancel}>Cerrar</Button>
      </footer>
    </div>
  );

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" aria-busy={pending}>
      <fieldset disabled={pending} className="min-h-0 min-w-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pb-6 sm:px-6">
        {error && <Alert variant="error">{error}</Alert>}
        <div>
          <Label className="mb-1 block text-sm font-medium" htmlFor="assignment_id">
            Asignación
          </Label>
          <Select
            id="assignment_id"
            name="assignment_id"
            required
            value={assignmentId}
            onChange={(event) => handleAssignmentChange(event.target.value)}
          >
            {activeAssignments.map((assignment) => (
              <option key={assignment.id} value={assignment.id}>
                {assignment.project?.name ?? "Obra sin nombre"} · {assignment.role}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <Label className="mb-1 block text-sm font-medium" htmlFor="week_start">
            Semana
          </Label>
          <Input
            id="week_start"
            name="week_start"
            type="date"
            value={weekStart}
            onChange={(event) => handleWeekChange(event.target.value)}
            required
          />
          {weekStart && <p className="mt-1 text-xs text-muted">{formatWeekRange(weekStart)}</p>}
        </div>

        {selectedAssignment && (
          <div className="rounded-xl border border-border bg-background p-4 text-sm">
            <p className="font-medium">
              {selectedAssignment.project?.name ?? "Obra sin nombre"}
            </p>
            <p className="mt-1 text-muted">
              {selectedAssignment.start_date} → {selectedAssignment.end_date ?? "sin fecha fin"}
            </p>
            <p className="mt-1 text-muted">
              Días habituales: {formatHabitualDays(selectedAssignment.work_days)}
            </p>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label className="mb-1 block text-sm font-medium" htmlFor="start_time">
              Inicio
            </Label>
            <Input
              id="start_time"
              name="start_time"
              type="time"
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
              required
            />
          </div>

          <div>
            <Label className="mb-1 block text-sm font-medium" htmlFor="end_time">
              Fin
            </Label>
            <Input
              id="end_time"
              name="end_time"
              type="time"
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
              required
            />
          </div>

          <div>
            <Label className="mb-1 block text-sm font-medium" htmlFor="break_minutes">
              Descanso
            </Label>
            <Input
              id="break_minutes"
              name="break_minutes"
              type="number"
              min="0"
              value={breakMinutes}
              onChange={(event) => setBreakMinutes(Number(event.target.value))}
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Días trabajados</p>
          <div className="space-y-2">
            {weekDays.map((day) => (
              <label
                key={day.date}
                className="flex items-center justify-between rounded-xl border border-border bg-background px-4 py-3 text-sm"
              >
                <span>
                  {day.label} <span className="text-muted">{day.date}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-muted">
                    {selectedDates.includes(day.date) ? "Trabajado" : "No trabajado"}
                  </span>
                  <input
                    type="checkbox"
                    name="work_dates"
                    value={day.date}
                    checked={selectedDates.includes(day.date)}
                    onChange={() => toggleDate(day.date)}
                    className="h-4 w-4"
                  />
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/10 p-4 text-sm font-medium text-secondary">
          Total previsto de la semana: {formatWorkedMinutes(totalWorkedMinutes)}
        </div>

      </fieldset>
      <footer className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border p-4 sm:px-6">
        <Button variant="outline" disabled={pending} onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={pending || selectedDates.length === 0}>
          {pending ? "Registrando…" : "Confirmar semana"}
        </Button>
      </footer>
    </form>
  );
}
