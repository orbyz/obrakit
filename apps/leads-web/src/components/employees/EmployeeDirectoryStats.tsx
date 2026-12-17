import { HardHat, UserCheck, UserMinus, Users } from "lucide-react";

import StatCard from "@/components/ui/stat-card/StatCard";
import type { DirectoryEntry } from "@/lib/employee-directory";

export function EmployeeDirectoryStats({ entries }: { entries: DirectoryEntry[] }) {
  const counts = { available: 0, assigned: 0, unavailable: 0 };
  for (const { availability } of entries) counts[availability]++;
  const stats = [
    { label: "Total empleados", value: entries.length, icon: Users },
    { label: "Disponibles", value: counts.available, icon: UserCheck },
    { label: "En obras", value: counts.assigned, icon: HardHat },
    { label: "No disponibles", value: counts.unavailable, icon: UserMinus },
  ];
  return (
    <section aria-label="Indicadores del equipo" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map(({ label, value, icon: Icon }) => (
        <StatCard key={label} label={label} value={value} variant="neutral" className="shadow-none" icon={<Icon size={18} aria-hidden="true" />} />
      ))}
    </section>
  );
}
