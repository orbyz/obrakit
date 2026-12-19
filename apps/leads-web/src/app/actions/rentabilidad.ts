import "server-only";

import { collectById, idPageSize } from "@/lib/supabase/read-by-id";
import { createClient } from "@/lib/supabase/server";
import type { ProjectProfitability } from "@/types/profitability";

import { getProjectDashboard } from "./project-dashboard";
import { getProjects } from "./projects";

export interface RentabilidadPorObra {
  id: string;
  nombre: string;
  presupuesto: number | null;
  coste: number;
  margen: number | null;
  porcentaje: number | null;
  costeProvisional: boolean;
}

export interface RentabilidadPorTipo {
  tipo: string | null;
  obras: number;
  conPresupuesto: number;
  presupuesto: number;
  coste: number;
  margen: number;
  costeProvisional: boolean;
}

interface ObraConCostes extends RentabilidadPorObra {
  tipo: string | null;
  costes: ProjectProfitability;
}

async function getLeadTypes(tenantId: string, leadIds: string[]) {
  const types = new Map<string, string>();
  if (leadIds.length === 0) return types;

  const supabase = await createClient();
  for (let offset = 0; offset < leadIds.length; offset += 100) {
    const ids = leadIds.slice(offset, offset + 100);
    const leads = await collectById<{ id: string; tipo_obra: string | null }>((afterId) => {
      let query = supabase.from("leads")
        .select("id, tipo_obra")
        .eq("tenant_id", tenantId)
        .in("id", ids)
        .order("id", { ascending: true })
        .limit(idPageSize);
      if (afterId !== undefined) query = query.gt("id", afterId);
      return query;
    });
    for (const lead of leads) {
      if (lead.tipo_obra) types.set(lead.id, lead.tipo_obra);
    }
  }
  return types;
}

function sumCurrency(works: ObraConCostes[], getAmount: (work: ObraConCostes) => number) {
  return works.reduce((total, work) => total + Math.round(getAmount(work) * 100), 0) / 100;
}

function summarize(works: ObraConCostes[]) {
  const comparable = works.filter((work) => work.presupuesto !== null);
  const presupuesto = sumCurrency(comparable, (work) => work.presupuesto ?? 0);
  const coste = sumCurrency(comparable, (work) => work.coste);
  const margen = sumCurrency(comparable, (work) => work.margen ?? 0);

  return {
    obras: works.length,
    conPresupuesto: comparable.length,
    presupuesto,
    coste,
    margen,
    porcentaje: presupuesto > 0 ? margen / presupuesto * 100 : null,
    costeProvisional: comparable.some((work) => work.costeProvisional),
    obrasConCosteProvisional: works.filter((work) => work.costeProvisional).length,
    materiales: sumCurrency(comparable, (work) => work.costes.materialCost),
    manoDeObra: comparable.length && comparable.some((work) => work.costes.laborCost !== null)
      ? sumCurrency(comparable, (work) => work.costes.laborCost ?? 0)
      : null,
    gastosDeObra: sumCurrency(comparable, (work) => work.costes.expenseCost),
  };
}

export async function getRentabilidad(tenantId: string, month: string | null) {
  const projects = (await getProjects()).filter((project) =>
    project.tenant_id === tenantId && project.status === "completed" &&
    (!month || project.actual_end_date?.slice(0, 7) === month),
  );
  const leadIds = [...new Set(projects.flatMap((project) => project.lead_id ? [project.lead_id] : []))];
  const leadTypes = await getLeadTypes(tenantId, leadIds);
  const works: ObraConCostes[] = [];

  for (let start = 0; start < projects.length; start += 8) {
    const dashboards = await Promise.all(projects.slice(start, start + 8)
      .map((project) => getProjectDashboard(project.id)));

    for (const dashboard of dashboards) {
      if (!dashboard || dashboard.project.tenant_id !== tenantId) continue;
      const { project, profitability } = dashboard;
      const budget = project.approved_budget;
      const hasBudget = typeof budget === "number" && Number.isFinite(budget) && budget >= 0;
      works.push({
        id: project.id,
        nombre: project.name,
        tipo: project.lead_id ? leadTypes.get(project.lead_id) ?? null : null,
        presupuesto: hasBudget ? profitability.revenue : null,
        coste: profitability.totalCost,
        margen: hasBudget ? profitability.grossProfit : null,
        porcentaje: hasBudget && profitability.revenue > 0 ? profitability.margin : null,
        costeProvisional: profitability.hasUncalculatedLaborCost,
        costes: profitability,
      });
    }
  }

  const groups = new Map<string | null, ObraConCostes[]>();
  for (const work of works) {
    const group = groups.get(work.tipo);
    if (group) group.push(work);
    else groups.set(work.tipo, [work]);
  }
  const byType: RentabilidadPorTipo[] = Array.from(groups, ([tipo, group]) => ({ tipo, ...summarize(group) }));
  byType.sort((a, b) => Number(b.conPresupuesto > 0) - Number(a.conPresupuesto > 0) || b.margen - a.margen);
  const byWork: RentabilidadPorObra[] = works.map(({
    id, nombre, presupuesto, coste, margen, porcentaje, costeProvisional,
  }) => ({ id, nombre, presupuesto, coste, margen, porcentaje, costeProvisional }));
  byWork.sort((a, b) => (b.margen ?? -Infinity) - (a.margen ?? -Infinity) || a.nombre.localeCompare(b.nombre, "es"));
  return { summary: summarize(works), byWork, byType };
}
