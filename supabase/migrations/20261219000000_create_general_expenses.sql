create table public.general_expenses (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  concept text not null check (char_length(btrim(concept)) between 1 and 150),
  amount numeric(12,2) not null check (amount > 0),
  category text not null check (category in (
    'transport', 'rent', 'utilities', 'communications', 'insurance',
    'taxes', 'social_security', 'accounting', 'equipment', 'software',
    'marketing', 'training', 'travel', 'banking', 'administration', 'other'
  )),
  expense_type text not null check (expense_type in ('fixed', 'variable')),
  expense_date date not null,
  supplier text check (char_length(supplier) <= 150),
  due_date date,
  payment_date date,
  payment_method text check (
    payment_method is null or (
      payment_date is not null and
      payment_method in ('cash', 'card', 'transfer', 'direct_debit', 'other')
    )
  ),
  invoice_number text check (char_length(invoice_number) <= 80),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now()
);

create index general_expenses_tenant_date_idx
  on public.general_expenses (tenant_id, expense_date desc, id desc);

alter table public.general_expenses enable row level security;

revoke all on public.general_expenses from public, anon, authenticated;
grant select, delete on public.general_expenses to authenticated;
grant insert (
  id, tenant_id, concept, amount, category, expense_type, expense_date,
  supplier, due_date, payment_date, payment_method, invoice_number, notes
) on public.general_expenses to authenticated;
grant update (
  concept, amount, category, expense_type, expense_date, supplier,
  due_date, payment_date, payment_method, invoice_number, notes
) on public.general_expenses to authenticated;

create policy general_expenses_active_tenant
on public.general_expenses as restrictive for all to authenticated
using (exists (
  select 1
  from public.tenant_members member
  join public.subscriptions subscription on subscription.tenant_id = member.tenant_id
  where member.tenant_id = general_expenses.tenant_id
    and member.user_id = (select auth.uid())
    and member.role in ('owner', 'admin', 'viewer')
    and (
      subscription.status = 'active'
      or (subscription.status = 'trialing' and subscription.trial_ends_at > now())
    )
));

create policy general_expenses_read
on public.general_expenses for select to authenticated
using (true);

create policy general_expenses_edit
on public.general_expenses for all to authenticated
using (exists (
  select 1
  from public.tenant_members member
  where member.tenant_id = general_expenses.tenant_id
    and member.user_id = (select auth.uid())
    and member.role in ('owner', 'admin')
));
