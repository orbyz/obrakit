# Lista de validación técnica en Supabase DEV

Esta guía no implica autorización para escribir. Primero confirma la referencia del proyecto DEV, las migraciones desplegadas y las credenciales de **dos usuarios de prueba autenticados**, cada uno miembro de un único tenant (A y B). No uses PROD ni la clave `service_role` para comprobar RLS. Guarda los UUID de un empleado, una obra, una asignación, una jornada y, si existe, un lead conocido por tenant. Usa registros desechables para las pruebas de escritura y no reutilices casos históricos.

## 1. Inspección SQL de solo lectura

En el editor SQL de DEV, sustituye los marcadores de UUID antes de ejecutar. Una sesión administrativa permite revisar catálogo y datos, pero **no demuestra que RLS aísle a los usuarios**.

```sql
begin read only;

select c.relname as table_name, c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as rls_forced
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('tenant_members', 'employees', 'projects', 'employee_assignments',
                    'employee_worklogs', 'leads', 'material_consumptions', 'gastos')
order by c.relname;

select tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('tenant_members', 'employees', 'projects', 'employee_assignments',
                    'employee_worklogs', 'leads', 'material_consumptions', 'gastos')
order by tablename, cmd, policyname;

select t.tgrelid::regclass as table_name, t.tgname, t.tgenabled,
       pg_get_triggerdef(t.oid) as definition
from pg_trigger t
where not t.tgisinternal
  and t.tgrelid in ('public.projects'::regclass, 'public.employee_assignments'::regclass,
                    'public.employee_worklogs'::regclass)
order by table_name, t.tgname;

select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid in ('public.employee_assignments'::regclass, 'public.employee_worklogs'::regclass)
order by table_name, conname;

rollback;
```

Comprueba que las políticas aplicables tengan las condiciones por tenant esperadas, que las referencias y restricciones de fechas estén presentes, y que estén habilitados `close_project_employee_assignments` en `projects` y `validate_employee_assignment_project` en `employee_assignments`. Si falta alguno, detén las pruebas de cierre y registra la diferencia de despliegue. Para inconsistencias anteriores al cierre automático, usa la [consulta de auditoría de solo lectura](09-auditoria-asignaciones-obras-cerradas.md); no corrijas filas durante esta validación.

## 2. Aislamiento con sesiones autenticadas reales

Inicia sesión con A y B en perfiles separados. En la aplicación, comprueba que cada uno abre su propia ficha y obra, y que el enlace directo a los UUID conocidos del otro usuario no muestra sus datos. Además, usa PostgREST con la clave publicable de DEV y el **access token del usuario**, no una sesión del editor SQL. Por ejemplo, repite el patrón siguiente para `employees`, `projects`, `employee_assignments`, `employee_worklogs` y `leads`:

```sh
curl --get --silent --show-error --fail-with-body \
  "$DEV_SUPABASE_URL/rest/v1/employee_worklogs" \
  -H "apikey: $DEV_SUPABASE_PUBLISHABLE_KEY" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  --data-urlencode 'select=id,tenant_id' \
  --data-urlencode "id=eq.$KNOWN_ROW_ID"
```

Para cada tabla, prueba primero el UUID propio (una fila, HTTP 200) y después el mismo UUID con el token del otro tenant (ninguna fila, o rechazo explícito de permisos). Repite en sentido inverso. Un token inválido o un UUID inexistente no constituye un control negativo válido. No copies tokens al informe. Si se autoriza probar escrituras, usa las acciones de la aplicación con ambos usuarios: A no debe poder editar, borrar ni asignar usando UUID de B; un usuario con suscripción no habilitada no debe poder realizar las mutaciones protegidas. Comprueba con la sesión dueña de la fila que esta no cambió.

## 3. Cierre, simultaneidad y conservación (requiere autorización)

Usa dos obras separadas de A en curso y al menos una jornada con snapshot en cada una. Prepara asignaciones activas, pausadas, planificadas, finalizadas y canceladas en cada obra, usando distintos empleados o periodos compatibles con las reglas vigentes. Usa un empleado con asignaciones simultáneas en otra obra abierta y no cierres esa tercera obra durante la prueba. Antes y después de cada operación, ejecuta las consultas siguientes en **transacciones de solo lectura separadas**, sustituyendo los UUID:

```sql
begin read only;

select id, status, actual_end_date
from public.projects
where tenant_id = '<tenant_uuid>'::uuid and id = '<project_uuid>'::uuid;

select id, employee_id, project_id, status, start_date, end_date, updated_at
from public.employee_assignments
where tenant_id = '<tenant_uuid>'::uuid
  and project_id in ('<project_uuid>'::uuid, '<other_project_uuid>'::uuid)
order by project_id, start_date, id;

select count(*) as work_logs, coalesce(sum(worked_minutes), 0) as minutes,
       md5(coalesce(string_agg(to_jsonb(w)::text, E'\n' order by w.id), '')) as data_fingerprint
from public.employee_worklogs w
where w.tenant_id = '<tenant_uuid>'::uuid and w.project_id = '<project_uuid>'::uuid;

rollback;
```

