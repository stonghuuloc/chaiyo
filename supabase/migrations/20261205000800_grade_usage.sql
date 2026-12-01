create table public.grade_usage (
	learner_id uuid not null references auth.users on delete cascade,
	day date not null,
	n int not null default 0,
	primary key (learner_id, day)
);

alter table public.grade_usage enable row level security;
revoke all on public.grade_usage from anon, authenticated;

create function public.grade_take(p_learner uuid, p_cap int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
	insert into public.grade_usage (learner_id, day, n)
	values (p_learner, (now() at time zone 'Asia/Ho_Chi_Minh')::date, 1)
	on conflict (learner_id, day) do update set n = public.grade_usage.n + 1
	returning n into v_n;
	return v_n <= p_cap;
end $$;

revoke execute on function public.grade_take(uuid, int) from public, anon, authenticated;
grant execute on function public.grade_take(uuid, int) to service_role;
