const plans = new Set(["tokens","aristocrats","combat","spells","lands","enchantments","artifacts","graveyard","other","unclear"]);
const analysisOutcomes = new Set(["complete","incomplete"]);
const scanOutcomes = new Set(["matched","reviewed","needs-search"]);
const allowedKeys = new Set(["event","plan","outcome","scoreBand"]);

function validReport(report) {
  if (!report || typeof report!=="object" || Array.isArray(report)) return false;
  const keys = Object.keys(report);
  if (keys.length!==allowedKeys.size || !keys.every(key=>allowedKeys.has(key))) return false;
  if (report.event==="deck-analysis") {
    return plans.has(report.plan) && analysisOutcomes.has(report.outcome) &&
      Number.isInteger(report.scoreBand) && report.scoreBand>=0 && report.scoreBand<=10;
  }
  return report.event==="card-scan" && report.plan==="none" && scanOutcomes.has(report.outcome) && report.scoreBand===-1;
}

async function parseReport(request) {
  if (!request.body) return null;
  const input=request.body.getReader();
  const decoder=new TextDecoder();
  let bytes=0,text="";
  while (true) {
    const {done,value}=await input.read();
    if (done) break;
    bytes+=value.byteLength;
    if (bytes>384) {await input.cancel();return null}
    text+=decoder.decode(value,{stream:true});
  }
  try {return JSON.parse(text+decoder.decode())} catch {return null}
}

export function contributionHandler({origin,record}) {
  return async request => {
    if (request.headers.get("Origin")!==origin) return new Response(null,{status:403});
    const headers={
      "Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"apikey, content-type",
      "Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Vary":"Origin",
    };
    if (request.method==="OPTIONS") return new Response(null,{status:204,headers});
    if (request.method!=="POST") return new Response(null,{status:405,headers});
    if (request.headers.get("Content-Type")?.split(";")[0]!=="application/json") {
      return new Response(null,{status:415,headers});
    }
    const report=await parseReport(request).catch(()=>null);
    if (!validReport(report)) return new Response(null,{status:400,headers});
    const ok=await record(report).catch(()=>false);
    return new Response(null,{status:ok?204:503,headers});
  };
}