| Operación autorizada | Resultado esperado |
| --- | --- |
| Completar la primera obra | Activas y pausadas → finalizadas; planificadas → canceladas. Históricas intactas. Ninguna fecha de fin anterior al inicio. Huella, número de jornadas y minutos sin cambios. |
| Cancelar la segunda obra | Activas, pausadas y planificadas → canceladas. Las ya finalizadas o canceladas quedan intactas. Misma comprobación de fechas y huella. |
| Revisar al empleado con otra obra abierta | La asignación de la otra obra no cambia. Conserva «Asignado» mientras siga activo laboralmente y tenga otra asignación activa o pausada; puede figurar en el selector de asignación. |
| Intentar alta o activación contra una obra cerrada | Ninguna asignación nueva o abierta queda persistida. Comprueba la respuesta de error y consulta el estado de la fila; el estado no debe cambiar. Si hace falta un caso abierto legado para probar activación, usa una fixture autorizada en una base desechable, no modifiques el histórico real. |

**Concurrencia:** en dos sesiones autorizadas y con datos desechables, prueba ambos órdenes para alta **y** activación. En el primero, deja abierta la transacción que obtiene el bloqueo al cerrar la obra mientras la segunda sesión intenta alta/activación; se espera rechazo de la escritura concurrente o, tras reintentar después del commit, rechazo porque la obra ya está cerrada. En el segundo, inicia la escritura de asignación primero y confirma esa transacción mientras el cierre está esperando. El cierre debe incluir esa asignación. Comprueba que tras ambos commits no queden asignaciones abiertas en la obra cerrada, que las de otras obras sigan intactas y que no cambie la huella de jornadas. Si participan consultas SQL autorizadas para coordinar los bloqueos, usa `READ COMMITTED` y libera las transacciones al terminar; no las sustituyas por dos clics sin comprobar el solapamiento real. Esta prueba del trigger complementa, no sustituye, las peticiones autenticadas de RLS.

## 4. Conciliación de costes y revalidación (requiere autorización para modificar jornadas)

En una obra de prueba completada, compara el mismo conjunto de jornadas y el mismo periodo en ambos módulos; para contrastar literalmente el acumulado del empleado con la mano de obra de una obra, usa un caso en que toda la mano de obra corresponda al mismo empleado y a esa única obra. Registra el desglose de Rentabilidad antes de cambiar jornadas. Para auditar un subconjunto usa esta consulta y ajusta el rango, o quita el filtro de fechas para el acumulado:

```sql
begin read only;

with costs as (
  select id, worked_minutes,
         case
           when worked_minutes <= 0 or pricing_value_snapshot < 0 then null
           when pricing_model_snapshot = 'hourly' then worked_minutes::numeric / 60 * pricing_value_snapshot
           when pricing_model_snapshot = 'daily' then pricing_value_snapshot
         end as known_cost
  from public.employee_worklogs
  where tenant_id = '<tenant_uuid>'::uuid and employee_id = '<employee_uuid>'::uuid
    and project_id = '<project_uuid>'::uuid and work_date between '<start_date>'::date and '<end_date>'::date
)
select count(*) as work_logs, coalesce(sum(worked_minutes), 0) as minutes,
       count(*) filter (where known_cost is null) as unknown_count,
       round(sum(known_cost), 2) as known_cost
from costs;

rollback;
```

- Usa costes por hora y jornada, incluido un cero configurado. Si hay mensual, fijo o snapshot ausente, el subtotal conocido no debe presentarse como definitivo. No compares el coste laboral con el coste total de la obra, que incluye materiales y gastos.
- Da de alta una jornada **antes del cierre**, con una asignación activa, y verifica ficha, obra y Dashboard. Completa la obra y comprueba su inclusión en Rentabilidad, que solo agrupa obras completadas. Edita el horario y después elimina una jornada de prueba en una obra completada si la sesión tiene permiso. Así se comprueba la revalidación de Dashboard y Rentabilidad sin permitir nuevas jornadas en asignaciones cerradas. Después de cada acción, verifica que cambian los importes y horas donde corresponda, que editar no altera el snapshot y que los filtros de la ficha no cambian los indicadores del periodo actual.
- Anota el usuario/rol, UUID, fecha y resultado de cada prueba, y si la comprobaste por UI, PostgREST o SQL. No incluyas tokens ni datos personales en el informe. No borres fixtures ni insertes datos en masa como parte de esta guía sin autorización adicional.
