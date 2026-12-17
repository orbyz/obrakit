import { UserRound } from "lucide-react";

export function EmployeeAvatar({ firstName, lastName, large = false }: { firstName: string; lastName: string | null; large?: boolean }) {
  const initials = [firstName, lastName].map((name) => name?.trim().charAt(0) ?? "").join("").toLocaleUpperCase("es-ES");
  return (
    <span aria-hidden="true" className={`flex ${large ? "size-14" : "size-12"} shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-text`}>
      {initials || (large && <UserRound size={24} />)}
    </span>
  );
}
