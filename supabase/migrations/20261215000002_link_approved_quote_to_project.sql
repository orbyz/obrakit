create unique index quotes_tenant_id_id_unique_idx
  on public.quotes (tenant_id, id);

alter table public.projects
  add column approved_quote_id uuid,
  add constraint projects_approved_quote_fkey
    foreign key (tenant_id, approved_quote_id) references public.quotes (tenant_id, id);

create unique index projects_approved_quote_unique_idx
  on public.projects (approved_quote_id)
  where approved_quote_id is not null;

create function public.link_project_approved_quote()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  approved_quote public.quotes;
begin
  if new.lead_id is not null then
    select * into approved_quote from public.quotes
    where tenant_id = new.tenant_id and lead_id = new.lead_id and status = 'accepted';
  end if;

  if new.approved_quote_id is not null and new.approved_quote_id is distinct from approved_quote.id then
    raise exception 'El presupuesto aprobado no pertenece a esta oportunidad.' using errcode = 'P0001';
  end if;

  if approved_quote.id is not null then
    new.approved_quote_id := approved_quote.id;
    new.approved_budget := approved_quote.subtotal - approved_quote.discount_amount;
    new.address := approved_quote.site_address;
  end if;

  return new;
end;
$$;

create trigger link_project_approved_quote
  before insert on public.projects
  for each row execute function public.link_project_approved_quote();

create function public.guard_project_approved_quote()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.approved_quote_id is distinct from old.approved_quote_id then
    raise exception 'El presupuesto aprobado de la obra queda vinculado desde su creación.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger guard_project_approved_quote
  before update of approved_quote_id on public.projects
  for each row execute function public.guard_project_approved_quote();
