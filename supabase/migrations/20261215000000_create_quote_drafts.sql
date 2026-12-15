create unique index leads_tenant_id_id_unique_idx
  on public.leads (tenant_id, id);

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  status text not null default 'draft' check (status = 'draft'),
  revision integer not null default 1 check (revision > 0),
  client_name text not null,
  client_email text,
  client_phone text,
  site_address text,
  discount_percent numeric(5,2) not null check (discount_percent between 0 and 100),
  tax_percent numeric(5,2) not null check (tax_percent between 0 and 100),
  subtotal numeric(16,2) not null default 0,
  discount_amount numeric(16,2) not null default 0,
  tax_amount numeric(16,2) not null default 0,
  total numeric(16,2) generated always as (subtotal - discount_amount + tax_amount) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id)
    references public.leads (tenant_id, id) on delete set null (lead_id)
);

create index quotes_tenant_lead_idx on public.quotes (tenant_id, lead_id);

create table public.quote_sections (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 150),
  position integer not null check (position > 0),
  unique (quote_id, position)
);

create table public.quote_items (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.quote_sections (id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 1 and 2000),
  unit text not null check (char_length(btrim(unit)) between 1 and 20),
  quantity numeric(12,3) not null check (quantity > 0 and quantity < 1000000000),
  unit_price numeric(12,2) not null check (unit_price >= 0 and unit_price < 10000000000),
  line_total numeric generated always as (round(quantity * unit_price, 2)) stored,
  position integer not null check (position > 0),
  unique (section_id, position)
);

alter table public.quotes enable row level security;
alter table public.quote_sections enable row level security;
alter table public.quote_items enable row level security;

create policy quotes_select_same_tenant on public.quotes
  for select to authenticated
  using (exists (
    select 1 from public.tenant_members member
    where member.tenant_id = quotes.tenant_id
      and member.user_id = (select auth.uid())
  ));

-- Each parent lookup also applies that parent's SELECT policy.
create policy quote_sections_select_same_tenant on public.quote_sections
  for select to authenticated
  using (exists (select 1 from public.quotes quote where quote.id = quote_sections.quote_id));

create policy quote_items_select_same_tenant on public.quote_items
  for select to authenticated
  using (exists (select 1 from public.quote_sections section where section.id = quote_items.section_id));

revoke all on public.quotes, public.quote_sections, public.quote_items from public, anon, authenticated;
grant select on public.quotes, public.quote_sections, public.quote_items to authenticated;
grant select, insert, update, delete on public.quotes, public.quote_sections, public.quote_items to service_role;

-- The server supplies the current tenant after checking the session and subscription.
-- A null expected revision creates the draft. Updates require the currently stored revision.
create function public.save_quote_draft(
  p_tenant_id uuid,
  p_lead_id uuid,
  p_quote_id uuid,
  p_expected_revision integer,
  p_draft jsonb
)
returns setof public.quotes
language plpgsql
security invoker
set search_path = ''
as $$
declare
  saved_quote public.quotes;
  section_data record;
  saved_section_id uuid;
  subtotal_amount numeric := 0;
  section_subtotal numeric;
  applied_discount numeric;
  draft_title text := btrim(p_draft->>'title');
  discount_rate numeric := coalesce((p_draft->>'discount_percent')::numeric, 0);
  tax_rate numeric := coalesce((p_draft->>'tax_percent')::numeric, 0);
begin
  if jsonb_typeof(p_draft->'sections') is distinct from 'array' then
    raise exception 'Se requiere una lista de capítulos.' using errcode = '22023';
  end if;

  if not (discount_rate between 0 and 100 and tax_rate between 0 and 100) then
    raise exception 'El descuento y el impuesto deben estar entre 0 y 100.' using errcode = '22023';
  end if;

  if p_expected_revision is null then
    insert into public.quotes (
      id, tenant_id, lead_id, title, client_name, client_email, client_phone,
      site_address, discount_percent, tax_percent
    )
    select
      p_quote_id, lead.tenant_id, lead.id, draft_title, lead.nombre, lead.email, lead.telefono,
      lead.direccion, discount_rate, tax_rate
    from public.leads lead
    where lead.id = p_lead_id and lead.tenant_id = p_tenant_id
    on conflict (id) do nothing
    returning * into saved_quote;
  else
    update public.quotes as quote
    set title = draft_title,
        discount_percent = discount_rate,
        tax_percent = tax_rate,
        revision = quote.revision + 1,
        updated_at = now()
    where quote.id = p_quote_id
      and quote.tenant_id = p_tenant_id
      and quote.lead_id = p_lead_id
      and quote.status = 'draft'
      and quote.revision = p_expected_revision
    returning * into saved_quote;
  end if;

  if saved_quote.id is null then
    raise exception 'No se pudo guardar el borrador. Recarga la ficha y vuelve a intentarlo.'
      using errcode = 'P0001';
  end if;

  delete from public.quote_sections where quote_id = saved_quote.id;

  for section_data in
    select value, ordinality from jsonb_array_elements(p_draft->'sections') with ordinality
  loop
    if jsonb_typeof(section_data.value->'items') is distinct from 'array' then
      raise exception 'Cada capítulo requiere una lista de partidas.' using errcode = '22023';
    end if;

    insert into public.quote_sections (quote_id, title, position)
    values (saved_quote.id, btrim(section_data.value->>'title'), section_data.ordinality)
    returning id into saved_section_id;

    with inserted_items as (
      insert into public.quote_items (section_id, description, unit, quantity, unit_price, position)
      select
        saved_section_id, btrim(item.value->>'description'), btrim(item.value->>'unit'),
        (item.value->>'quantity')::numeric, (item.value->>'unit_price')::numeric, item.ordinality
      from jsonb_array_elements(section_data.value->'items') with ordinality as item
      returning line_total
    )
    select coalesce(sum(line_total), 0) into section_subtotal from inserted_items;

    subtotal_amount := subtotal_amount + section_subtotal;
  end loop;

  applied_discount := round(subtotal_amount * saved_quote.discount_percent / 100, 2);

  update public.quotes as quote
  set subtotal = subtotal_amount,
      discount_amount = applied_discount,
      tax_amount = round((subtotal_amount - applied_discount) * saved_quote.tax_percent / 100, 2)
  where quote.id = saved_quote.id
  returning * into saved_quote;

  return next saved_quote;
end;
$$;

revoke all on function public.save_quote_draft(uuid, uuid, uuid, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_quote_draft(uuid, uuid, uuid, integer, jsonb)
  to service_role;
