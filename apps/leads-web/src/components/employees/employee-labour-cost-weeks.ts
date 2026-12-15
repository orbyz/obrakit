import { getCalendarWeekEnd, getCalendarWeekStart } from "@/lib/formatters/calendar-week";
import type { LabourCostWorkLog } from "@/types";

export function summarizeLabourCostRows(rows: readonly LabourCostWorkLog[]) {
  let minutes = 0;
  let knownCost: number | null = null;
  let unknownCount = 0;

  for (const row of rows) {
    minutes += row.worked_minutes;
    if (row.coste === null) {
      unknownCount++;
    } else {
      knownCost = (knownCost ?? 0) + row.coste;
    }
  }

  return {
    minutes,
    knownCost,
    unknownCount,
    totalCost: unknownCount > 0 ? null : knownCost ?? 0,
  };
}

export function groupLabourCostWeeks(rows: readonly LabourCostWorkLog[]) {
  const groups = new Map<string, LabourCostWorkLog[]>();
  for (const row of rows) {
    const start = getCalendarWeekStart(row.fecha);
    const group = groups.get(start);
    if (group) group.push(row);
    else groups.set(start, [row]);
  }

  return [...groups].sort(([a], [b]) => b.localeCompare(a)).map(([start, worklogs]) => {
    worklogs.sort((a, b) => b.fecha.localeCompare(a.fecha));

    return {
      start,
      end: getCalendarWeekEnd(start),
      worklogs,
      ...summarizeLabourCostRows(worklogs),
    };
  });
}

export type LabourCostWeek = ReturnType<typeof groupLabourCostWeeks>[number];
