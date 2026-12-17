-- Rehearsals are partitioned by tenant and tax issuer. They never reserve
-- a production number or appear in the sales invoice workflow.
create unique index invoice_drafts_tenant_id_id_unique_idx
  on public.invoice_drafts (tenant_id, id);

create table public.verifactu_test_invoices (
  draft_id uuid primary key,
  tenant_id uuid not null references public.tenants (id),
  draft_revision integer not null check (draft_revision > 0),
  issuer_nif text not null check (issuer_nif ~ '^[A-Z0-9]{9}$'),
  series_year integer not null,
  sequence_number integer not null check (sequence_number > 0),
  invoice_number text not null,
  issue_date date not null,
  generation_time timestamptz not null,
  chain_position bigint not null check (chain_position > 0),
  previous_hash text check (previous_hash ~ '^[A-F0-9]{64}$'),
  record_hash text not null check (record_hash ~ '^[A-F0-9]{64}$'),
  total_cents bigint not null check (total_cents >= 0),
  draft_snapshot jsonb not null,
  business_snapshot jsonb not null,
  record_xml text not null check (length(record_xml) > 0),
  foreign key (tenant_id, draft_id) references public.invoice_drafts (tenant_id, id),
  unique (tenant_id, issuer_nif, series_year, sequence_number),
  unique (tenant_id, issuer_nif, chain_position),
  check (series_year = extract(year from issue_date)),
  check ((chain_position = 1) = (previous_hash is null))
);

alter table public.verifactu_test_invoices enable row level security;
revoke all on public.verifactu_test_invoices from public, anon, authenticated, service_role;
grant select, insert on public.verifactu_test_invoices to service_role;

create function public.get_verifactu_test_context(
  p_tenant_id uuid,
  p_actor_id uuid,
  p_draft_id uuid,
  p_generated_at timestamptz
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  source public.invoice_drafts;
  tenant public.tenants;
  saved public.verifactu_test_invoices;
  head public.verifactu_test_invoices;
  issuer_nif_normalized text;
  requested_date date := (p_generated_at at time zone 'Europe/Madrid')::date;
  next_number integer;
begin
  if not exists (
    select 1 from public.tenant_members member
    where member.tenant_id = p_tenant_id and member.user_id = p_actor_id
      and member.role in ('owner', 'admin')
  ) or not exists (
    select 1 from public.subscriptions subscription
    where subscription.tenant_id = p_tenant_id
      and (subscription.status = 'active'
        or (subscription.status = 'trialing' and subscription.trial_ends_at > now()))
  ) then
    raise exception 'La prueba de facturación requiere acceso de edición y suscripción activa.' using errcode = '42501';
  end if;

  select * into source from public.invoice_drafts draft
    where draft.id = p_draft_id and draft.tenant_id = p_tenant_id;
  if not found then
    raise exception 'No se encontró el borrador.' using errcode = 'P0002';
  end if;

  select * into saved from public.verifactu_test_invoices invoice
    where invoice.draft_id = p_draft_id and invoice.tenant_id = p_tenant_id;
  if found then
    return jsonb_build_object('status', 'recorded', 'revision', saved.draft_revision,
      'number', saved.invoice_number, 'hash', saved.record_hash);
  end if;

  if p_generated_at is null or not isfinite(p_generated_at) then
    raise exception 'Fecha de generación no válida.' using errcode = '22023';
  end if;

  select * into strict tenant from public.tenants where id = p_tenant_id;
  issuer_nif_normalized := regexp_replace(upper(coalesce(tenant.nif, '')), '[[:space:]-]', '', 'g');

  select * into head from public.verifactu_test_invoices invoice
    where invoice.tenant_id = p_tenant_id and invoice.issuer_nif = issuer_nif_normalized
    order by invoice.chain_position desc limit 1;

  if head.draft_id is not null and p_generated_at < head.generation_time then
    return jsonb_build_object('status', 'conflict');
  end if;

  select coalesce(max(invoice.sequence_number), 0) + 1 into next_number
    from public.verifactu_test_invoices invoice
    where invoice.tenant_id = p_tenant_id and invoice.issuer_nif = issuer_nif_normalized
      and invoice.series_year = extract(year from requested_date);

  return jsonb_build_object(
    'status', 'ready',
    'revision', source.revision,
    'draft', source.draft,
    'totalCents', source.total_cents::text,
    'business', jsonb_build_object(
      'nombre_legal', tenant.nombre_legal,
      'nif', issuer_nif_normalized,
      'direccion', tenant.direccion,
      'codigo_postal', tenant.codigo_postal,
      'ciudad', tenant.ciudad,
      'provincia', tenant.provincia,
      'pais', tenant.pais
    ),
    'issueDate', requested_date,
    'generatedAt', p_generated_at,
    'sequence', next_number,
    'number', 'PRUEBA-' || to_char(requested_date, 'YYYY') || '-' || lpad(next_number::text, greatest(4, length(next_number::text)), '0'),
    'chainPosition', (coalesce(head.chain_position, 0) + 1)::text,
    'previous', case when head.draft_id is not null then jsonb_build_object(
      'issuerNif', head.issuer_nif, 'number', head.invoice_number,
      'issueDate', head.issue_date, 'hash', head.record_hash
    ) end
  );
end;
$$;

create function public.record_verifactu_test_invoice(
  p_tenant_id uuid,
  p_actor_id uuid,
  p_draft_id uuid,
  p_generated_at timestamptz,
  p_expected jsonb,
  p_hash text,
  p_xml text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_context jsonb;
  issue_day date;
  locked_tenant uuid;
begin
  -- Lock in tenant -> draft order. A competing transaction must re-read the
  -- number and the previous hash after this one commits.
  select id into locked_tenant from public.tenants where id = p_tenant_id for update;
  perform 1 from public.invoice_drafts draft
    where draft.id = p_draft_id and draft.tenant_id = p_tenant_id for update;
  current_context := public.get_verifactu_test_context(p_tenant_id, p_actor_id, p_draft_id, p_generated_at);

  if current_context->>'status' = 'recorded' then
    return current_context;
  end if;
  if current_context->>'status' <> 'ready' or current_context is distinct from p_expected then
    return jsonb_build_object('status', 'conflict');
  end if;

  issue_day := (current_context->>'issueDate')::date;
  insert into public.verifactu_test_invoices (
    draft_id, tenant_id, draft_revision, issuer_nif, series_year, sequence_number,
    invoice_number, issue_date, generation_time, chain_position, previous_hash,
    record_hash, total_cents, draft_snapshot, business_snapshot, record_xml
  ) values (
    p_draft_id, locked_tenant, (current_context->>'revision')::integer,
    current_context#>>'{business,nif}', extract(year from issue_day), (current_context->>'sequence')::integer,
    current_context->>'number', issue_day, p_generated_at, (current_context->>'chainPosition')::bigint,
    current_context#>>'{previous,hash}', p_hash, (current_context->>'totalCents')::bigint,
    current_context->'draft', current_context->'business', p_xml
  );

  return jsonb_build_object('status', 'recorded', 'revision', current_context->'revision',
    'number', current_context->'number', 'hash', p_hash);
end;
$$;

revoke all on function public.get_verifactu_test_context(uuid, uuid, uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.record_verifactu_test_invoice(uuid, uuid, uuid, timestamptz, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.get_verifactu_test_context(uuid, uuid, uuid, timestamptz) to service_role;
grant execute on function public.record_verifactu_test_invoice(uuid, uuid, uuid, timestamptz, jsonb, text, text) to service_role;
