export function formatWorkedHours(totalMinutes: number, { compact = false } = {}) {
  const roundedMinutes = Math.round(totalMinutes);
  const hours = Math.floor(roundedMinutes / 60);
  const minutes = roundedMinutes % 60;
  if (compact && minutes === 0) return `${hours} h`;
  return `${hours} h ${minutes.toString().padStart(2, "0")} min`;
}
