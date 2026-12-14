create or replace function public.employee_weekly_hours(p_location_id uuid)
returns table (employee_id uuid, total_seconds numeric)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with week_bounds as (
    select
      date_trunc('week', now() at time zone 'Europe/Madrid')
        at time zone 'Europe/Madrid' as week_start,
      (date_trunc('week', now() at time zone 'Europe/Madrid') + interval '1 week')
        at time zone 'Europe/Madrid' as week_end
  )
  select
    profile.id,
    coalesce(
      sum(
        greatest(
          0,
          extract(
            epoch from (
              least(coalesce(entry.clock_out, now()), bounds.week_end)
              - greatest(entry.clock_in, bounds.week_start)
            )
          )
        )
      ),
      0
    )::numeric as total_seconds
  from public.profiles as profile
  cross join week_bounds as bounds
  left join public.employee_time_entries as entry
    on entry.employee_id = profile.id
   and entry.location_id = p_location_id
   and entry.clock_in >= profile.created_at
   and entry.clock_in < bounds.week_end
   and coalesce(entry.clock_out, now()) > bounds.week_start
   and (entry.clock_in >= bounds.week_start or entry.clock_out is not null)
  where profile.role = 'employee'
    and profile.location_id = p_location_id
  group by profile.id;
$$;
