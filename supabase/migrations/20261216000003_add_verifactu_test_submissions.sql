create unique index verifactu_test_invoices_tenant_draft_idx
  on public.verifactu_test_invoices (tenant_id, draft_id);

create table public.verifactu_test_submissions (
  draft_id uuid primary key,
  tenant_id uuid not null,
  issuer_nif text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'enviando'
    check (status in ('enviando', 'aceptado', 'aceptado_con_errores', 'rechazado', 'error_servicio', 'sin_confirmar')),
  response_code text,
  response_detail text,
  csv text,
  wait_seconds integer check (wait_seconds between 0 and 999999),
  foreign key (tenant_id, draft_id) references public.verifactu_test_invoices (tenant_id, draft_id),
  check ((status = 'enviando') = (finished_at is null))
);

create index verifactu_test_submissions_flow_idx
  on public.verifactu_test_submissions (tenant_id, issuer_nif, started_at desc);

alter table public.verifactu_test_submissions enable row level security;
revoke all on public.verifactu_test_submissions from public, anon, authenticated, service_role;
grant select, insert on public.verifactu_test_submissions to service_role;
grant update (status, finished_at, response_code, response_detail, csv, wait_seconds)
  on public.verifactu_test_submissions to service_role;

create function public.claim_verifactu_test_submission(
  p_tenant_id uuid,
  p_actor_id uuid,
  p_draft_id uuid,
  p_issuer_nif text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  previous public.verifactu_test_submissions;
  wait_until timestamptz;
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
    raise exception 'Se requiere acceso de edición y suscripción activa.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.verifactu_test_invoices record
    where record.tenant_id = p_tenant_id and record.draft_id = p_draft_id and record.issuer_nif = p_issuer_nif
  ) then
    raise exception 'No existe un registro de prueba para el emisor configurado.' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('verifactu:test:submission:' || p_tenant_id::text, 0));

  if exists (select 1 from public.verifactu_test_submissions
     where tenant_id = p_tenant_id and draft_id = p_draft_id) then
    return jsonb_build_object('status', 'existing');
  end if;

  select * into previous from public.verifactu_test_submissions
    where tenant_id = p_tenant_id and issuer_nif = p_issuer_nif
    order by started_at desc limit 1;

  if found then
    wait_until := previous.started_at + make_interval(secs => coalesce(previous.wait_seconds, 60));
    if wait_until > clock_timestamp() then
      return jsonb_build_object('status', 'waiting', 'seconds',
        ceil(extract(epoch from (wait_until - clock_timestamp()))));
    end if;
  end if;

  insert into public.verifactu_test_submissions (tenant_id, draft_id, issuer_nif, started_at)
    values (p_tenant_id, p_draft_id, p_issuer_nif, clock_timestamp());
  return jsonb_build_object('status', 'claimed');
end;
$$;

revoke all on function public.claim_verifactu_test_submission(uuid, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.claim_verifactu_test_submission(uuid, uuid, uuid, text)
  to service_role;
