"use client";

import { Plus, Receipt } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";
import { Input, Select } from "@/components/ui/forms";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import StatCard from "@/components/ui/stat-card/StatCard";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast/toast";
import { formatCurrency } from "@/lib/formatters/currency";
import {
  expenseCategories,
  expenseStatus,
  type GeneralExpense,
} from "@/lib/general-expenses/model";
import { GeneralExpenseDialog } from "./GeneralExpenseDialog";

const statuses = {
  paid: { label: "Pagado", variant: "success" },
  pending: { label: "Pendiente", variant: "warning" },
  overdue: { label: "Vencido", variant: "danger" },
} as const;

const dateFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const pageSize = 20;
type StatusFilter = "all" | "unpaid" | keyof typeof statuses;

function StatusBadge({
  expense,
  today,
}: {
  expense: GeneralExpense;
  today: string;
}) {
  const { label, variant } = statuses[expenseStatus(expense, today)];
  return <Badge variant={variant}>{label}</Badge>;
}

function normalize(text: string) {
  return text
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

export function GeneralExpensesClient({
  expenses,
  month,
  today,
  error,
  canEdit,
}: {
  expenses: GeneralExpense[];
  month: string;
  today: string;
  error: string | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [loadingMonth, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [fixed, setFixed] = useState(false);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<{
    expense: GeneralExpense | null;
  } | null>(null);

  const editorTrigger = useRef<HTMLButtonElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);

  function openEditor(trigger: HTMLButtonElement, expense: GeneralExpense | null) {
    editorTrigger.current = trigger;
    setDialog({ expense });
  }

  function restoreEditorFocus() {
    const trigger = editorTrigger.current;
    (trigger?.isConnected ? trigger : createButton.current)?.focus();
  }

  function clearFilters() {
    setSearch("");
    setCategory("");
    setStatus("all");
    setFixed(false);
    setPage(1);
  }

  function changeMonth(value: string) {
    if (!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value) || value === month) return;
    setPage(1);
    startTransition(() =>
      router.replace(`?mes=${encodeURIComponent(value)}`, { scroll: false }),
    );
  }

  const totals = expenses.reduce(
    (result, expense) => {
      const cents = Math.round(expense.amount * 100);
      result.total += cents;
      if (expense.payment_date) result.paid += cents;
      else result.unpaid += cents;
      if (expense.expense_type === "fixed") result.fixed += cents;
      return result;
    },
    { total: 0, paid: 0, unpaid: 0, fixed: 0 },
  );

  const term = normalize(search.trim());
  const filtered = expenses.filter((expense) => {
    const currentStatus = expenseStatus(expense, today);
    const matchesStatus =
      status === "all" ||
      status === currentStatus ||
      (status === "unpaid" && currentStatus !== "paid");

    return (
      matchesStatus &&
      (!fixed || expense.expense_type === "fixed") &&
      (!category || expense.category === category) &&
      (!term ||
        [expense.concept, expense.supplier, expense.invoice_number].some(
          (value) => value && normalize(value).includes(term),
        ))
    );
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  const stats = [
    {
      label: "Gastos del mes",
      value: totals.total,
      filter: "all",
      fixed: false,
      variant: "primary",
    },
    {
      label: "Pagados",
      value: totals.paid,
      filter: "paid",
      fixed: false,
      variant: "success",
    },
    {
      label: "Sin pagar",
      value: totals.unpaid,
      filter: "unpaid",
      fixed: false,
      variant: "warning",
    },
    {
      label: "Gastos fijos",
      value: totals.fixed,
      filter: "all",
      fixed: true,
      variant: "neutral",
    },
  ] as const;

  const edit = (expense: GeneralExpense) => canEdit && (
    <Button
      size="sm"
      variant="outline"
      aria-label={`Editar ${expense.concept}`}
      onClick={(event) => openEditor(event.currentTarget, expense)}
    >
      Editar
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Gastos generales"
        description="Gestiona los gastos de funcionamiento de tu empresa."
        actions={
          <>
            <Input
              className="w-auto"
              type="month"
              min="1000-01"
              max="9999-12"
              key={month}
              defaultValue={month}
              disabled={loadingMonth}
              aria-label="Mes de los gastos"
              onChange={(event) => {
                if (event.currentTarget.type === "month")
                  changeMonth(event.currentTarget.value);
              }}
              onBlur={(event) => {
                if (event.currentTarget.type === "text")
                  changeMonth(event.currentTarget.value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter")
                  changeMonth(event.currentTarget.value);
              }}
              placeholder="AAAA-MM"
            />
            {canEdit && (
              <Button ref={createButton} disabled={Boolean(error)}
                onClick={(event) => openEditor(event.currentTarget, null)}>
                <Plus size={18} aria-hidden="true" /> Nuevo gasto
              </Button>
            )}
          </>
        }
      />

      {error ? (
        <EmptyState
          icon={<Receipt size={22} />}
          title={error}
          action={
            <Button variant="outline" onClick={() => router.refresh()}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <section
          aria-label="Gastos del periodo"
          aria-busy={loadingMonth}
          className="space-y-5"
        >
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {stats.map((stat) => (
              <button
                key={stat.label}
                type="button"
                aria-pressed={status === stat.filter && fixed === stat.fixed}
                className="min-w-0 rounded-xl text-left [&>div]:h-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary aria-pressed:ring-2 aria-pressed:ring-primary/60"
                onClick={() => {
                  setStatus(stat.filter);
                  setFixed(stat.fixed);
                  setPage(1);
                }}
              >
                <StatCard
                  label={stat.label}
                  value={formatCurrency(stat.value / 100)}
                  variant={stat.variant}
                />
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
            <Input
              type="search"
              aria-label="Buscar gasto"
              placeholder="Buscar concepto, proveedor o factura"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
            <Select
              aria-label="Categoría"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todas las categorías</option>
              {Object.entries(expenseCategories).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Estado"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as StatusFilter);
                setPage(1);
              }}
            >
              <option value="all">Todos los estados</option>
              <option value="paid">Pagados</option>
              <option value="unpaid">Sin pagar</option>
              <option value="pending">Pendientes</option>
              <option value="overdue">Vencidos</option>
            </Select>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={<Receipt size={22} />}
              title={
                expenses.length
                  ? "No hay gastos con estos filtros"
                  : "Todavía no hay gastos en este mes"
              }
              action={
                expenses.length ? (
                  <Button
                    variant="outline"
                    onClick={clearFilters}
                  >
                    Limpiar filtros
                  </Button>
                ) : canEdit ? (
                  <Button onClick={(event) => openEditor(event.currentTarget, null)}>
                    Registrar gasto
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-xl border border-border bg-surface lg:block">
                <Table aria-label="Gastos generales">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Concepto</TableHead>
                      <TableHead>Categoría</TableHead>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="text-right">Importe</TableHead>
                      {canEdit && <TableHead><span className="sr-only">Acciones</span></TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map((expense) => (
                      <TableRow key={expense.id}>
                        <TableCell className="max-w-64 break-words">
                          <div className="font-medium">{expense.concept}</div>
                          {expense.supplier && (
                            <div className="text-xs text-muted">
                              {expense.supplier}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          {expenseCategories[expense.category]}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {dateFormatter.format(new Date(expense.expense_date))}
                        </TableCell>
                        <TableCell>
                          <StatusBadge expense={expense} today={today} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">
                          {formatCurrency(expense.amount)}
                        </TableCell>
                        {canEdit && <TableCell className="text-right">{edit(expense)}</TableCell>}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <ul className="grid gap-3 lg:hidden">
                {visible.map((expense) => (
                  <li
                    key={expense.id}
                    className="space-y-3 rounded-xl border border-border bg-surface p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 break-words">
                        <p className="font-medium text-text">
                          {expense.concept}
                        </p>
                        {expense.supplier && (
                          <p className="text-xs text-muted">
                            {expense.supplier}
                          </p>
                        )}
                      </div>
                      <p className="shrink-0 font-semibold tabular-nums text-text">
                        {formatCurrency(expense.amount)}
                      </p>
                    </div>
                    <p className="text-sm text-muted">
                      {expenseCategories[expense.category]} ·{" "}
                      {dateFormatter.format(new Date(expense.expense_date))}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge expense={expense} today={today} />
                      {edit(expense)}
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
                <p>
                  {filtered.length} {filtered.length === 1 ? "gasto" : "gastos"}{" "}
                  ·{" "}
                  {formatCurrency(
                    filtered.reduce(
                      (sum, expense) => sum + Math.round(expense.amount * 100),
                      0,
                    ) / 100,
                  )}
                </p>
                {pageCount > 1 && (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={currentPage === 1}
                      onClick={() => setPage(currentPage - 1)}
                    >
                      Anterior
                    </Button>
                    <span>
                      {currentPage} / {pageCount}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={currentPage === pageCount}
                      onClick={() => setPage(currentPage + 1)}
                    >
                      Siguiente
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {canEdit && dialog && (
        <GeneralExpenseDialog
          expense={dialog.expense}
          today={today}
          onClose={() => setDialog(null)}
          restoreFocus={restoreEditorFocus}
          onSuccess={(message, date) => {
            setDialog(null);
            if (!dialog.expense) clearFilters();
            toast.success(message);
            if (date && date.slice(0, 7) !== month)
              changeMonth(date.slice(0, 7));
          }}
        />
      )}
    </>
  );
}
