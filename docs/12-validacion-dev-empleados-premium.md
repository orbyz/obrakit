# Lista de publicación — Empleados Premium

Este procedimiento complementa la [guía de validación DEV de jornadas/asignaciones](11-validacion-dev-empleados.md). No es autorización de escritura. Usar Supabase DEV o una réplica desechable equivalente, nunca PROD. No incluir tokens, datos de contacto reales ni mensajes crudos de PostgreSQL en las evidencias. No usar `service_role` para demostrar aislamiento.

## Comandos locales pendientes

Desde la raíz del repositorio:

```sh
cd apps/leads-web
./node_modules/.bin/tsc --noEmit --incremental false
./node_modules/.bin/eslint 'src/app/(dashboard)/empleados' src/app/actions/employees.ts src/app/actions/employee-assignments.ts src/app/actions/employee-worklogs.ts src/app/actions/labour-costs.ts src/components/employees src/components/ui/dialog/Sheet.tsx src/lib/employee-directory.ts src/lib/employee-form-schema.ts src/lib/employee-pricing.ts src/lib/supabase/read-by-id.ts
NEXT_TELEMETRY_DISABLED=1 npm run build
cd ../..
git --no-pager diff --check
```

El build puede necesitar acceso a Google Fonts (Geist). Usar el entorno local/DEV, no credenciales de PROD.

## Lectura y permisos efectivos en DEV

1. Identificar proyecto DEV, políticas y triggers desplegados. Ejecutar SQL de solo lectura y seguir la guía enlazada para inspeccionar RLS, claves foráneas, restricciones de unicidad y triggers. Añadir a la inspección de catálogo los permisos efectivos del rol autenticado:

   ```sql
   begin read only;
   select relation,
          has_table_privilege('authenticated', relation, 'SELECT') as can_select,
          has_table_privilege('authenticated', relation, 'INSERT') as can_insert,
          has_table_privilege('authenticated', relation, 'UPDATE') as can_update
   from (values ('public.employees'), ('public.employee_assignments'),
                ('public.employee_worklogs'), ('public.projects')) as relations(relation);
   rollback;
   ```

   Los grants no sustituyen la comprobación de las políticas ni de las operaciones con sesión de usuario. El esquema versionado muestra políticas de pertenencia al tenant para escritura, no reglas de suscripción ni de cupo en esas políticas. Si los grants y políticas desplegados permiten escribir por PostgREST, no asumir que pasar por la Server Action es obligatorio: verificarlo antes de publicar y aprobar el mecanismo de enforcement si hace falta corregirlo.
2. Iniciar sesión con dos usuarios A/B de tenants distintos en ventanas separadas. Cada uno debe ver sus propias filas conocidas; invertir los UUID de empleado, obra, asignación y jornada entre sesiones en lectura autenticada y enlaces directos. Desde A, el directorio, KPI y editor solo deben incluir A; probar también que el editor rechace un UUID ajeno. Revisar la respuesta del directorio: no debe contener teléfono, correo, dirección, notas ni snapshots. La ficha y el editor propios sí muestran el contacto guardado.
3. **Solo con autorización y fixtures desechables**, contrastar en el servidor las mutaciones con referencias cruzadas: A no puede editar, desactivar ni reactivar empleados de B, crear una asignación con obra/empleado de B ni registrar/editar jornadas de B. No cambiar las políticas para facilitar la prueba. Comprobar el estado desde el tenant propietario después de los intentos.

## Lotes, filtros y disponibilidad

