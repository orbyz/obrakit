begin;

create schema obrakit_security;
revoke all on schema obrakit_security from public, anon, authenticated, service_role;

-- Run as the migration owner. Clear table and column ACLs, then fail closed
-- if a deployment has independent inherited grants that need review.
create function obrakit_security.remove_table_access(p_table regclass, p_role text)
returns void language plpgsql set search_path = '' as $$
declare
  grantee text := case when p_role = 'PUBLIC' then 'PUBLIC' else pg_catalog.quote_ident(p_role) end;
  columns text;
  privilege text;
begin
  execute pg_catalog.format('revoke all privileges on table %s from %s', p_table, grantee);
  select pg_catalog.string_agg(pg_catalog.quote_ident(attname), ', ' order by attnum)
    into columns from pg_catalog.pg_attribute
    where attrelid = p_table and attnum > 0 and not attisdropped;
  if columns is not null then
    execute pg_catalog.format('revoke all privileges (%s) on table %s from %s', columns, p_table, grantee);
  end if;
  if p_role <> 'PUBLIC' then
    foreach privilege in array array['INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
      if pg_catalog.has_table_privilege(p_role, p_table, privilege) then
        raise exception 'Unexpected effective % privilege for % on %', privilege, p_role, p_table;
      end if;
      if privilege in ('INSERT','UPDATE','REFERENCES') then
        if pg_catalog.has_any_column_privilege(p_role, p_table, privilege) then
          raise exception 'Unexpected effective column % privilege for % on %', privilege, p_role, p_table;
        end if;
      end if;
    end loop;
  end if;
end;
$$;
revoke all on function obrakit_security.remove_table_access(regclass, text) from public, anon, authenticated, service_role;

create or replace function public.get_my_tenants()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select tm.tenant_id from public.tenant_members tm where tm.user_id = auth.uid()
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), coalesce(new.raw_user_meta_data->>'phone', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated, service_role;
revoke all on function public.get_my_tenants() from public, anon, authenticated, service_role;
grant execute on function public.get_my_tenants() to authenticated;

-- Keep the existing registration trigger. Replacing the function preserves its OID.
drop policy if exists "tenant propio" on public.tenants;
drop policy if exists "miembros de mi tenant" on public.tenant_members;
create policy tenants_select_member on public.tenants for select to authenticated
  using (id in (select public.get_my_tenants()));
create policy tenant_members_select_same_tenant on public.tenant_members for select to authenticated
  using (tenant_id in (select public.get_my_tenants()));

-- A DEV policy not represented by the checked-in migrations needs review before
-- removing anon EXECUTE; otherwise that policy could start raising permission errors.
do $$
declare
  target regclass;
  auth_oid oid := 'authenticated'::regrole;
  anon_oid oid := 'anon'::regrole;
begin
  if exists (
    select 1 from pg_catalog.pg_policy p
    join pg_catalog.pg_depend d on d.classid = 'pg_catalog.pg_policy'::regclass and d.objid = p.oid
    where d.refclassid = 'pg_catalog.pg_proc'::regclass
      and d.refobjid = 'public.get_my_tenants()'::regprocedure
      and (0::oid = any(p.polroles) or anon_oid = any(p.polroles))
  ) then raise exception 'Review remaining anonymous policies using get_my_tenants before deployment'; end if;

  foreach target in array array['public.tenants'::regclass, 'public.tenant_members'::regclass,
    'public.plans'::regclass, 'public.subscriptions'::regclass] loop
    perform obrakit_security.remove_table_access(target, 'PUBLIC');
    perform obrakit_security.remove_table_access(target, 'anon');
    perform obrakit_security.remove_table_access(target, 'authenticated');
  end loop;

  if pg_catalog.has_function_privilege(anon_oid, 'public.get_my_tenants()', 'EXECUTE')
    or pg_catalog.has_function_privilege(anon_oid, 'public.handle_new_user()', 'EXECUTE')
    or pg_catalog.has_function_privilege(auth_oid, 'public.handle_new_user()', 'EXECUTE') then
    raise exception 'Unexpected inherited tenant function grants';
  end if;
end;
$$;

grant select on public.tenants, public.tenant_members, public.subscriptions to authenticated;
grant select on public.plans to anon, authenticated;

commit;
