import { contributionHandler } from "./handler.mjs";

const url = Deno.env.get("SUPABASE_URL");
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const origin = Deno.env.get("EVERCRAFT_CONTRIBUTION_ORIGIN") || "https://evercrafting.github.io";

Deno.serve(contributionHandler({
  origin,
  async record(report) {
    if (!url || !service) return false;
    const response = await fetch(url+"/rest/v1/rpc/record_score_pilot_contribution",{
      method:"POST",
      headers:{Authorization:"Bearer "+service,apikey:service,"Content-Type":"application/json"},
      body:JSON.stringify({
        p_plan:report.plan,p_outcome:report.outcome,p_score_band:report.scoreBand,
      }),
    });
    return response.ok && await response.json() === true;
  },
}));
