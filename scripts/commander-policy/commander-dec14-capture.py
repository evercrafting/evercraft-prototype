"""Capture the reviewed official Commander evidence from the scheduled observer.
No publication authority or credentials. Unknown semantic updates fail closed.
"""
import argparse
from pathlib import Path
from urllib.request import build_opener, Request, HTTPRedirectHandler
from urllib.error import HTTPError, URLError
import importlib.util
import json
import time

# Reuse the reviewed parser (hyphenated filename).
spec=importlib.util.spec_from_file_location("commander_evidence",Path(__file__).with_name("commander-dec14-evidence.py"))
evidence=importlib.util.module_from_spec(spec)
spec.loader.exec_module(evidence)

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*_,**__):
        raise ValueError("Unexpected official-source redirect")

def capture(output,reviewed,identity_dir,catalog):
    output.mkdir(parents=True,exist_ok=True)
    opener=build_opener(NoRedirect)
    for key,(path,_) in evidence.SOURCES.items():
        url=evidence.BASE+path
        request=Request(url,headers={"User-Agent":"EverCraftRulesObserver/1.0","Accept":"text/html","Cache-Control":"no-cache"})
        for attempt in range(2):
            try:
                with opener.open(request,timeout=12) as response:
                    if response.status!=200 or response.geturl()!=url or response.headers.get_content_type()!="text/html":
                        raise ValueError("Unexpected official-source response")
                    body=response.read(2*1024*1024+1)
                if not body or len(body)>2*1024*1024:
                    raise ValueError("Official source size outside bound")
                (output/(key+".html")).write_bytes(body)
                break
            except HTTPError as error:
                if attempt or error.code not in {500,502,503,504} or error.headers.get("Retry-After"):
                    raise
            except (TimeoutError,URLError):
                if attempt:raise
            time.sleep(2)
    result=evidence.reconcile(output,identity_dir,catalog,reviewed)
    (output/"commander-observation.json").write_text(json.dumps(result,indent=2)+"\n")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    for name in ("output","reviewed","identities","catalog"):
        parser.add_argument(name,type=Path)
    args=parser.parse_args()
    capture(args.output,args.reviewed,args.identities,args.catalog)
