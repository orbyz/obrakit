alter table public.quotes
  drop constraint quotes_status_check,
  add constraint quotes_status_check check (status in ('draft', 'ready', 'sent', 'accepted')),
  add column document_date timestamptz,
  add column business_snapshot jsonb,
  add column sent_at timestamptz,
  add column accepted_at timestamptz,
  add constraint quotes_workflow_dates_check check (
    (status = 'draft' or (document_date is not null and business_snapshot is not null))
    and ((status in ('sent', 'accepted')) = (sent_at is not null))
    and ((status = 'accepted') = (accepted_at is not null))
  );

create unique index quotes_one_acceptance_per_lead_idx
  on public.quotes (tenant_id, lead_id)
  where status = 'accepted' and lead_id is not null;

-- Keep the existing atomic save implementation behind a check that uses the
-- same lead-first locking order as the approval function.
alter function public.save_quote_draft(uuid, uuid, uuid, integer, jsonb)
  rename to save_quote_draft_contents;

revoke all on function public.save_quote_draft_contents(uuid, uuid, uuid, integer, jsonb)
  from public, anon, authenticated, service_role;

create function public.save_quote_draft(
  p_tenant_id uuid, p_lead_id uuid, p_quote_id uuid, p_expected_revision integer, p_draft jsonb
)
returns setof public.quotes
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.leads
  where id = p_lead_id and tenant_id = p_tenant_id and estado is distinct from 'cerrado'
  for update;

  if not found then
    raise exception 'La oportunidad está cerrada o no está disponible.' using errcode = 'P0001';
  end if;

  return query select * from public.save_quote_draft_contents(
    p_tenant_id, p_lead_id, p_quote_id, p_expected_revision, p_draft
  );
end;
$$;

revoke all on function public.save_quote_draft(uuid, uuid, uuid, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_quote_draft(uuid, uuid, uuid, integer, jsonb)
  to service_role;

create function public.advance_quote_status(
  p_tenant_id uuid, p_lead_id uuid, p_quote_id uuid, p_revision integer,
  p_status text, p_business_snapshot jsonb default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  opportunity public.leads;
  saved_quote public.quotes;
begin
  select * into opportunity from public.leads
  where id = p_lead_id and tenant_id = p_tenant_id for update;

  if not found then
    raise exception 'No se encontró la oportunidad.' using errcode = 'P0001';
  end if;

  select * into saved_quote from public.quotes
  where id = p_quote_id and lead_id = p_lead_id and tenant_id = p_tenant_id for update;

  if not found or p_status is null or p_status not in ('ready', 'sent', 'accepted') then
    raise exception 'No se encontró el presupuesto o el estado no es válido.' using errcode = 'P0001';
  end if;

  if saved_quote.status = p_status and saved_quote.revision = p_revision then
    return;
  end if;

  if opportunity.estado = 'cerrado' or saved_quote.revision is distinct from p_revision
    or not (
      (saved_quote.status = 'draft' and p_status = 'ready')
      or (saved_quote.status = 'ready' and p_status = 'sent')
      or (saved_quote.status = 'sent' and p_status = 'accepted')
    )
  then
    raise exception 'El presupuesto cambió o la oportunidad ya está cerrada. Vuelve a abrir la ficha.'
      using errcode = 'P0001';
  end if;

  if p_status = 'ready' then
    if saved_quote.total > 99999999.99 then
      raise exception 'El total supera el importe máximo admitido por el CRM.' using errcode = 'P0001';
    end if;

    if not exists (
      select 1 from public.quote_sections section
      join public.quote_items item on item.section_id = section.id
      where section.quote_id = saved_quote.id
    ) then
      raise exception 'Añade al menos un concepto antes de preparar el envío.' using errcode = 'P0001';
    end if;

    if jsonb_typeof(p_business_snapshot) is distinct from 'object' then
      raise exception 'Faltan los datos de la empresa para emitir el presupuesto.' using errcode = 'P0001';
    end if;
  end if;

  update public.quotes set
    status = p_status,
    document_date = case when p_status = 'ready' then now() else document_date end,
    business_snapshot = case when p_status = 'ready' then p_business_snapshot else business_snapshot end,
    sent_at = case when p_status = 'sent' then now() else sent_at end,
    accepted_at = case when p_status = 'accepted' then now() else accepted_at end,
    updated_at = now()
  where id = saved_quote.id;

  if p_status = 'accepted' then
    update public.leads set estado = 'cerrado', importe_cerrado = saved_quote.total, updated_at = now()
    where id = opportunity.id;
  end if;
end;
$$;

revoke all on function public.advance_quote_status(uuid, uuid, uuid, integer, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.advance_quote_status(uuid, uuid, uuid, integer, text, jsonb)
  to service_role;

create function public.guard_closed_lead()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.estado = 'cerrado' and
    (to_jsonb(old) - array['nombre', 'telefono', 'email', 'updated_at']) is distinct from
    (to_jsonb(new) - array['nombre', 'telefono', 'email', 'updated_at'])
  then
    raise exception 'En una oportunidad cerrada solo se pueden cambiar los datos de contacto.'
      using errcode = 'P0001';
  end if;

  if old.estado is distinct from 'cerrado' and new.estado = 'cerrado' and new.importe_cerrado is null then
    raise exception 'Indica el importe cerrado antes de cerrar la oportunidad.' using errcode = 'P0001';
  end if;

  if old.estado is distinct from 'cerrado' and new.estado = 'cerrado'
    and exists (select 1 from public.quotes where lead_id = old.id and tenant_id = old.tenant_id)
    and not exists (
      select 1 from public.quotes where lead_id = old.id and tenant_id = old.tenant_id
        and status = 'accepted' and total = new.importe_cerrado
    )
  then
    raise exception 'Registra la aceptación del presupuesto para cerrar la oportunidad.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

-- Run before the existing date-calculation trigger.
create trigger guard_closed_lead
  before update on public.leads
  for each row execute function public.guard_closed_lead();
