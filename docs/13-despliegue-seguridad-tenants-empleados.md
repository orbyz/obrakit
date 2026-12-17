# Despliegue propuesto: seguridad de tenants y empleados

Nada se ha aplicado. No ejecutar el conjunto completo de migraciones pendientes de una sola vez: el corte final se autoriza después del despliegue de la aplicación compatible.

## Inventario local antes de restringir permisos

| Tabla | Escrituras encontradas | Lecturas que se conservan |
| --- | --- | --- |
| `tenants` | `registerAction` (`apps/leads-web/src/app/actions/auth.ts`) crea la empresa con `service_role`; `updateTenantAction` (`apps/leads-web/src/app/actions/tenant.ts`) edita un conjunto explícito de campos de empresa con `service_role`, a partir del tenant de la sesión. | Contexto de empresa y consumidores autenticados con RLS. |
| `tenant_members` | `registerAction` inserta la membresía, enviando `role: 'owner'` explícitamente, con `service_role`. No se encontró una acción de gestión de usuarios o roles. | Contexto autenticado y políticas existentes que leen membresía. |
| `employees` | Alta desde Empleados y Obras (mismo `EmployeeForm` y acción), edición, desactivación, reactivación y estado genérico. La versión anterior usa DML con `service_role`; esta versión llama a `write_employee` con `service_role`. | Directorio, ficha, editor, selectores y referencias de asignaciones/jornadas. Se conserva `SELECT` autenticado y administrativo. |
| `plans` | Seeds versionadas `20260821000000`, `20260903000000`, `20260904000000`. No se encontró una mutación ordinaria de la aplicación. | Catálogo de planes activos; registro y validaciones de suscripción. |
| `subscriptions` | Alta de tenant de compatibilidad en `20260821000000`; `registerAction` provisiona la prueba con `service_role`. | Suscripción del tenant autenticado, banner y control de acceso. |

Se revisaron las referencias a las cinco tablas, a las RPC y a integraciones, scripts/importadores y Facturación en el código local visible. No se encontró un webhook de Facturación ni un job/importador de empleados que escriba estas tablas. Las RPC de Presupuestos (`save_quote_draft`, `advance_quote_status`) no escriben ninguna de las cinco. **Verificar fuera del repo** funciones desplegadas, Edge Functions, jobs SQL, scripts externos, integraciones y roles propietarios; el inventario local no acredita su ausencia en DEV/PROD.

Empresa conserva la política de aplicación actual: un miembro resuelto por el contexto puede enviar los campos que `updateTenantAction` ya permite. No se introduce una regla `owner` para datos fiscales ni gestión de miembros; ambas decisiones requieren aprobación. No se revoca a `service_role` el provisionamiento de tenants, membresías ni suscripciones. No se cambia el valor por defecto de `tenant_members.role`; los clientes ordinarios ya no pueden escribirlo.

## Etapas y recuperación

