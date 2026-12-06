import {stageRoleHandler} from "./intake.mjs";
const backend=Deno.env.get("SUPABASE_URL"), secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const expected="__QA_PROJECT_URL__";
Deno.serve(stageRoleHandler({origin:"https://evercrafting.github.io",async record(row) {
  if(backend!==expected || !secret)return false;
  const r=await fetch(backend+"/rest/v1/rpc/record_score_role_stage",{
    method:"POST",redirect:"error",headers:{"Content-Type":"application/json",apikey:secret,Authorization:"Bearer "+secret},
    body:JSON.stringify({p_card:row.card,p_model:row.model,p_plan:row.plan,p_role:row.role}),
  });
  if(!r.ok)throw Error("Staged aggregate write failed");
  return await r.json()===true;
}}));
