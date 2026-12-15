import { Input } from "@/components/ui/forms/Input";
import { PageSection } from "@/components/ui/page-section/PageSection";
import { formatQuoteAmount, previewQuoteEstimate, type QuoteEstimate } from "@/lib/quote-draft";

const costFields = [
  { key: "estimated_material_cost", label: "Materiales", help: "Pintura, azulejos y otros consumibles." },
  { key: "estimated_labor_cost", label: "Mano de obra", help: "El coste de tus horas y las de tu equipo." },
  { key: "estimated_other_cost", label: "Otros gastos", help: "Desplazamientos, alquileres o retirada de escombros." },
] as const;

const rateFields = [
  { key: "contingency_percent", label: "Reserva para imprevistos (%)", help: "Un extra sobre tus costes por si la obra se encarece." },
  { key: "target_margin_percent", label: "Margen objetivo (%)", help: "Qué parte de la venta quieres que te quede como beneficio." },
] as const;

const percent = new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 2 });

function EstimateValue({ label, value, loss, help }: { label: string; value: string; loss?: boolean; help?: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`mt-1 font-semibold tabular-nums ${loss ? "text-danger" : "text-text"}`}>{value}{help && <span className="mt-1 block text-sm font-normal text-muted">{help}</span>}</dd>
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
    <PageSection title="Coste previsto y margen" description="Calcula cuánto te costará la obra y cuánto te quedaría del precio al cliente, después del descuento y antes de impuestos.">
      {onChange ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {costFields.map(({ key, label, help }) => (
              <div key={key} className="space-y-1">
                <label htmlFor={`estimate-${key}`} className="block text-sm font-medium text-text">{label} (€)</label>
                <Input
                  id={`estimate-${key}`}
                  aria-describedby={`estimate-${key}-help`}
                  inputMode="decimal"
                  maxLength={12}
                  value={estimate[key]}
                  onChange={(event) => onChange({ ...estimate, [key]: event.target.value })}
                />
                <p id={`estimate-${key}-help`} className="text-xs text-muted">{help}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {rateFields.map(({ key, label, help }) => (
              <div key={key} className="space-y-1">
                <label htmlFor={`estimate-${key}`} className="block text-sm font-medium text-text">{label}</label>
                <Input
                  id={`estimate-${key}`}
                  aria-describedby={`estimate-${key}-help`}
                  inputMode="decimal"
                  maxLength={6}
                  value={estimate[key]}
                  onChange={(event) => onChange({
                    ...estimate,
                    [key]: event.target.value,
                  })}
                />
                <p id={`estimate-${key}-help`} className="text-xs text-muted">{help}</p>
              </div>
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
          {!complete && <p className="text-sm text-muted">El cálculo incluye solo los costes que has indicado.</p>}
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <EstimateValue label="Coste antes de imprevistos" value={formatQuoteAmount(values.directCost)} />
            <EstimateValue label={`Imprevistos (${percent.format(values.contingencyPercent / 100)})`} value={formatQuoteAmount(values.contingency)} />
            <EstimateValue label="Coste total previsto" value={formatQuoteAmount(values.estimatedCost)} />
            <EstimateValue label="Beneficio previsto" value={formatQuoteAmount(values.expectedProfit)} loss={loss} help="Lo que te quedaría después de cubrir el coste previsto." />
            <EstimateValue
              label="Margen previsto"
              help="Tu beneficio como porcentaje de la venta."
              value={values.expectedMargin === null ? "Sin importe de venta" : percent.format(values.expectedMargin)}
              loss={loss}
            />
            {values.targetPrice !== null && values.targetMarginPercent !== null && (
              <EstimateValue
                label="Precio orientativo sin impuestos"
                help={`Referencia de venta para ganar un ${percent.format(values.targetMarginPercent / 100)} de margen.`}
                value={formatQuoteAmount(values.targetPrice)}
              />
            )}
          </dl>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">Introduce los costes que conozcas. Escribe 0 si sabes que no habrá gasto en una categoría.</p>
      )}
    </PageSection>
  );
}