- Con un tenant de prueba y más filas que el límite reducido, usar una réplica desechable con `db-max-rows` de PostgREST inferior a 200 (por ejemplo 2); si no es configurable en DEV, repetir con un transporte de prueba que recorte las respuestas y etiquetar ese resultado como **simulado**, no como PostgREST real. No reducir globalmente el máximo de un DEV compartido sin coordinación. Comparar empleados, asignaciones actuales y minutos de la semana de Madrid con valores de referencia de las fixtures. Probar más de un lote corto, último lote vacío, un fallo en lote intermedio y `id` no creciente en el simulador; los errores no deben mostrarse como KPIs parciales ni vacíos.
- Combinar búsqueda, estado y disponibilidad; cambiar a listado y volver a tarjetas. Los KPI totales no deben cambiar. Un empleado con dos obras y dos asignaciones en una de ellas debe mostrar dos obras distintas. Una planificada no cuenta, una pausada cuenta para disponibilidad pero no permite registrar jornada, y una persona de baja o vacaciones no cuenta como disponible. Mantener el comportamiento de simultaneidad y cierre descrito en la guía de jornadas.

## Plan y concurrencia — solo con autorización

- Con una prueba caducada o una suscripción inactiva, comprobar que el dashboard y las acciones protegidas deniegan el acceso. Con una suscripción válida y el cupo alcanzado, la aplicación debe rechazar alta y reactivación. Contrastar separadamente, en una réplica desechable, si el mismo usuario puede escribir directamente por PostgREST en el mismo tenant y eludir esas comprobaciones. Un rechazo por RLS cruzada no prueba que exista control de suscripción dentro del tenant.
- Con exactamente una plaza libre, coordinar dos altas, dos reactivaciones o una de cada desde sesiones del mismo tenant. Verificar el recuento final. La lectura del cupo y la escritura son operaciones separadas: si ambas ven la plaza libre antes de escribir, ambas pueden tener éxito. No declarar el límite atómico incluso si una ejecución no reproduce la carrera. Ninguna prueba concurrente debe apuntar a datos reales.

## Editor, foco e integridad económica

- Desde tarjetas, listado y ficha, abrir, editar en las tres secciones y comprobar borradores, validación de email, teléfonos `+34` y `0034`, error de servidor y reenvío. Cerrar mediante Escape, clic fuera y Cancelar con y sin cambios. Al elegir «Seguir editando» el foco debe volver al campo tras retirar `inert`. En móvil comprobar scroll del panel, teclado virtual y menú cerca de los bordes. Cambiar de empleado y verificar que no arrastra el borrador.
- Desactivar o reactivar una fila filtrada por estado; cuando desaparezca, el foco no debe quedar perdido en el documento. Repetir con un empleado que sigue visible: el foco debe volver al disparador al cerrar. Verificar también los toasts y que la vista y filtros no se pierdan.
- Borrar un dato de contacto y comprobar `NULL`; repetir desde un flujo que omite el campo y comprobar que el valor anterior permanece. Probar enlaces y copia con datos de prueba; no crear enlaces para valores vacíos o inválidos. En el alta desde Obras verificar que los campos de contacto no se envían.
- Registrar una jornada de prueba con snapshot conocido antes de editar al empleado. Guardar la huella de sus jornadas y los totales usando las consultas **de solo lectura** de la guía anterior. Editar nombre, contacto y tarifa; comparar la misma selección de jornadas, minutos y snapshots, costes laborales, Rentabilidad, gastos y consumos. Repetir para una tarifa vigente de `0` y para una tarifa horaria legada explícitamente vaciada: debe quedar «Sin tarifa configurada», sin recuperar `coste_hora`. No borrar registros históricos para limpiar la prueba.

## Decisiones que requieren aprobación

- RLS/ACL de escritura directa y control transaccional del cupo deben diseñarse juntos si DEV confirma el acceso directo. No se han aplicado migraciones ni cambios de permisos.
- No se ha unificado la elegibilidad entre el selector de Obras (empleados activos) y las acciones de asignación desde Empleados (pertenencia y obra abierta). Tampoco se ha cambiado la semántica de la acción histórica de alta individual de jornada que no valida el rango de fechas de la asignación como hace el flujo semanal.
- Lecturas por cursor no son instantáneas y las comprobaciones previas de estado y pertenencia no sustituyen constraints ni un bloqueo transaccional frente a un cierre concurrente. Validar referencias históricas y carrera registro/cierre en base desechable; no corregir registros antiguos en esta fase.
