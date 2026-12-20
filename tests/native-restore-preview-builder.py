#!/usr/bin/env python3
"""Build a staging-only, empty-library native restore package from verified immutable bytes."""
import base64, hashlib, json, re, shutil, sys, zipfile
from pathlib import Path
src, out, zip_path = map(Path, sys.argv[1:4])
runtime=sys.argv[4]
assert re.fullmatch(r"[a-f0-9]{40}",runtime)
source_worker=(src/"sw.js").read_text()
def integrity(path):return "sha256-"+base64.b64encode(hashlib.sha256(path.read_bytes()).digest()).decode()
def shell_path(asset):
    path=asset.split("?",1)[0]
    return "index.html" if path=="./" else path
shell={shell_path(p) for p in re.findall(r"\x27([^\x27]+)\x27",source_worker.split("const SHELL=[",1)[1].split("];",1)[0])}
source_pins=json.loads(source_worker.split("const SHELL_INTEGRITY = ",1)[1].split("};",1)[0]+"}")
for asset,digest in source_pins.items():
    assert integrity(src/shell_path(asset))==digest,asset
omitted={}
if out.exists() or zip_path.exists(): raise SystemExit("use an empty preview destination")
out.mkdir()
public_dirs={"brand","data","fonts","img","installed-social","invite","join","mana","monitor","move","score-lab","vendor"}
root_ext={".html",".js",".mjs",".css",".json",".bin",".png",".webmanifest",".txt"}
skip_root={"owner-release-check.html","social-preview.html","social-preview.js","account-social-callback.html"}
for path in sorted(src.rglob("*")):
    if not path.is_file(): continue
    rel=path.relative_to(src)
    if len(rel.parts)==1 and path.suffix in root_ext and path.name not in skip_root or rel.parts[0] in public_dirs:
        if rel.parts[0]=="img" and str(rel) not in shell and path.suffix.lower() in {".webp",".jpg",".jpeg",".png",".gif",".mp4",".avif"} and path.stat().st_size>65000:
            omitted[str(rel)]=hashlib.sha256(path.read_bytes()).hexdigest();continue
        target=out/rel
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(path,target)
fixture=next(row for row in json.loads((src/"tests/fixtures/viewer-printings.json").read_text()) if row["name"]=="Sol Ring")
assert fixture["id"]=="1abcafa9-0f27-482f-95a9-24520f0106b8" and fixture["set"]=="fic" and fixture["collector_number"]=="359"
face="22345678-1234-1234-1234-123456789012"
art="https://cards.scryfall.io/art_crop/back/2/2/"+face+".jpg"
payload={"format":"evercraft-browser-backup","version":1,"data":{"cards":{},"decks":{
 "unsupported":{"name":"Do not import","cmd":[],"cards":{"plains":1}},
 "old":{"name":"Private restore fixture","cmd":["gandalf-the-white"],"cards":{"gandalf-the-white":1,"sol-ring":1,"plains":30},
 "pr":{"sol-ring":{"id":fixture["id"],"set":fixture["set"],"cn":fixture["collector_number"],"finish":"foil"}},
 "cover":{"s":"sol-ring","printingId":face,"art":art,"col":"#121212"},"notes":[]}}}}
