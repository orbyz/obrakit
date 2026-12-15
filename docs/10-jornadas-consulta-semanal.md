# Jornadas: consulta semanal e integridad del histórico

La ficha guarda `semana` y `obra` en la URL. La semana natural usa el calendario de Europe/Madrid; las fechas de trabajo se comparan como fechas civiles, sin convertirlas a la zona horaria del navegador.

La antigua consulta de jornadas pedía todo el histórico en una respuesta. Supabase/PostgREST aplica un máximo configurable por respuesta (habitualmente 1.000 filas en Supabase; el valor desplegado no está versionado en este repositorio). La consulta de la ficha ahora filtra por tenant, empleado y semana, y opcionalmente por obra. Recorre los resultados por cursor de ID hasta agotar las filas, incluso si el servidor devuelve lotes menores de los solicitados. El selector consulta solo las obras que tienen jornadas del empleado mediante la relación existente, sin filtrar por estado ni pedir cada jornada histórica.

El acumulado de mano de obra de la ficha y sus indicadores semanales y mensuales comparten ahora una lectura completa por cursor, acotada al tenant y al empleado. Si falla un lote, la ficha no presenta los importes ni las horas como totales. No se creó una segunda lectura para los indicadores: el panel histórico ya consume esas mismas jornadas. Esto evita el truncamiento por el límite de filas, pero los historiales grandes siguen requiriendo más consultas y más datos en memoria. Las lecturas por lotes no constituyen una instantánea transaccional si se modifican jornadas concurrentemente.

El detalle de Obras y el cálculo de Rentabilidad leen ahora las jornadas, los gastos y los consumos de la obra por el mismo mecanismo. El cursor exige IDs estrictamente crecientes y solo termina con un lote vacío; una respuesta inesperada o un fallo intermedio cancela el cálculo, sin devolver un subtotal. Obras reutiliza para sus tarjetas los gastos y consumos que ya leyó para Rentabilidad.

La ficha del empleado y Obras comparten la fórmula de cada jornada (horas × snapshot horario; importe del snapshot diario). El coste se redondea para presentar el total, no por jornada. Los importes mensuales, fijos o sin un snapshot calculable no se imputan. Cuando hay jornadas sin coste calculable, las cifras económicas de Obras, Dashboard y Rentabilidad solo representan importes conocidos y se indican como provisionales.

## Clasificación por tipo de obra y cursor

Rentabilidad consulta solo los leads de obras completadas visibles para la sesión. Deduplica los IDs por tenant, los divide en grupos disjuntos de hasta 100 para acotar la URL y aplica `collectById` a cada grupo. Cada página repite los filtros por tenant e IDs y aplica `ORDER BY id ASC` con `id > último_id_recibido`. La clasificación usa el tenant de la obra, incluso si un usuario puede leer más de un tenant. «Otro» se reserva para un lead ausente/no visible o sin tipo; un fallo de lectura cancela el desglose y muestra el estado de error del dashboard.

El cursor solo termina al recibir un lote vacío. Un lote menor que el límite solicitado no acorta la lectura. Una respuesta nula, un ID repetido o fuera de orden, o un error de PostgREST detienen la operación sin publicar totales parciales. Esto evita pérdidas por el límite de filas, pero no ofrece una instantánea entre consultas: una inserción con ID anterior al cursor puede quedar fuera, y las altas posteriores, borrados o ediciones pueden reflejarse de forma desigual. Una lectura nueva tras finalizar las escrituras vuelve a calcular desde el inicio.

## Límites pendientes

- Los KPIs de CRM del Dashboard quedan fuera de esta revisión.
- Rentabilidad y Dashboard todavía consultan los datos financieros de cada obra por separado; Rentabilidad comparte la carga dentro de cada render, pero no hay una instantánea transaccional entre obras o entre lotes. La ficha de Empleados sigue cargando el histórico completo para servir el acordeón.
- Las referencias de jornadas conservan sus claves foráneas por ID y sus políticas RLS por tenant. Las acciones validan el tenant y la suscripción. Eso no es una auditoría de datos desplegados ni sustituye una restricción compuesta para escrituras SQL externas. El cierre automático depende del trigger ya versionado; no se ha aplicado ni modificado en esta fase. Ver [auditoría de obras cerradas](09-auditoria-asignaciones-obras-cerradas.md) antes de corregir registros antiguos.
- La [guía de validación DEV](11-validacion-dev-empleados.md) separa las lecturas autenticadas y el catálogo de las pruebas de escritura y concurrencia que requieren autorización.
