import { getEmployeePayments } from "@/app/actions/employee-payments";
import { Alert } from "@/components/ui/alert/Alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/forms";
import { PageSection } from "@/components/ui/page-section/PageSection";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency } from "@/lib/formatters/currency";
import { formatDate } from "@/lib/formatters/date";
import { paymentMethods } from "@/lib/general-expenses/model";

import { EmployeePaymentSheet } from "./EmployeePaymentSheet";

const money = (cents: number) => formatCurrency(cents / 100);
const date = (value: string) => formatDate(value, "UTC");
const right = "whitespace-nowrap text-right tabular-nums";

export async function EmployeePaymentsSection({ employeeId, from, to, today, week, projectId }: {
  employeeId: string;
  from: string;
  to: string;
  today: string;
  week: string;
  projectId?: string;
}) {
  const section = await getEmployeePayments(employeeId, from, to);
  const rows = section?.balances ?? [];
  const dueRows = rows.filter((row) => row.work_date <= today && row.cost_cents !== null);
  const payable = dueRows.filter((row) => (row.cost_cents ?? 0) > row.paid_cents);
  const costs = dueRows.reduce((total, row) => total + (row.cost_cents ?? 0), 0);
  const paid = rows.reduce((total, row) => total + row.paid_cents, 0);
  const pending = payable.reduce((total, row) => total + (row.cost_cents ?? 0) - row.paid_cents, 0);
  const overpaid = dueRows.reduce((total, row) => total + Math.max(0, row.paid_cents - (row.cost_cents ?? 0)), 0);

  return (
    <PageSection id="pagos" title="Pagos" className="mt-6 scroll-mt-24"
      actions={section?.canEdit && payable.length > 0 && <EmployeePaymentSheet employeeId={employeeId} rows={payable} today={today} />}>
      <form action={`/empleados/${employeeId}#pagos`} className="mb-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="semana" value={week} />
        {projectId && <input type="hidden" name="obra" value={projectId} />}
        <label className="space-y-1 text-sm font-medium">
          <span>Desde</span>
          <Input name="pagosDesde" type="date" defaultValue={from} required />
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>Hasta</span>
          <Input name="pagosHasta" type="date" defaultValue={to} required />
        </label>
        <Button type="submit" variant="outline">Filtrar pagos</Button>
      </form>

      {!section ? <Alert variant="error">No se pudo consultar Pagos en este entorno.</Alert> : (
        <div className="space-y-5">
          <dl className="grid gap-3 sm:grid-cols-3">
            {[
              ["Importe de las jornadas", costs],
              ["Pagado", paid],
              ["Pendiente", pending],
            ].map(([label, amount]) => (
              <div key={label} className="rounded-lg border border-border bg-background px-4 py-3">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{money(Number(amount))}</dd>
              </div>
            ))}
          </dl>
          {overpaid > 0 && <Alert variant="warning">{money(overpaid)} pagados de más en las jornadas del período.</Alert>}
          {rows.length ? (
            <Table aria-label="Saldo de las jornadas">
              <TableHeader><TableRow>
                <TableHead>Jornada</TableHead><TableHead>Obra</TableHead>
                <TableHead className="text-right">Importe</TableHead>
                <TableHead className="text-right">Aplicado</TableHead>
                <TableHead className="text-right">Pendiente</TableHead><TableHead>Estado</TableHead>
              </TableRow></TableHeader>
              <TableBody>{rows.map((row) => {
                const future = row.work_date > today;
                const known = row.cost_cents !== null;
                const due = (row.cost_cents ?? 0) - row.paid_cents;
                const label = future ? "Programada" : !known ? "Sin coste imputado" : due < 0 ? "Pagado de más"
                  : due === 0 ? row.paid_cents ? "Pagada" : "Sin importe" : row.paid_cents ? "Pago parcial" : "Pendiente";
                const variant = future || !known || label === "Sin importe" ? "neutral" : due === 0 ? "success" : "warning";
                return <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap">{date(row.work_date)}</TableCell>
                  <TableCell>{row.project_name ?? "Obra no disponible"}</TableCell>
                  <TableCell className={right}>{row.cost_cents === null ? "—" : money(row.cost_cents)}</TableCell>
                  <TableCell className={right}>{money(row.paid_cents)}</TableCell>
                  <TableCell className={right}>{future || !known ? "—" : money(Math.max(0, due))}</TableCell>
                  <TableCell><Badge variant={variant}>{label}</Badge></TableCell>
                </TableRow>;
              })}</TableBody>
            </Table>
          ) : <p className="text-sm text-muted">No hay jornadas registradas en este período.</p>}
          <div className="border-t border-border pt-4">
            <h3 className="mb-2 text-base font-semibold">Historial por fecha de pago</h3>
            <p className="mb-3 text-sm text-muted">El saldo de arriba muestra los pagos aplicados a las jornadas del período, aunque se hayan pagado en otra fecha.</p>
            {section.history.length ? <ul className="divide-y divide-border">
              {section.history.map((payment) => (
                <li key={payment.id} className="py-2">
                  <details>
                    <summary className="cursor-pointer rounded px-2 py-2 text-sm font-medium hover:bg-surface-muted">
                      {date(payment.paid_on)} · {money(payment.amount_cents)} · {paymentMethods[payment.payment_method as keyof typeof paymentMethods] ?? "Otro"}
                      {payment.reference && ` · ${payment.reference}`}
                    </summary>
                    <ul className="space-y-1 px-2 py-2 text-sm text-muted">
                      {[...payment.allocations].sort((a, b) => (a.worklog?.work_date ?? "").localeCompare(b.worklog?.work_date ?? "")).map((allocation, index) => (
                        <li key={index}>{allocation.worklog ? date(allocation.worklog.work_date) : "Jornada"} · {money(allocation.amount_cents)}</li>
                      ))}
                    </ul>
                    {payment.notes && <p className="whitespace-pre-wrap break-words px-2 pb-2 text-sm">{payment.notes}</p>}
                  </details>
                </li>
              ))}
            </ul> : <p className="text-sm text-muted">No hay pagos registrados con fecha de pago en este período.</p>}
          </div>
        </div>
      )}
    </PageSection>
  );
}
