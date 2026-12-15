"use client";

import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";

export default function DashboardError({ reset }: { reset: () => void }) {
  return (
    <div className="space-y-4">
      <Alert variant="error">No se pudieron cargar todos los datos de esta página.</Alert>
      <Button variant="outline" onClick={reset}>Volver a intentar</Button>
    </div>
  );
}
