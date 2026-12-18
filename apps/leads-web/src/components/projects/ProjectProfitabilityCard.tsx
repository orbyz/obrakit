import { Card } from "@/components/ui/card";
import type { ProjectProfitability } from "@/types/profitability";

interface ProjectProfitabilityCardProps {
  profitability: ProjectProfitability;
  approvedBudget: number | null;
}

function formatCurrency(value: number): string {
  return value.toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatPercentage(value: number): string {
  return value.toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function ProjectProfitabilityCard({
  profitability,
  approvedBudget,
}: ProjectProfitabilityCardProps) {
  const isProfitable = profitability.grossProfit >= 0;

  return (
    <Card className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">
          Rentabilidad
        </h2>

        <p className="text-sm text-muted">
          Resumen económico de la obra
        </p>
        {profitability.hasUncalculatedLaborCost && (
          <div className="rounded-lg border border-border bg-background px-4 py-3 text-sm">
            <p className="font-medium">
              Coste de mano de obra incompleto
            </p>

            <p className="mt-1 text-muted">
              Hay jornadas sin coste calculable. Los importes y el margen son provisionales y solo incluyen los costes conocidos.
            </p>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <p className="text-sm text-muted">
            Presupuesto
          </p>

          <p className="text-xl font-semibold">
            {approvedBudget == null ? "Sin indicar" : `${formatCurrency(approvedBudget)} €`}
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-sm text-muted">
            Coste registrado
          </p>

          <p className="text-xl font-semibold">
            {formatCurrency(profitability.totalCost)} €
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-sm text-muted">
            Beneficio
          </p>

          <p
            className={`text-xl font-semibold ${
              isProfitable
                ? "text-green-600"
                : "text-red-600"
            }`}
          >
            {formatCurrency(profitability.grossProfit)} €
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-sm text-muted">
            Margen
          </p>

          <p
            className={`text-xl font-semibold ${
              isProfitable
                ? "text-green-600"
                : "text-red-600"
            }`}
          >
            {formatPercentage(profitability.margin)} %
          </p>
        </div>
      </div>

      <div className="border-t pt-4">
        <p className="mb-3 text-sm font-medium">
          Desglose de costes
        </p>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border p-4">
            <p className="text-sm text-muted">
              Materiales
            </p>

            <p className="mt-2 text-lg font-semibold">
              {formatCurrency(profitability.materialCost)} €
            </p>
          </div>

          <div className="rounded-lg border p-4">
            <p className="text-sm text-muted">
              Mano de obra
            </p>

            <p className="mt-2 text-lg font-semibold">
              {profitability.laborCost === null ? "No calculado" : `${formatCurrency(profitability.laborCost)} €`}
            </p>
          </div>

          <div className="rounded-lg border p-4">
            <p className="text-sm text-muted">
              Gastos
            </p>

            <p className="mt-2 text-lg font-semibold">
              {formatCurrency(profitability.expenseCost)} €
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}