1. **Preflight en réplica desechable:** inventariar ACL por tabla y columna, privilegios efectivos/heredados, PUBLIC, RLS, triggers, vistas (incluidas las modificables), owners, roles con BYPASSRLS, y funciones SECURITY DEFINER invocables. Buscar vistas, funciones o jobs externos capaces de mutar las cinco tablas. Revisar las consultas de [validación DEV](11-validacion-dev-empleados.md) y [Empleados Premium](12-validacion-dev-empleados-premium.md). Si hay dependencias anónimas en `get_my_tenants()` o grants de escritura heredados, la migración debe fallar y revertir; resolverlos en un cambio revisado, no ampliando acceso. Confirmar que los owners de las funciones de seguridad tienen permisos sobre las tablas y que el esquema `obrakit_security` no figura entre los esquemas expuestos.
2. **Aplicar solo A (`20261215000005`) y B (`20261215000006`) tras autorización futura.** A corta el DML cliente en tablas de tenant/suscripción y conserva las escrituras de `service_role` usadas por registro y Empresa. B corta el DML cliente en empleados y prepara la RPC. La aplicación publicada mantiene temporalmente su DML administrativo, pero el trigger de B ya valida suscripción y cupo para esas escrituras. Verificar los flujos con la versión publicada **antes** de avanzar.
3. **Desplegar la aplicación que usa `write_employee`**, comprobar las acciones y logs sin datos de contacto y asegurar que no quedan instancias antiguas o consumidores ordinarios con DML directo. No hay fallback silencioso a `.insert`/`.update` si la RPC no está instalada.
4. **Mantener C diferida hasta autorizar el corte definitivo.** [`20261215000007_employee_security_finalize.sql`](../supabase/deferred_migrations/20261215000007_employee_security_finalize.sql) queda fuera de `supabase/migrations/`. Tras verificar que todas las instancias usan la RPC y obtener la autorización, mover el archivo intacto a `supabase/migrations/` para incorporarlo al siguiente despliegue. C revoca el DML directo de `service_role` sobre `employees`, conserva `SELECT` y mantiene el `EXECUTE` de la RPC.
5. **Recuperación:** si falla A o B, su transacción debe revertirse; investigar antes de reintentar. Antes de C se puede volver a la aplicación anterior sin quitar el trigger ni reabrir permisos al cliente. Después de C, preferir corregir o volver a una versión que ya use la RPC. Si es imprescindible volver a una versión de DML, requiere una migración de recuperación explícitamente aprobada que restituya solo `INSERT`/`UPDATE` administrativos necesarios y mantenga el trigger; no restituir DML a `anon`, `authenticated` o `PUBLIC`, ni borrar datos para “revertir”.

## Garantías y límites

- La RPC recibe identidad validada por el servidor con `auth.getUser()`, no desde FormData; bloquea y vuelve a comprobar la membresía. Solo `service_role` tiene EXECUTE entre roles de API. Campos y operaciones están en listas permitidas. Los valores omitidos de contacto se conservan, `null` limpia, y un importe `0` no se convierte en `null`.
- El trigger de empleados comprueba la suscripción en toda alta/edición de fila y el cupo para transiciones que agregan un activo. En `READ COMMITTED` toma un advisory lock transaccional por tenant y luego consulta suscripción/plan y recuento en sentencias posteriores. Colisiones del hash solo serializan tenants adicionales. Una operación concurrente que esperó ve los cambios confirmados al recalcular. Otros niveles de aislamiento se rechazan para estas escrituras, evitando usar un snapshot antiguo. En un `INSERT`/`UPDATE` de varias filas el trigger `AFTER` ve el resultado del statement y el rechazo revierte el lote. El trigger de suscripción toma el mismo bloqueo; el `SHARE` sobre `plans` ordena lecturas respecto del DML del catálogo. Las operaciones de varios tenants o varios tipos pueden provocar deadlocks: PostgreSQL aborta una transacción, no confirma un exceso; reintentar la transacción completa. Medir esperas en DEV.
- El límite vigente no se duplica en TypeScript. `free`/`evaluation` ilimitados, `starter` 3, `pro` 15, desconocido/inactivo/ausente sin plaza adicional. Solo cuenta `activo`; una edición de alguien ya activo no consume plaza. `active` no depende de `current_period_end`; `trialing` debe estar vigente al validar tras el bloqueo. No se modifican jornadas ni snapshots.
- **Política de descenso de plan aprobada:** no se desactiva personal ni se bloquea un cambio de plan por superar el nuevo límite. Si el tenant queda en el cupo o por encima de él, no se admiten nuevas altas ni reactivaciones que aumenten el número de empleados activos hasta que vuelva a haber plaza. No se añade ni modifica ningún flujo de facturación.
- El guard protege el DML ordinario y las escrituras privilegiadas normales mientras esté habilitado. Un owner/superusuario que deshabilite triggers, use replicación privilegiada o cambie permisos queda fuera del modelo. No usar `TRUNCATE`, replicación ni DDL como vías ordinarias de gestión. Revisar otros RPC/vistas que deleguen privilegios de propietario. Preservar SQL histórico y el trigger de cierre de asignaciones.

