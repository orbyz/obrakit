const businessDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function addCalendarDays(date: string, days: number) {
  // Work dates are calendar dates. Use UTC for arithmetic, never local getters.
  const calendarDate = new Date(`${date}T00:00:00Z`);
  calendarDate.setUTCDate(calendarDate.getUTCDate() + days);
  return calendarDate.toISOString().slice(0, 10);
}

export function getCalendarWeekStart(date: string) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addCalendarDays(date, -((day + 6) % 7));
}

export function getCalendarWeekEnd(weekStart: string) {
  return addCalendarDays(weekStart, 6);
}

export function getBusinessCalendarDate(now = new Date()) {
  const parts = businessDate.formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function getCurrentCalendarWeekStart(now = new Date()) {
  return getCalendarWeekStart(getBusinessCalendarDate(now));
}
