import { contributionHandler } from "./handler.mjs";

const url = Deno.env.get("SUPABASE_URL");
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const origin = Deno.env.get("EVERCRAFT_CONTRIBUTION_ORIGIN") || "https://evercrafting.github.io";
// EverCraft runs at both its original address and joinevercraft.com; each origin gets the same exact-origin handler.
const origins = [...new Set([origin, "https://joinevercraft.com"])];

const record = async (report) => {
    if (!url || !service) return false;
    const response = await fetch(url+"/rest/v1/rpc/record_score_pilot_contribution",{
      method:"POST",
      headers:{Authorization:"Bearer "+service,apikey:service,"Content-Type":"application/json"},
      body:JSON.stringify({
        p_plan:report.plan,p_outcome:report.outcome,p_score_band:report.scoreBand,
      }),
    });
    return response.ok && await response.json() === true;
};
const handlers = new Map(origins.map((o) => [o, contributionHandler({ origin: o, record })]));
const fallback = handlers.get(origin);

Deno.serve((request) => (handlers.get(request.headers.get("Origin")) || fallback)(request));
