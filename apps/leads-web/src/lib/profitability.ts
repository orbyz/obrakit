import type {
  ProjectCost,
  ProjectFinancialData,
  ProjectProfitability,
} from "@/types/profitability";

function normalizeAmount(value: number): number {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function calculateCostTotal(cost: ProjectCost): number {
  if (
    Number.isFinite(cost.totalCost) &&
    cost.totalCost >= 0
  ) {
    return cost.totalCost;
  }

  const quantity = normalizeAmount(cost.quantity);
  const unitCost = normalizeAmount(cost.unitCost);

  return quantity * unitCost;
}

const currencyPrecision = new Intl.NumberFormat("en-US", {
  useGrouping: false,
  maximumFractionDigits: 2,
});

function roundForDisplay(value: number) {
  return Number(currencyPrecision.format(value));
}

export function calculateProjectProfitability(
  financialData: ProjectFinancialData,
): ProjectProfitability {
  const revenue = normalizeAmount(
    financialData.revenue.amount,
  );

  let materialCost = 0;
  let laborCost = 0;
  let expenseCost = 0;
  let hasKnownLaborCost = false;

  for (const cost of financialData.costs) {
    const totalCost = calculateCostTotal(cost);

    switch (cost.category) {
      case "material":
        materialCost += totalCost;
        break;

      case "labor":
        hasKnownLaborCost = true;
        laborCost += totalCost;
        break;

      case "expense":
        expenseCost += totalCost;
        break;
    }
  }

  const totalCost =
    materialCost +
    laborCost +
    expenseCost;

  const grossProfit = revenue - totalCost;

  const margin =
    revenue > 0
      ? (grossProfit / revenue) * 100
      : 0;

  return {
    revenue: Number(revenue.toFixed(2)),
    materialCost: Number(materialCost.toFixed(2)),
    laborCost: financialData.hasUncalculatedLaborCost && !hasKnownLaborCost
      ? null
      : roundForDisplay(laborCost),
    expenseCost: Number(expenseCost.toFixed(2)),
    totalCost: roundForDisplay(totalCost),
    grossProfit: roundForDisplay(grossProfit),
    margin: Number(margin.toFixed(2)),
    hasUncalculatedLaborCost:
      financialData.hasUncalculatedLaborCost,
  };
}
