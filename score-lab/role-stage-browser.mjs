import {submitStageRole} from "./role-stage-client.mjs";
const loopback=l=>l.protocol==="http:"&&["localhost","127.0.0.1"].includes(l.hostname);
const installed=l=>l.origin==="https://evercrafting.github.io"&&l.pathname==="/evercraft-prototype/";

export function eligibleRoleTransport(location,config) {
  if(typeof config?.key!=="string"||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.key))return false;
  if(loopback(location)) return config.mode==="synthetic-local-qa"&&
    typeof config.url==="string"&&/^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/score-role-stage$/.test(config.url);
  return installed(location)&&config.mode==="hosted-pilot"&&config.url==="https://jagskdnaolgzeqqwstdq.supabase.co/functions/v1/score-role-pilot";
}

export async function observeStageRole({deck,run,oracleCardLookup}) {
  if (!(loopback(location)||installed(location)) ||
      !navigator.locks?.request || !globalThis.crypto?.getRandomValues || navigator.globalPrivacyControl === true) return false;
  try {
    const response = await fetch("./score-role-stage-config.json", {
      cache:"no-store", credentials:"omit", redirect:"error", referrerPolicy:"no-referrer"
    });
    if (!response.ok) return false;
    const config = await response.json();
    if (!eligibleRoleTransport(location,config)) return false;
    const draw = new Uint32Array(1);
    return await navigator.locks.request("evercraft.score-role-stage.v1", () => {
      if (navigator.globalPrivacyControl === true) return false;
      return submitStageRole({deck,run,oracleCardLookup,storage:localStorage,enabled:true,
        randomIndex(size){
          const bound = 2**32 - (2**32 % size);
          do {crypto.getRandomValues(draw);} while (draw[0] >= bound);
          return draw[0] % size;
        },
        send:async row => (await fetch(config.url, {
          method:"POST", mode:"cors", credentials:"omit", redirect:"error",
          referrerPolicy:"no-referrer", cache:"no-store",
          headers:{"Content-Type":"application/json",apikey:config.key}, body:JSON.stringify(row)
        })).status === 204
      });
    });
  } catch { return false; }
}
