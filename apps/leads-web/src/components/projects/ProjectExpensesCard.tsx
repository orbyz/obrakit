"use client";

import { useState } from "react";

import { getGastosByProject } from "@/app/actions/gastos";
import GastosList from "@/components/gastos/GastosList";
import { Card } from "@/components/ui/card/Card";
import { toast } from "@/components/ui/toast/toast";
import type { Gasto } from "@/types";

import { NewProjectExpenseSheet } from "./NewProjectExpenseSheet";

interface ProjectExpensesCardProps {
  projectId: string;
  initialGastos: Gasto[];
}

export function ProjectExpensesCard({
  projectId,
  initialGastos,
}: ProjectExpensesCardProps) {
  const [gastos, setGastos] = useState(initialGastos);

  async function refreshGastos() {
    try {
      setGastos(await getGastosByProject(projectId));
    } catch {
      toast.error("No se pudo actualizar la lista de gastos. Vuelve a cargar la página.");
    }
  }

  return (
    <Card className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">
            Gastos de la obra
          </h2>

          <p className="text-sm text-muted">
            Registra y consulta los gastos asociados a esta obra.
          </p>
        </div>

        <NewProjectExpenseSheet
          projectId={projectId}
          onSuccess={refreshGastos}
        />
      </div>

      <GastosList
        gastos={gastos}
        onDeleted={refreshGastos}
      />
    </Card>
  );
}
