begin;

-- All participating writers run at READ COMMITTED. Each policy read below is
-- a separate statement of a VOLATILE function, after acquiring the lock.
create function obrakit_security.lock_employee_entitlement(p_tenant uuid)
returns void language plpgsql volatile set search_path = '' as $$
begin
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception using errcode = 'P7104', message = 'Employee entitlement writes require READ COMMITTED';
  end if;
  -- DML on plans takes ROW EXCLUSIVE, which conflicts with SHARE. Subscription
  -- changes also take this lock first, then the tenant lock, until commit.
  lock table public.plans in share mode;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('obrakit.employee-entitlement:' || p_tenant::text, 0));
end;
$$;

create function obrakit_security.lock_subscription_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform obrakit_security.lock_employee_entitlement(old.tenant_id);
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if old.tenant_id is distinct from new.tenant_id then
      perform obrakit_security.lock_employee_entitlement(least(old.tenant_id, new.tenant_id));
      perform obrakit_security.lock_employee_entitlement(greatest(old.tenant_id, new.tenant_id));
      return new;
    end if;
  end if;
  perform obrakit_security.lock_employee_entitlement(new.tenant_id);
  return new;
end;
$$;

create trigger lock_employee_entitlement_on_subscription
before insert or update or delete on public.subscriptions
for each row execute function obrakit_security.lock_subscription_write();

create function obrakit_security.enforce_employee_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  increases_active boolean := new.estado = 'activo';
  subscription_status text;
  trial_end timestamptz;
  plan_slug text;
  max_active integer;
begin
  if new.tenant_id is null then
    raise exception using errcode = 'P7101', message = 'Employee tenant is required';
  end if;
  if tg_op = 'UPDATE' then
    if new.tenant_id is distinct from old.tenant_id then
      raise exception using errcode = 'P7101', message = 'Employee tenant is immutable';
    end if;
    increases_active := new.estado = 'activo' and old.estado is distinct from 'activo';
  end if;

  perform obrakit_security.lock_employee_entitlement(new.tenant_id);
  select s.status, s.trial_ends_at, case when p.activo then p.slug end
    into subscription_status, trial_end, plan_slug
    from public.subscriptions s join public.plans p on p.id = s.plan_id
    where s.tenant_id = new.tenant_id;
  if subscription_status is distinct from 'active'
    and (subscription_status is distinct from 'trialing' or trial_end is null or trial_end <= pg_catalog.clock_timestamp()) then
    raise exception using errcode = 'P7102', message = 'Subscription is not active';
  end if;

  if increases_active then
    max_active := case plan_slug when 'starter' then 3 when 'pro' then 15
      when 'free' then null when 'evaluation' then null else 0 end;
    -- AFTER ROW triggers see all rows written by this statement. An exception
    -- aborts the whole write (including a bulk insert or upsert).
    if max_active is not null and (select count(*) from public.employees e
      where e.tenant_id = new.tenant_id and e.estado = 'activo') > max_active then
      raise exception using errcode = 'P7103', message = 'Active employee limit reached';
    end if;
  end if;
  return null;
end;
$$;

-- Protect the currently published server-side INSERT/UPDATE as well as the RPC.
create trigger enforce_employee_entitlement
  after insert or update on public.employees
  for each row execute function obrakit_security.enforce_employee_entitlement();

