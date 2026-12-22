#!/usr/bin/env python3
"""Compare a newly built static tree with retained provider archive; no extraction."""
import argparse,hashlib,pathlib,tarfile,zipfile
MAX=512*1024*1024

def digest_tree(root):
    root=pathlib.Path(root)
    if not root.is_dir(): raise ValueError('rebuilt site missing')
    result={}
    for p in root.rglob('*'):
        if p.is_symlink(): raise ValueError('rebuilt site contains symlink')
        if p.is_file():
            with p.open('rb') as f: result[p.relative_to(root).as_posix()]=hashlib.file_digest(f,'sha256').hexdigest()
        elif not p.is_dir(): raise ValueError('rebuilt site contains nonregular path')
    return result

def digest_archive(path,tar_sha):
    result={};seen=set()
    with zipfile.ZipFile(path) as z:
        info=z.infolist()
        if len(info)!=1 or info[0].filename!='artifact.tar' or not 0<info[0].file_size<=MAX: raise ValueError('invalid archived payload')
        with z.open(info[0]) as f:
            if hashlib.file_digest(f,'sha256').hexdigest()!=tar_sha: raise ValueError('exact provider tar mismatch')
        with z.open(info[0]) as f,tarfile.open(fileobj=f,mode='r|*') as t:
            total=0
            for item in t:
                n=item.name
                if n.startswith('./'): n=n[2:]
                if item.isdir(): n=n.rstrip('/')
                if item.isdir() and n in ('','.'): continue
                if not n or n.startswith('/') or '\\' in n or any(x in ('','.','..') for x in n.split('/')) or n in seen:
                    raise ValueError('invalid or duplicate archive path')
                seen.add(n)
                if item.isdir(): continue
                if not item.isreg(): raise ValueError('nonregular archive member')
                total+=item.size
                if total>MAX: raise ValueError('archive payload too large')
                result[n]=hashlib.file_digest(t.extractfile(item),'sha256').hexdigest()
    return result

def compare(path,tar_sha,root):
    old=digest_archive(path,tar_sha);new=digest_tree(root)
    missing=sorted(old.keys()-new.keys());extra=sorted(new.keys()-old.keys())
    changed=sorted(k for k in old.keys()&new.keys() if old[k]!=new[k])
    print(f'Original files={len(old)} rebuilt files={len(new)} missing={len(missing)} extra={len(extra)} differing={len(changed)}')
    for label,items in [('missing',missing),('extra',extra),('differing',changed)]:
        for item in items[:20]: print(label,item)
    if missing or extra or changed: raise ValueError('rebuilt provider bytes differ from retained publication')
    if not old: raise ValueError('empty archive cannot be verified')
    print('PASS every retained provider file and exact byte digest matches rebuilt site')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('archive');p.add_argument('tar_sha');p.add_argument('rebuilt')
    a=p.parse_args();compare(a.archive,a.tar_sha,a.rebuilt)
