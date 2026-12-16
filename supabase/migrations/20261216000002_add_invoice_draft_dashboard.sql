create function public.list_invoice_draft_dashboard(
  p_tenant_id uuid,
  p_search text default '',
  p_origin text default 'todos',
  p_review text default 'todos',
  p_oldest_first boolean default false,
  p_offset integer default 0,
  p_limit integer default 25
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with options as (
    select translate(lower(btrim(left(p_search, 160))), 'áéíóúü', 'aeiouu') as needle
  ),
  matched as (
    select
      invoice.id,
      invoice.draft->>'title' as title,
      invoice.draft->>'clientName' as client_name,
      case source.kind
        when 'obra' then invoice.draft#>>'{origin,project,label}'
        when 'presupuesto' then invoice.draft#>>'{origin,quote,label}'
      end as source_name,
      source.kind as origin_kind,
      invoice.total_cents::text as total_cents,
      invoice.updated_at,
      (
        nullif(btrim(business.nombre_legal), '') is not null
        and nullif(btrim(business.direccion), '') is not null
        and nullif(btrim(business.codigo_postal), '') is not null
        and nullif(btrim(business.ciudad), '') is not null
        and coalesce(regexp_replace(upper(business.nif), '[[:space:]-]', '', 'g'), '')
          ~ '^(?:[0-9]{8}[A-Z]|[XYZKLM][0-9]{7}[A-Z]|[ABCDEFGHJNPQRSUVW][0-9]{7}[0-9A-J])$'
        and nullif(btrim(invoice.draft->>'clientName'), '') is not null
        and nullif(btrim(invoice.draft->>'clientAddress'), '') is not null
        and nullif(btrim(invoice.draft->>'operationDate'), '') is not null
        and coalesce(regexp_replace(upper(invoice.draft->>'clientTaxId'), '[[:space:]-]', '', 'g'), '')
          ~ '^(?:[0-9]{8}[A-Z]|[XYZKLM][0-9]{7}[A-Z]|[ABCDEFGHJNPQRSUVW][0-9]{7}[0-9A-J])$'
        and case when jsonb_typeof(invoice.draft->'lines') = 'array'
          then jsonb_array_length(invoice.draft->'lines') > 0 else false end
      ) as ready
    from public.invoice_drafts invoice
    join public.tenants business on business.id = invoice.tenant_id
    cross join options
    cross join lateral (
      select case invoice.draft#>>'{origin,kind}'
        when 'obra' then 'obra'
        when 'presupuesto' then 'presupuesto'
        else 'manual'
      end as kind
    ) source
    where invoice.tenant_id = p_tenant_id
      and (p_origin = 'todos' or p_origin = source.kind)
      and (
        options.needle = ''
        or strpos(translate(lower(concat_ws(' ', invoice.draft->>'title', invoice.draft->>'clientName',
          invoice.draft#>>'{origin,project,label}', invoice.draft#>>'{origin,quote,label}')), 'áéíóúü', 'aeiouu'), options.needle) > 0
        or exists (
          select 1
          from jsonb_array_elements(case when jsonb_typeof(invoice.draft->'lines') = 'array'
            then invoice.draft->'lines' else '[]'::jsonb end) concept
          where strpos(translate(lower(concept->>'description'), 'áéíóúü', 'aeiouu'), options.needle) > 0
        )
      )
  ),
  filtered as (
    select * from matched
    where p_review = 'todos'
      or (p_review = 'por-completar' and not ready)
      or (p_review = 'listos' and ready)
  ),
  page as (
    select * from filtered
    order by case when p_oldest_first then updated_at end asc,
      case when not p_oldest_first then updated_at end desc, id
    offset greatest(p_offset, 0)
    limit least(greatest(p_limit, 1), 100)
  )
  select jsonb_build_object(
    'drafts', (select coalesce(jsonb_agg(to_jsonb(page) order by
      case when p_oldest_first then updated_at end asc,
      case when not p_oldest_first then updated_at end desc, id), '[]'::jsonb) from page),
    'count', (select count(*) from filtered),
    'all', (select count(*) from matched),
    'pending', (select count(*) from matched where not ready),
    'ready', (select count(*) from matched where ready)
  );
$$;

revoke all on function public.list_invoice_draft_dashboard(uuid, text, text, text, boolean, integer, integer)
  from public, anon, authenticated;
grant execute on function public.list_invoice_draft_dashboard(uuid, text, text, text, boolean, integer, integer)
  to authenticated;
