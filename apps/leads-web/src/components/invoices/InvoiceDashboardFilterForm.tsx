"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";

import { Input, Select } from "@/components/ui/forms";
import {
  invoiceDashboardFilters,
  invoiceDashboardHref,
  type InvoiceDashboardFilters,
} from "@/lib/invoice-dashboard-filters";

export function InvoiceDashboardFilterForm({
  filters,
}: {
  filters: InvoiceDashboardFilters;
}) {
  const router = useRouter();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = invoiceDashboardFilters.parse(
      Object.fromEntries(new FormData(event.currentTarget)),
    );
    router.push(invoiceDashboardHref(next));
  }

  return (
    <form
      action="/facturacion"
      role="search"
      aria-label="Buscar y filtrar borradores"
      onSubmit={submit}
      className="grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] xl:max-w-4xl"
    >
      <input type="hidden" name="revision" value={filters.revision} />
      <div className="relative col-span-2 min-w-0 lg:col-span-1">
        <Input
          aria-label="Buscar por cliente, obra o concepto"
          type="search"
          name="q"
          maxLength={160}
          placeholder="Buscar por cliente, obra o concepto"
          defaultValue={filters.q}
          className="pr-11"
        />
        <button
          type="submit"
          aria-label="Buscar borradores"
          className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-lg text-muted hover:bg-surface-muted hover:text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Search size={17} aria-hidden />
        </button>
      </div>
      <Select
        aria-label="Origen del borrador"
        name="origen"
        defaultValue={filters.origen}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        <option value="todos">Origen: todos</option>
        <option value="manual">Manual</option>
        <option value="presupuesto">Presupuesto</option>
        <option value="obra">Obra</option>
      </Select>
      <Select
        aria-label="Orden de actualización"
        name="orden"
        defaultValue={filters.orden}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        <option value="recientes">Actualizados ↓</option>
        <option value="antiguos">Actualizados ↑</option>
      </Select>
    </form>
  );
}
