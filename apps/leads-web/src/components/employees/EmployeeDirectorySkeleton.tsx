import { Skeleton } from "@/components/ui/skeleton/Skeleton";

export default function EmployeeDirectorySkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-5" aria-busy="true">
      <p className="sr-only" role="status">Cargando empleados</p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <Skeleton className="h-28" key={index} />)}
      </div>
      <Skeleton className="h-32" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => <Skeleton className="h-72" key={index} />)}
      </div>
    </div>
  );
}
