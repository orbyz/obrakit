create table public.invoice_drafts (
  id uuid primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  revision integer not null default 1 check (revision > 0),
  draft jsonb not null check (jsonb_typeof(draft) = 'object'),
  total_cents bigint not null check (total_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index invoice_drafts_tenant_updated_idx
  on public.invoice_drafts (tenant_id, updated_at desc, id);

alter table public.invoice_drafts enable row level security;

create policy invoice_drafts_select_same_tenant on public.invoice_drafts
  for select to authenticated
  using (exists (
    select 1 from public.tenant_members member
    where member.tenant_id = invoice_drafts.tenant_id
      and member.user_id = (select auth.uid())
      and member.role in ('owner', 'admin', 'viewer')
  ));

revoke all on public.invoice_drafts from public, anon, authenticated;
grant select on public.invoice_drafts to authenticated;
grant select, insert, update on public.invoice_drafts to service_role;

-- The server validates the draft and provides the authenticated actor.
create function public.save_invoice_draft(
  p_tenant_id uuid,
  p_actor_id uuid,
  p_id uuid,
  p_expected_revision integer,
  p_draft jsonb,
  p_total_cents bigint
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  saved_revision integer;
begin
  if not exists (
    select 1 from public.tenant_members member
    where member.tenant_id = p_tenant_id and member.user_id = p_actor_id
      and member.role in ('owner', 'admin')
  ) then
    raise exception 'No tienes permiso para guardar borradores de facturas.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.subscriptions subscription
    where subscription.tenant_id = p_tenant_id
      and (
        subscription.status = 'active'
        or (subscription.status = 'trialing' and subscription.trial_ends_at > now())
      )
  ) then
    raise exception 'Se requiere una suscripción activa.' using errcode = '42501';
  end if;

  if p_expected_revision is null then
    insert into public.invoice_drafts (id, tenant_id, created_by, draft, total_cents)
    values (p_id, p_tenant_id, p_actor_id, p_draft, p_total_cents)
    on conflict (id) do nothing
    returning revision into saved_revision;
  else
    update public.invoice_drafts
    set draft = p_draft,
        total_cents = p_total_cents,
        revision = revision + 1,
        updated_at = now()
    where id = p_id and tenant_id = p_tenant_id and revision = p_expected_revision
    returning revision into saved_revision;
  end if;

  -- A retry with the same payload can recover a response lost after commit.
  if saved_revision is null then
    select invoice.revision into saved_revision
    from public.invoice_drafts invoice
    where invoice.id = p_id and invoice.tenant_id = p_tenant_id
      and (
        (p_expected_revision is null and invoice.created_by = p_actor_id and invoice.revision = 1)
        or invoice.revision = p_expected_revision + 1
      )
      and invoice.draft = p_draft and invoice.total_cents = p_total_cents;
  end if;

  if saved_revision is null then
    raise exception 'El borrador ya ha cambiado. Vuelve a abrirlo antes de guardar.' using errcode = 'P0001';
  end if;

  return saved_revision;
end;
$$;

revoke all on function public.save_invoice_draft(uuid, uuid, uuid, integer, jsonb, bigint)
  from public, anon, authenticated;
grant execute on function public.save_invoice_draft(uuid, uuid, uuid, integer, jsonb, bigint)
  to service_role;
