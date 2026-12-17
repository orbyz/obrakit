-- Apply ONLY after every published instance uses public.write_employee.
begin;

select obrakit_security.remove_table_access('public.employees', 'service_role');
grant select on public.employees to service_role;

-- The function owner retains the DML needed for the narrowly scoped RPC.
-- Keep the entitlement trigger as a guard for privileged maintenance writes.
commit;
