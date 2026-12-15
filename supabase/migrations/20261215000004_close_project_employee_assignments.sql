create function public.close_project_employee_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  closure_date date := coalesce(
    case when new.status = 'completed' then new.actual_end_date end,
    (statement_timestamp() at time zone 'UTC')::date
  );
begin
  update public.employee_assignments as assignment
  set status = case
        when new.status = 'completed' and assignment.status in ('active', 'paused')
          then 'finished'
        else 'cancelled'
      end,
      end_date = greatest(
        assignment.start_date,
        least(coalesce(assignment.end_date, closure_date), closure_date)
      ),
      updated_at = statement_timestamp()
  where assignment.tenant_id = new.tenant_id
    and assignment.project_id = new.id
    and assignment.status in ('planned', 'active', 'paused');

  return new;
end;
$$;

create trigger close_project_employee_assignments
  after update of status on public.projects
  for each row
  when (old.status is distinct from new.status and new.status in ('completed', 'cancelled'))
  execute function public.close_project_employee_assignments();

create function public.validate_employee_assignment_project()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  project_status text;
begin
  if tg_op = 'UPDATE' then
    -- Closing an existing assignment does not need to lock its project.
    if new.status in ('finished', 'cancelled')
      and new.tenant_id = old.tenant_id
      and new.project_id = old.project_id
      and new.employee_id = old.employee_id then
      return new;
    end if;
  end if;

  -- Serialize with project closure. An update may already hold an assignment
  -- row lock, so do not wait on a project transaction that may need that row.
  select project.status into project_status
  from public.projects as project
  where project.id = new.project_id and project.tenant_id = new.tenant_id
  for share nowait;

  if not found or not exists (
    select 1 from public.employees as employee
    where employee.id = new.employee_id and employee.tenant_id = new.tenant_id
  ) then
    raise exception using errcode = 'P2002', message = 'Assignment references must belong to the same tenant';
  end if;

  if project_status in ('completed', 'cancelled') then
    raise exception using errcode = 'P2001', message = 'Cannot open or create an assignment on a closed project';
  end if;

  return new;
end;
$$;

create trigger validate_employee_assignment_project
  before insert or update of tenant_id, project_id, employee_id, status
  on public.employee_assignments
  for each row
  execute function public.validate_employee_assignment_project();

revoke execute on function public.close_project_employee_assignments() from public, anon, authenticated;
revoke execute on function public.validate_employee_assignment_project() from public, anon, authenticated;