## Matriz manual de aceptación (no ejecutada)

Usar solo fixtures sintéticas autorizadas, con dos tenants y JWT propios. Para pruebas de concurrencia usar una réplica DEV aislada, no solicitudes masivas.

| Prueba | Resultado esperado |
| --- | --- |
| Registrar cuenta nueva, login, dashboard | Perfil por el trigger de Auth, empresa, membresía `owner`, suscripción de prueba; las políticas de lectura permiten resolver el contexto. Una cuenta existente sigue entrando. |
| Editar Empresa y abrir Presupuestos | Conserva las operaciones actuales. Verificar creación, guardado y aprobación de presupuesto de prueba, y su acceso desde obra/empresa cuando aplique. La identidad fiscal sigue disponible para consumidores autorizados existentes. |
| Alta desde Empleados y desde Obras, edición, desactivación, reactivación y estado | Guardado correcto dentro del cupo y tenant, fila ausente/ajena sin éxito, toasts y revalidación; el alta desde Obras sigue sin enviar contacto. Confirmar cero, ausencia y vaciado de tarifa y contacto. |
| Plan y prueba | `active` y prueba vigente acceden; una prueba caducada o una suscripción no válida no escribe. Comparar planes 3/15 e ilimitados; plan no reconocido niega altas/activaciones. Editar o desactivar en un tenant sobre cupo con suscripción válida no suma activos. |
| DML PostgREST y referencias cruzadas | Con JWT propio y JWT ajeno, denegar alta, UPDATE, DELETE y upsert directos de empleados y escritura directa de `tenants`, `tenant_members`, `plans`, `subscriptions` (incluidos plan, identidad y role). La lectura cruzada devuelve ninguna fila o un rechazo. `anon`/`authenticated` no invocan la RPC. Tras C, `service_role` no dispone de DML directo de empleados; probar su RPC por separado. |
| Una plaza libre | Con 2 activos en Starter, dejar abierta una transacción que realiza un alta autorizada. En otra sesión iniciar alta/reactivación del mismo tenant y confirmar la primera mientras la segunda espera; la segunda debe rechazar tras releer. Repetir con rollback de la primera (la segunda puede ocupar la plaza), tenant distinto, dos reactivaciones, lote de dos altas en fase B y actualización concurrente de la suscripción. Comprobar el total final en una tercera transacción. |
| Históricos | Comparar IDs/recuento, minutos, snapshots y totales antes/después de editar o cambiar estado laboral. No se deben tocar jornadas ni asignaciones antiguas. |

### Reproducción del cupo en dos sesiones `psql`

**Solo tras autorización, en una réplica desechable:** usar un tenant Starter activo con exactamente dos activos, dos empleados inactivos distintos sin jornadas y un actor miembro. Configurar `actor`, `tenant` e `inactive_employee` en cada sesión con los UUID de las fixtures (usar un `inactive_employee` distinto por sesión). Como rol de operación de la RPC, ejecutar en A y después en B:

```sql
begin isolation level read committed;
set local role service_role;
select public.write_employee(:'actor'::uuid, :'tenant'::uuid, 'status',
  :'inactive_employee'::uuid, '{"estado":"activo"}'::jsonb);
```

No confirmar A hasta observar que B espera. Hacer `commit;` en A; B debe recibir `P7103` y ejecutar `rollback;`. En otra sesión confirmar que solo hay tres activos. Restaurar las fixtures por el procedimiento autorizado y repetir con `rollback;` en A; B debe poder confirmar y dejar tres activos. Esto prueba concurrencia, **no** RLS; para la prueba de RLS usar JWT de usuarios. Ninguna migración se ha aplicado ni se ha ejecutado DML de prueba.