create function public.write_employee(
  p_actor uuid, p_tenant uuid, p_operation text, p_employee uuid, p_data jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  result_id uuid;
  fields public.employees%rowtype;
  field_name text;
  field_value jsonb;
  phone_digits text;
begin
  -- Only the trusted server may supply p_actor, derived from auth.getUser().
  perform 1 from public.tenant_members tm
    where tm.user_id = p_actor and tm.tenant_id = p_tenant for share;
  if not found then
    raise exception using errcode = 'P7101', message = 'Employee or tenant is not available';
  end if;

  if p_operation is null or p_operation not in ('create', 'edit', 'status')
    or (p_operation = 'create') is distinct from (p_employee is null)
    or pg_catalog.jsonb_typeof(p_data) is distinct from 'object' then
    raise exception using errcode = 'P7105', message = 'Invalid employee payload';
  end if;

  if p_operation = 'status' then
    if (p_data - 'estado') <> '{}'::jsonb or p_data->>'estado' is null
      or p_data->>'estado' not in ('activo','inactivo','baja','vacaciones') then
      raise exception using errcode = 'P7105', message = 'Invalid employee status';
    end if;
    update public.employees e set estado = p_data->>'estado', updated_at = pg_catalog.now()
      where e.id = p_employee and e.tenant_id = p_tenant returning e.id into result_id;
  else
    for field_name, field_value in select j.key, j.value from pg_catalog.jsonb_each(p_data) j loop
      if field_name in ('hourly_rate','daily_rate','monthly_salary','fixed_rate') then
        if pg_catalog.jsonb_typeof(field_value) not in ('number','null') then
          raise exception using errcode = 'P7105', message = 'Invalid employee rate';
        end if;
      elsif field_name in ('nombre','apellidos','especialidad','tipo_contrato','pricing_model','telefono','email','direccion') then
        if pg_catalog.jsonb_typeof(field_value) not in ('string','null') then
          raise exception using errcode = 'P7105', message = 'Invalid employee field';
        end if;
      elsif not (p_operation = 'edit' and field_name = 'coste_hora' and field_value = 'null'::jsonb) then
        raise exception using errcode = 'P7105', message = 'Unexpected employee field';
      end if;
    end loop;

    fields := pg_catalog.jsonb_populate_record(null::public.employees, p_data);
    phone_digits := pg_catalog.regexp_replace(fields.telefono, '[^0-9]', '', 'g');
    if fields.telefono like '00%' then phone_digits := pg_catalog.substr(phone_digits, 3); end if;
    if fields.nombre is null or pg_catalog.char_length(pg_catalog.btrim(fields.nombre)) < 2
      or fields.tipo_contrato is null or fields.tipo_contrato not in ('empleado','autonomo','temporal','subcontrata')
      or fields.pricing_model is null or fields.pricing_model not in ('hourly','daily','monthly','fixed')
      or (fields.hourly_rate is not null and (fields.hourly_rate < 0 or fields.pricing_model <> 'hourly'))
      or (fields.daily_rate is not null and (fields.daily_rate < 0 or fields.pricing_model <> 'daily'))
      or (fields.monthly_salary is not null and (fields.monthly_salary < 0 or fields.pricing_model <> 'monthly'))
      or (fields.fixed_rate is not null and (fields.fixed_rate < 0 or fields.pricing_model <> 'fixed'))
      or (p_data ? 'coste_hora' and (fields.pricing_model <> 'hourly' or fields.hourly_rate is not null))
      or (fields.telefono is not null and (pg_catalog.char_length(fields.telefono) > 40
           or fields.telefono !~ '^[+]?[0-9 ().-]+$' or pg_catalog.char_length(phone_digits) not between 6 and 15))
      or (fields.email is not null and (pg_catalog.char_length(fields.email) > 254 or fields.email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'))
      or pg_catalog.char_length(fields.direccion) > 250 then
      raise exception using errcode = 'P7105', message = 'Invalid employee fields';
    end if;

    if p_operation = 'create' then
      insert into public.employees (tenant_id, created_by, nombre, apellidos, especialidad, tipo_contrato,
        pricing_model, hourly_rate, daily_rate, monthly_salary, fixed_rate, telefono, email, direccion, estado)
      values (p_tenant, p_actor, fields.nombre, fields.apellidos, fields.especialidad, fields.tipo_contrato,
        fields.pricing_model, fields.hourly_rate, fields.daily_rate, fields.monthly_salary, fields.fixed_rate,
        fields.telefono, fields.email, fields.direccion, 'activo') returning id into result_id;
    else
      update public.employees e set nombre = fields.nombre, apellidos = fields.apellidos,
        especialidad = fields.especialidad, tipo_contrato = fields.tipo_contrato,
        pricing_model = fields.pricing_model, hourly_rate = fields.hourly_rate, daily_rate = fields.daily_rate,
        monthly_salary = fields.monthly_salary, fixed_rate = fields.fixed_rate,
        telefono = case when p_data ? 'telefono' then fields.telefono else e.telefono end,
        email = case when p_data ? 'email' then fields.email else e.email end,
        direccion = case when p_data ? 'direccion' then fields.direccion else e.direccion end,
        coste_hora = case when p_data ? 'coste_hora' then null else e.coste_hora end,
        updated_at = pg_catalog.now()
        where e.id = p_employee and e.tenant_id = p_tenant returning e.id into result_id;
    end if;
  end if;

  if result_id is null then
    raise exception using errcode = 'P7101', message = 'Employee or tenant is not available';
  end if;
  return result_id;
end;
$$;

revoke all on function obrakit_security.lock_employee_entitlement(uuid) from public, anon, authenticated, service_role;
revoke all on function obrakit_security.lock_subscription_write() from public, anon, authenticated, service_role;
revoke all on function obrakit_security.enforce_employee_entitlement() from public, anon, authenticated, service_role;
revoke all on function public.write_employee(uuid, uuid, text, uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.write_employee(uuid, uuid, text, uuid, jsonb) to service_role;

do $$
begin
  if pg_catalog.has_function_privilege('authenticated', 'public.write_employee(uuid, uuid, text, uuid, jsonb)', 'EXECUTE')
    or pg_catalog.has_function_privilege('anon', 'public.write_employee(uuid, uuid, text, uuid, jsonb)', 'EXECUTE') then
    raise exception 'Unexpected inherited employee RPC grants';
  end if;
  perform obrakit_security.remove_table_access('public.employees', 'PUBLIC');
  perform obrakit_security.remove_table_access('public.employees', 'anon');
  perform obrakit_security.remove_table_access('public.employees', 'authenticated');
end;
$$;
grant select on public.employees to authenticated;

commit;
