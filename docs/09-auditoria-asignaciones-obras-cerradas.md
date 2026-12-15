# Auditoría de asignaciones abiertas en obras cerradas

Antes de aplicar la migración de cierre automático, ejecuta esta consulta de solo lectura con un rol autorizado para el alcance de la auditoría. Con RLS, los resultados solo incluyen las filas visibles para ese rol. La consulta no corrige datos.

```sql
select
  a.tenant_id,
  p.id as project_id,
  p.name as project_name,
  p.status as project_status,
  p.actual_end_date as project_end_date,
  a.id as assignment_id,
  a.employee_id,
  a.status as assignment_status,
  a.start_date,
  a.end_date
from public.employee_assignments as a
join public.projects as p on p.id = a.project_id and p.tenant_id = a.tenant_id
where p.status in ('completed', 'cancelled')
  and a.status in ('planned', 'active', 'paused')
order by a.tenant_id, p.id, a.start_date, a.id;
```

Registra el número de filas y revisa las fechas y las jornadas asociadas antes de proponer una corrección independiente. La migración no realiza un backfill ni modifica jornadas, snapshots o costes. Solo actúa ante cambios de estado posteriores a su aplicación.

Para asignaciones abiertas, el cierre usa la fecha real de fin de la obra al completarla, o la fecha UTC de la operación si no hay fecha real o si se cancela. No extiende un fin anterior ya registrado ni fija un fin anterior al inicio. Si se cancela una asignación futura, el fin queda en su fecha de inicio para respetar la restricción de fechas sin alterar la planificación original; el estado `cancelled` indica que no se ejecutó.

Despliega la migración antes que el código de aplicación: el cierre depende del trigger para que la obra y sus asignaciones se actualicen en la misma transacción.

## Verificación en una base local desechable

- Completar una obra con una asignación de cada estado: comprobar `finished`, `finished` y `cancelled` para las tres abiertas, y que las dos históricas conservan estado, fechas y `updated_at`.
- Cancelar otra obra con los mismos casos: las tres abiertas deben quedar `cancelled`. Incluir un inicio futuro, un fin anterior y un fin posterior a la fecha de cierre.
- Intentar crear una asignación en ambas obras y activar una asignación abierta anterior a la migración: ambas operaciones deben fallar. Un empleado activo con asignación en otra obra debe seguir apareciendo en el selector.
- Intentar asignar un empleado o una obra de otro tenant. Verificar que se rechaza la referencia y que el cierre no modifica filas de otro tenant.
- En dos sesiones, enfrentar el cierre con un alta o activación. Si el alta se confirma primero, el cierre debe incluirla; si el cierre tiene el bloqueo primero, la escritura concurrente debe fallar y no dejar una asignación abierta.
- Comprobar la disponibilidad tras cerrar la última asignación actual, tras cerrar una de varias asignaciones simultáneas y para empleados de vacaciones, de baja o inactivos. Verificar que una asignación planificada por sí sola no ocupa al empleado.
