create table public.employee_payments (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  employee_id uuid not null references public.employees(id),
  paid_on date not null,
  amount_cents bigint not null check (amount_cents between 1 and 999999999999),
  payment_method text not null check (payment_method in ('cash', 'card', 'transfer', 'direct_debit', 'other')),
  reference text not null default '' check (char_length(reference) <= 150),
  notes text not null default '' check (char_length(notes) <= 1000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index employee_payments_tenant_employee_date_idx
  on public.employee_payments (tenant_id, employee_id, paid_on, id);

create table public.employee_payment_allocations (
  payment_id uuid not null references public.employee_payments(id) on delete cascade,
  work_log_id uuid not null references public.employee_worklogs(id) deferrable initially deferred,
  amount_cents bigint not null check (amount_cents > 0),
  primary key (payment_id, work_log_id)
);

create index employee_payment_allocations_worklog_idx
  on public.employee_payment_allocations (work_log_id);

alter table public.employee_payments enable row level security;
alter table public.employee_payment_allocations enable row level security;

create policy employee_payments_read on public.employee_payments
  for select to authenticated using (exists (
    select 1 from public.tenant_members member
    where member.tenant_id = employee_payments.tenant_id
      and member.user_id = (select auth.uid())
      and member.role in ('owner', 'admin', 'viewer')
  ));

create policy employee_payment_allocations_read on public.employee_payment_allocations
  for select to authenticated using (exists (
    select 1 from public.employee_payments payment where payment.id = employee_payment_allocations.payment_id
  ));

revoke all on public.employee_payments, public.employee_payment_allocations from public, anon, authenticated;
grant select on public.employee_payments, public.employee_payment_allocations to authenticated;
grant select, insert on public.employee_payments, public.employee_payment_allocations to service_role;

create view public.employee_worklog_payment_balances with (security_invoker = true) as
select
  worklog.id, worklog.tenant_id, worklog.employee_id, worklog.project_id, project.name as project_name, worklog.work_date,
  worklog.pricing_model_snapshot as rate_model, worklog.pricing_value_snapshot as rate_value,
  case when worklog.worked_minutes > 0 and worklog.pricing_value_snapshot >= 0
    and worklog.pricing_model_snapshot in ('hourly', 'daily')
    then round(
      case when worklog.pricing_model_snapshot = 'hourly'
        then worklog.pricing_value_snapshot * worklog.worked_minutes * 100 / 60
        else worklog.pricing_value_snapshot * 100 end
    ) end as cost_cents,
  coalesce(paid.amount_cents, 0) as paid_cents
from public.employee_worklogs worklog
left join public.projects project on project.id = worklog.project_id and project.tenant_id = worklog.tenant_id
left join lateral (
  select sum(allocation.amount_cents) as amount_cents from public.employee_payment_allocations allocation
  where allocation.work_log_id = worklog.id
) paid on true;

revoke all on public.employee_worklog_payment_balances from public, anon, authenticated;
grant select on public.employee_worklog_payment_balances to authenticated, service_role;

create function public.record_employee_payment(
  p_id uuid, p_tenant uuid, p_actor uuid, p_employee uuid, p_paid_on date, p_amount_cents bigint,
  p_method text, p_reference text, p_notes text, p_selected uuid[], p_plan jsonb
)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  today_in_madrid date := (pg_catalog.now() at time zone 'Europe/Madrid')::date;
  prior public.employee_payments%rowtype;
  allocation_plan jsonb;
  allocated numeric;
begin
  if not exists (
    select 1 from public.tenant_members member
    where member.tenant_id = p_tenant and member.user_id = p_actor and member.role in ('owner', 'admin')
  ) then
    raise exception 'No tienes permiso para registrar pagos.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.subscriptions subscription where subscription.tenant_id = p_tenant
      and (subscription.status = 'active' or (
        subscription.status = 'trialing' and subscription.trial_ends_at > pg_catalog.now()
      ))
  ) then
    raise exception 'Se requiere una suscripción activa.' using errcode = '42501';
  end if;

  if p_id is null or p_paid_on is null or p_paid_on > today_in_madrid
    or p_amount_cents is null or p_amount_cents not between 1 and 999999999999
    or coalesce(cardinality(p_selected), 0) = 0 or jsonb_typeof(p_plan) is distinct from 'array' then
    raise exception 'Los datos del pago no son válidos.' using errcode = '22023';
  end if;

  perform 1 from public.employees where id = p_employee and tenant_id = p_tenant;
  if not found then
    raise exception 'No se encontró el empleado.' using errcode = '42501';
  end if;

  -- Serialize payments for one employee without write privileges on employees.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_employee::text, 0));
  select * into prior from public.employee_payments where id = p_id;
  if found then
    if (prior.tenant_id, prior.employee_id, prior.created_by, prior.paid_on, prior.amount_cents,
        prior.payment_method, prior.reference, prior.notes)
      is not distinct from (p_tenant, p_employee, p_actor, p_paid_on, p_amount_cents, p_method, p_reference, p_notes)
      and not exists (
        (select allocation.work_log_id, allocation.amount_cents from public.employee_payment_allocations allocation where allocation.payment_id = p_id
         except select item.id, item.cents from jsonb_to_recordset(p_plan) as item(id uuid, cents bigint))
        union all
        (select item.id, item.cents from jsonb_to_recordset(p_plan) as item(id uuid, cents bigint)
         except select allocation.work_log_id, allocation.amount_cents from public.employee_payment_allocations allocation where allocation.payment_id = p_id)
      ) then return prior.id; end if;
    raise exception 'El identificador ya corresponde a otro pago.' using errcode = '22023';
  end if;

  perform 1 from public.employee_worklogs
    where tenant_id = p_tenant and employee_id = p_employee and id = any(p_selected)
    order by id for update;
  if (select count(*) from public.employee_worklog_payment_balances balance
      where balance.tenant_id = p_tenant and balance.employee_id = p_employee and balance.id = any(p_selected)
        and balance.work_date <= p_paid_on and balance.cost_cents > balance.paid_cents)
     <> cardinality(p_selected) then
    raise exception 'Las jornadas o su saldo han cambiado.' using errcode = 'P7201';
  end if;

  with available as (
    select id, work_date, cost_cents - paid_cents as due
    from public.employee_worklog_payment_balances
    where tenant_id = p_tenant and employee_id = p_employee and id = any(p_selected)
  ), planned as (
    select id, work_date, least(due, p_amount_cents - coalesce(
      sum(due) over (order by work_date, id rows between unbounded preceding and 1 preceding), 0
    )) as cents from available
  )
  select jsonb_agg(jsonb_build_object('id', id, 'cents', cents) order by work_date, id), sum(cents)
    into allocation_plan, allocated from planned where cents > 0;

  if allocated is distinct from p_amount_cents::numeric or allocation_plan is distinct from p_plan then
    raise exception 'El saldo o el reparto han cambiado.' using errcode = 'P7201';
  end if;

  insert into public.employee_payments (id, tenant_id, employee_id, paid_on, amount_cents, payment_method, reference, notes, created_by)
  values (p_id, p_tenant, p_employee, p_paid_on, p_amount_cents, p_method, p_reference, p_notes, p_actor);

  insert into public.employee_payment_allocations (payment_id, work_log_id, amount_cents)
  select p_id, item.id, item.cents from jsonb_to_recordset(allocation_plan) as item(id uuid, cents bigint);

  return p_id;
end;
$$;

revoke all on function public.record_employee_payment(uuid, uuid, uuid, uuid, date, bigint, text, text, text, uuid[], jsonb) from public, anon, authenticated;
grant execute on function public.record_employee_payment(uuid, uuid, uuid, uuid, date, bigint, text, text, text, uuid[], jsonb) to service_role;
