alter table public.quotes
  add column estimated_material_cost numeric(11,2) check (estimated_material_cost between 0 and 999999999.99),
  add column estimated_labor_cost numeric(11,2) check (estimated_labor_cost between 0 and 999999999.99),
  add column estimated_other_cost numeric(11,2) check (estimated_other_cost between 0 and 999999999.99),
  add column contingency_percent numeric(5,2) not null default 0 check (contingency_percent between 0 and 100),
  add column target_margin_percent numeric(5,2) check (target_margin_percent >= 0 and target_margin_percent < 100);

create or replace function public.save_quote_draft(
  p_tenant_id uuid, p_lead_id uuid, p_quote_id uuid, p_expected_revision integer, p_draft jsonb
)
returns setof public.quotes
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved_quote public.quotes;
  estimate jsonb := p_draft->'estimate';
begin
  perform 1 from public.leads
  where id = p_lead_id and tenant_id = p_tenant_id and estado is distinct from 'cerrado'
  for update;

  if not found then
    raise exception 'La oportunidad está cerrada o no está disponible.' using errcode = 'P0001';
  end if;

  select * into strict saved_quote from public.save_quote_draft_contents(
    p_tenant_id, p_lead_id, p_quote_id, p_expected_revision, p_draft
  );

  if p_draft ? 'estimate' then
    if jsonb_typeof(estimate) is distinct from 'object' then
      raise exception 'La estimación del presupuesto no es válida.' using errcode = '22023';
    end if;

    update public.quotes set
      estimated_material_cost = (estimate->>'estimated_material_cost')::numeric,
      estimated_labor_cost = (estimate->>'estimated_labor_cost')::numeric,
      estimated_other_cost = (estimate->>'estimated_other_cost')::numeric,
      contingency_percent = coalesce((estimate->>'contingency_percent')::numeric, 0),
      target_margin_percent = (estimate->>'target_margin_percent')::numeric
    where id = saved_quote.id
    returning * into saved_quote;
  end if;

  return next saved_quote;
end;
$$;
