import {validRoleSample} from "./role-evidence.mjs";
export function stageRoleHandler({origin,record}) {
  return async request => {
    if(request.headers.get("Origin")!==origin)return new Response(null,{status:403});
    const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS",
      "Access-Control-Allow-Headers":"apikey, content-type","Cache-Control":"no-store","Vary":"Origin"};
    const reply=status=>new Response(null,{status,headers});
    if(request.method==="OPTIONS")return reply(204);
    if(request.method!=="POST")return reply(405);
    if(request.headers.has("Cookie")||request.headers.has("Authorization"))return reply(400);
    if(request.headers.get("Sec-GPC")==="1")return reply(204);
    if(request.headers.get("Content-Type")?.split(";")[0]!=="application/json")return reply(415);
    if(!request.body)return reply(400);
    try {
      const reader=request.body.getReader(), decode=new TextDecoder(); let bytes=0,body="";
      for (;;) {
        const {done,value}=await reader.read();
        if(done)break;
        bytes+=value.byteLength;
        if(bytes>256){await reader.cancel();return reply(413);}
        body+=decode.decode(value,{stream:true});
      }
      let row;
      try {row=JSON.parse(body+decode.decode());} catch {return reply(400);}
      if(!validRoleSample(row))return reply(400);
      return reply(await record({card:row.card,plan:row.plan,role:row.role,model:row.model})===true?204:429);
    } catch {return reply(503);}
  };
}
