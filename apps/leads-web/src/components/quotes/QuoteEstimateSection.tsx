import { Input } from "@/components/ui/forms/Input";
import { PageSection } from "@/components/ui/page-section/PageSection";
import { formatQuoteAmount, previewQuoteEstimate, type QuoteEstimate } from "@/lib/quote-draft";

const costFields = [
  { key: "estimated_material_cost", label: "Materiales" },
  { key: "estimated_labor_cost", label: "Mano de obra" },
  { key: "estimated_other_cost", label: "Otros gastos" },
] as const;

const rateFields = [
  { key: "contingency_percent", label: "Reserva de imprevistos (%)" },
  { key: "target_margin_percent", label: "Margen objetivo (%)" },
] as const;

const percent = new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 2 });

function EstimateValue({ label, value, loss }: { label: string; value: string; loss?: boolean }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`mt-1 font-semibold tabular-nums ${loss ? "text-danger" : "text-text"}`}>{value}</dd>
    </div>
  );
}

export function QuoteEstimateSection({
  estimate,
  netSales,
  onChange,
}: {
  estimate: QuoteEstimate;
  netSales: number;
  onChange?: (estimate: QuoteEstimate) => void;
}) {
  const values = previewQuoteEstimate(estimate, netSales);
  if (!onChange && !values) return null;

  const complete = costFields.every(({ key }) => estimate[key] !== "");
  const loss = values ? values.expectedProfit < 0 : false;

  return (
    <PageSection title="Coste previsto y margen" description="Estimación interna calculada sobre la venta después del descuento y antes de impuestos.">
      {onChange ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {costFields.map(({ key, label }) => (
              <label key={key} className="block space-y-1 text-sm font-medium text-text">
                <span>{label} (€)</span>
                <Input
                  inputMode="decimal"
                  maxLength={12}
                  value={estimate[key]}
                  onChange={(event) => onChange({ ...estimate, [key]: event.target.value })}
                />
              </label>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {rateFields.map(({ key, label }) => (
              <label key={key} className="block space-y-1 text-sm font-medium text-text">
                <span>{label}</span>
                <Input
                  inputMode="decimal"
                  maxLength={6}
                  value={estimate[key]}
                  onChange={(event) => onChange({
                    ...estimate,
                    [key]: event.target.value,
                  })}
                />
              </label>
            ))}
          </div>
        </div>
      ) : (
        <dl className="grid gap-3 sm:grid-cols-3">
          {costFields.map(({ key, label }) => (
            <EstimateValue
              key={key}
              label={label}
              value={estimate[key] ? formatQuoteAmount(Number(estimate[key])) : "Pendiente"}
            />
          ))}
        </dl>
      )}

      {values ? (
        <div className="mt-5 space-y-3 rounded-lg border border-border bg-background p-4">
          {!complete && <p className="text-sm text-muted">Estimación parcial. Hay costes pendientes de indicar.</p>}
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <EstimateValue label="Coste directo previsto" value={formatQuoteAmount(values.directCost)} />
            <EstimateValue label={`Imprevistos (${percent.format(values.contingencyPercent / 100)})`} value={formatQuoteAmount(values.contingency)} />
            <EstimateValue label="Coste total previsto" value={formatQuoteAmount(values.estimatedCost)} />
            <EstimateValue label="Beneficio previsto" value={formatQuoteAmount(values.expectedProfit)} loss={loss} />
            <EstimateValue
              label="Margen previsto"
              value={values.expectedMargin === null ? "Sin importe de venta" : percent.format(values.expectedMargin)}
              loss={loss}
            />
            {values.targetPrice !== null && values.targetMarginPercent !== null && (
              <EstimateValue
                label={`Precio orientativo sin impuestos · objetivo ${percent.format(values.targetMarginPercent / 100)}`}
                value={formatQuoteAmount(values.targetPrice)}
              />
            )}
          </dl>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">Introduce costes válidos para calcular la estimación. Usa 0 cuando un coste sea cero.</p>
      )}
    </PageSection>
  );
}