(out/"test-only-restore.json").write_text(json.dumps(payload,sort_keys=True)+"\n")
policy="default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; manifest-src 'self'; media-src 'self' blob: data:; frame-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'"
bootstrap="""<script>
(() => {
const host=location.hostname;
const isolated=host==="evercraft-restore-qa-301.pages.dev"||host.endsWith(".evercraft-restore-qa-301.pages.dev")||["127.0.0.1","localhost","[::1]"].includes(host);
if (!isolated) { window.stop(); location.replace("about:blank"); throw Error("Native QA origin required"); }
window.__EC5_NATIVE_QA=true;
window.__EC5_LOCAL_DECK_MODE=true;
localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
if (!localStorage.ec5) localStorage.ec5=JSON.stringify({session:{name:"Synthetic backup restore"},decks:{}});
const original=window.fetch.bind(window), fixture=FIXTURE_JSON;
window.fetch=async (input, init) => {
 const request=new Request(input,init);
 const url=new URL(request.url);
 if (url.origin==="https://api.scryfall.com"&&url.pathname==="/cards/collection"&&request.method==="POST") {
  const body=await request.json();
  if(!Array.isArray(body?.identifiers)||body.identifiers.length>20)throw Error("Native QA fixture request refused");
  return Response.json({data:body.identifiers.some(x=>x.id===fixture.id||x.set===fixture.set&&String(x.collector_number)===fixture.collector_number)?[fixture]:[]});
 }
 if(url.origin!==location.origin||!["GET","HEAD"].includes(request.method))throw Error("Native QA external request refused");
 return original(request);
};
})();
</script>""".replace("FIXTURE_JSON",json.dumps(fixture,ensure_ascii=True,separators=(",",":")).replace("<","\\u003c"))
html=out/"index.html"; worker=out/"sw.js"; owner=out/"owner5.js"
h=html.read_text(); w=worker.read_text()
old_index=integrity(html); old_owner=integrity(owner)
version=re.search(r"^var V='([^']+)';",w,re.M).group(1)
assert h.count(version)==1 and w.count(version)==1 and w.count(old_index)==2 and w.count(old_owner)==1
h=h.replace(version,version+"-nativeqa2")
w=w.replace(version,version+"-nativeqa2")
h=re.sub(r'\s*<link rel="(?:preconnect|dns-prefetch)"[^>]*>',"",h)
assert h.count("<head>")==1
h=h.replace("<head>",'<head>\n<meta http-equiv="Content-Security-Policy" content="'+policy+'">\n'+bootstrap,1)
html.write_text(h)
owner.write_text("window.EC5_OWNER={cards:{},oracle:[]};\n")
w=w.replace(old_index,integrity(html)).replace(old_owner,integrity(owner))
worker.write_text(w)
manifest=out/"manifest.webmanifest"
m=json.loads(manifest.read_text());m.update(name="EverCraft Restore QA",short_name="Restore QA");manifest.write_text(json.dumps(m,separators=(",",":"))+"\n")
(out/"_headers").write_text("/*\n  Content-Security-Policy: "+policy+"\n  X-Robots-Tag: noindex, nofollow\n  Referrer-Policy: no-referrer\n  Cache-Control: no-cache\n")
(out/"robots.txt").write_text("User-agent: *\nDisallow: /\n")
(out/"native-qa.html").write_text("""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>EverCraft Restore QA</title><h1>EverCraft Restore QA — test data only</h1><p>Do not sign in or use a real deck backup. This separate origin is an isolated local-only fixture.</p><p><a href="test-only-restore.json" download>Download disposable test backup</a></p><p><a href="./#/settings">Open backup &amp; restore</a></p><p>Use the native Files/Downloads picker, restore Private restore fixture, confirm Sol Ring FIC/359 foil and retry deduplication. Edit the restored synthetic deck, reimport, and verify the edited private copy is preserved.</p>""")
assert (out/"app.js").read_bytes()==(src/"app.js").read_bytes()
assert (out/"styles.css").read_bytes()==(src/"styles.css").read_bytes()
assert integrity(html) in w and integrity(owner) in w
for asset in shell:
    assert (out/asset).is_file(),asset
for asset,digest in json.loads(w.split("const SHELL_INTEGRITY = ",1)[1].split("};",1)[0]+"}").items():
    assert integrity(out/shell_path(asset))==digest,asset
assert (out/"owner5.js").read_text()=="window.EC5_OWNER={cards:{},oracle:[]};\n"
assert not (out/"tests").exists() and not (out/"v2").exists() and not (out/".github").exists()
files={str(x.relative_to(out)):hashlib.sha256(x.read_bytes()).hexdigest() for x in sorted(out.rglob("*")) if x.is_file()}
(out/"native-qa-receipt.json").write_text(json.dumps({"runtime":runtime,"purpose":"isolated-preview-only; not visual/catalog coverage","files":files,"omitted_optional_media":omitted},sort_keys=True)+"\n")
with zipfile.ZipFile(zip_path,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for file in sorted(out.rglob("*")):
        if file.is_file():z.write(file,file.relative_to(out))
assert zip_path.stat().st_size<25*1024*1024,"isolated provider upload limit exceeded"
print(json.dumps({"runtime":runtime,"omitted_optional_media":len(omitted),"package_sha256":hashlib.sha256(zip_path.read_bytes()).hexdigest(),"preview_files":len(files)+1,"app_sha256":files["app.js"],"worker_sha256":files["sw.js"],"index_sha256":files["index.html"],"owner_sha256":files["owner5.js"]},sort_keys=True))
