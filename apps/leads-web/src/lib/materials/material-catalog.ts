import { getBusinessCalendarDate } from "@/lib/formatters/calendar-week";
import { collectById, idPageSize } from "@/lib/supabase/read-by-id";
import { createClient } from "@/lib/supabase/server";
import type { Material, MaterialConsumption } from "@/types";

import { calculateMaterialMetrics } from "./material-metrics";

export type CatalogMaterial = Pick<Material,
  "id" | "nombre" | "categoria" | "unidad_base" | "precio_habitual" | "marca" | "referencia" | "activo">;

const madridOffset = new Intl.DateTimeFormat("en", {
  timeZone: "Europe/Madrid",
  timeZoneName: "longOffset",
});

function madridMidnight(date: string) {
  const utcMidnight = new Date(`${date}T00:00:00Z`);
  const offset = madridOffset.formatToParts(utcMidnight).find(({ type }) => type === "timeZoneName")?.value;
  if (!offset) throw new Error("Could not resolve Madrid time zone offset");
  return new Date(`${date}T00:00:00${offset.replace("GMT", "") || "Z"}`).toISOString();
}

export function getCurrentMaterialMonth(now = new Date()) {
  const firstDay = `${getBusinessCalendarDate(now).slice(0, 7)}-01`;
  const nextMonth = new Date(`${firstDay}T00:00:00Z`);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  return {
    start: madridMidnight(firstDay),
    end: madridMidnight(nextMonth.toISOString().slice(0, 10)),
  };
}

export async function getMaterialCatalog(tenantId: string) {
  const supabase = await createClient();
  const materials = await collectById<CatalogMaterial>((afterId) => {
    let query = supabase.from("materials")
      .select("id, nombre, categoria, unidad_base, precio_habitual, marca, referencia, activo")
      .eq("tenant_id", tenantId).order("id").limit(idPageSize);
    if (afterId) query = query.gt("id", afterId);
    return query.overrideTypes<CatalogMaterial[], { merge: false }>();
  });
  return materials.sort((a, b) => a.nombre.localeCompare(b.nombre, "es-ES") || a.id.localeCompare(b.id));
}

export async function getCurrentMonthMaterialMetrics(tenantId: string) {
  const supabase = await createClient();
  const { start, end } = getCurrentMaterialMonth();
  type MonthlyRow = Pick<MaterialConsumption, "id" | "material_id" | "importe_total">;
  const rows = await collectById<MonthlyRow>((afterId) => {
    let query = supabase.from("material_consumptions")
      .select("id, material_id, importe_total")
      .eq("tenant_id", tenantId).gte("fecha", start).lt("fecha", end)
      .order("id").limit(idPageSize);
    if (afterId) query = query.gt("id", afterId);
    return query.overrideTypes<MonthlyRow[], { merge: false }>();
  });
  return calculateMaterialMetrics(rows);
}
