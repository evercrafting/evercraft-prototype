-- Run in the private project. Return broad daily cohorts with at least ten contributions.
select day, event, plan, outcome, sum(total) as contributions
from public.analysis_contribution_totals
where day >= (now() at time zone 'utc')::date - 7
group by day, event, plan, outcome
having sum(total) >= 10
order by day desc, event, contributions desc;
