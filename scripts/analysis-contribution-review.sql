-- Private review only. Do not expose individual days or cells with fewer than ten contributions.
select plan, score_band, outcome, sum(total) as contributions
from public.score_pilot_totals
where day >= (now() at time zone 'utc')::date - 6
group by plan, score_band, outcome
having sum(total) >= 10
order by plan, score_band, outcome;
