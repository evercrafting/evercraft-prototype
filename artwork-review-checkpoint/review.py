import json,sys,subprocess,re,html,collections,concurrent.futures as cf,pathlib,hashlib,io,unicodedata
from html.parser import HTMLParser
from PIL import Image,ImageDraw
sys.path.insert(0,'../prototype/scripts')
import build_commander_artwork as b
urls={'fra': 'https://magic.wizards.com/en/products/reality-fracture/card-image-gallery', 'mbc': 'https://magic.wizards.com/en/products/mystery-booster-commander-edition/card-image-gallery', 'dmu': 'https://magic.wizards.com/en/news/card-image-gallery/dominaria-united', 'one': 'https://magic.wizards.com/en/news/card-image-gallery/phyrexia-all-will-be-one', 'khm': 'https://magic.wizards.com/en/news/card-image-gallery/kaldheim-card-image-gallery', 'mom': 'https://magic.wizards.com/en/news/card-image-gallery/march-of-the-machine', 'neo': 'https://magic.wizards.com/en/news/card-image-gallery/kamigawa-neon-dynasty-card-image-gallery', 'mat': 'https://magic.wizards.com/en/news/card-image-gallery/march-of-the-machine-the-aftermath', 'snc': 'https://magic.wizards.com/en/news/card-image-gallery/streets-of-new-capenna', 'dft': 'https://magic.wizards.com/en/products/aetherdrift/card-image-gallery', 'mkm': 'https://magic.wizards.com/en/products/murders-at-karlov-manor/card-image-gallery', 'ecl': 'https://magic.wizards.com/en/products/lorwyn-eclipsed/card-image-gallery', 'vow': 'https://magic.wizards.com/en/news/card-image-gallery/innistrad-crimson-vow-card-image-gallery', 'j25': 'https://magic.wizards.com/en/products/foundations/card-image-gallery', 'unf': 'https://magic.wizards.com/en/news/card-image-gallery/unfinity', 'frc': 'https://magic.wizards.com/en/products/reality-fracture/card-image-gallery', 'mid': 'https://magic.wizards.com/en/news/card-image-gallery/innistrad-midnight-hunt-card-image-gallery', 'dsk': 'https://magic.wizards.com/en/products/duskmourn-house-of-horror/card-image-gallery', 'nec': 'https://magic.wizards.com/en/news/card-image-gallery/kamigawa-neon-dynasty-commander', 'mh2': 'https://magic.wizards.com/en/news/card-image-gallery/modern-horizons-2-card-image-gallery', 'thb': 'https://magic.wizards.com/en/news/card-image-gallery/theros-beyond-death', 'otj': 'https://magic.wizards.com/en/products/outlaws-of-thunder-junction/card-image-gallery', 'eoe': 'https://magic.wizards.com/en/products/edge-of-eternities/card-image-gallery', 'cmm': 'https://magic.wizards.com/en/products/commander-masters/card-image-gallery', 'iko': 'https://magic.wizards.com/en/news/card-image-gallery/ikoria-lair-behemoths', 'sos': 'https://magic.wizards.com/en/products/secrets-of-strixhaven/card-image-gallery', 'blb': 'https://magic.wizards.com/en/products/bloomburrow/card-image-gallery', 'stx': 'https://magic.wizards.com/en/news/card-image-gallery/strixhaven-school-of-mages-card-image-gallery'}
sets=list(urls)
class Parser(HTMLParser):
 def __init__(self):super().__init__();self.images=[]
 def handle_starttag(self,t,a):
  d=dict(a)
  if t=='img' and d.get('alt') and d.get('src'): self.images.append((d['alt'],d['src']))
def norm(s):return unicodedata.normalize('NFC',html.unescape(s)).casefold().replace('’',"'").strip()
def get_gallery(code):
 u=urls[code];p=pathlib.Path(f'galleries/{code}.html')
 if not p.exists():
  res=subprocess.run(['curl','-fsS','--max-time','35',u,'-o',str(p)],capture_output=True)
  if res.returncode: print('UNAVAILABLE GALLERY',code,flush=True);return code,{},set()
 raw=p.read_text();q=Parser();q.feed(raw)
 names=collections.defaultdict(set)
 for name,url in q.images:names[norm(name)].add(url)
 modern=collections.defaultdict(set)
 for name,cmsid in re.findall(r'(?:^|\n)([^\n"\[\]{}]{2,140}) \[([a-zA-Z0-9]{15,30})\]',raw.replace('\\n','\n')):
  modern[norm(name)].add(cmsid)
 print('GALLERY',code,len(names),len(modern),list(names.items())[-2:],flush=True)
 return code,names,modern
with cf.ThreadPoolExecutor(max_workers=6) as pool: galleries={c:(n,m) for c,n,m in pool.map(get_gallery,sets)}
registry=json.load(open('../third-candidate/data/commander-artwork-rights.json'));existing={(r['oracleId'],r['illustrationId']) for r in registry['reviewedAssets']}
rows=json.load(open('../candidate-rows.json'));chosen=[];seen=set(existing)
for row in sorted(rows,key=lambda r:(sets.index(r['set']) if r['set'] in sets else 100,int(r['collector_number']))):
 c=row['set']
 if c not in sets:continue
 f=b.front(row);name=f.get('name') or row['name'];k=(row['oracle_id'],f['illustration_id'])
 if k in seen:continue
 variant=bool(set(row.get('frame_effects',[]))-{'legendary','enchantment','sunmoondfc','snow'} or row.get('full_art') or row.get('variation') or row.get('border_color')!='black')
 if row.get('border_color') in {'silver','gold'}:continue
 names,modern=galleries[c]
 num=max(len(names.get(norm(name),[])),len(modern.get(norm(name),[])))
 if num<1 or variant and num<2:continue
 if len(chosen)>=250:continue
 # all older gallery source sets must be original named card. Print and gallery corroborate.
 seen.add(k);chosen.append(row)
print('CHOSEN',len(chosen),collections.Counter(r['set'] for r in chosen),flush=True)
pathlib.Path('review-images').mkdir(exist_ok=True)
def curl(url):
 p=subprocess.run(['curl','-fsS','--max-time','30','--retry','1',url],capture_output=True)
 return p.stdout if p.returncode==0 else None
def inspect(row):
 f=b.front(row);uris=f['image_uris'];name=f.get('name') or row['name'];code=row['set'];p=row['id']
 for key in ['art','art_crop']:
  source=uris.get(key)
  if not source:continue
  base=source.partition('?')[0];data=curl(source)
  if not data:continue
  canon=curl(base) if base!=source else data
  if not canon or data!=canon:continue
  try:
   im=Image.open(io.BytesIO(canon));im.load()
   if im.format not in ('WEBP','JPEG') or im.width<200 or im.height<150:continue
  except Exception:continue
  (pathlib.Path('review-images')/(p+('.webp' if im.format=='WEBP' else '.jpg'))).write_bytes(canon)
  return dict(name=name,printing=code+'/'+row['collector_number'],sourcePrintId=p,oracleId=row['oracle_id'],face='front',illustrationId=f['illustration_id'],artist=f['artist'],credit='Art by '+f['artist'],copyright='© Wizards of the Coast LLC',clean=True,sourceUrl=base,sourceRecordUrl='https://api.scryfall.com/cards/'+code+'/'+row['collector_number'],publisherEvidenceUrl=urls[code],approvalEvidenceUrl='https://company.wizards.com/en/legal/fancontentpolicy',scope='documented-first-party-cover',sha256=hashlib.sha256(canon).hexdigest(),contentType='image/webp' if im.format=='WEBP' else 'image/jpeg',width=im.width,height=im.height,commanderSlug=b.slug(name))
 return None
# Rate bounded by six simultaneous image requests, each candidate validates both URLs.
with cf.ThreadPoolExecutor(max_workers=6) as pool:
 verified=[]
 for i,r in enumerate(pool.map(inspect,chosen),1):
  if r:verified.append(r)
  if i%10==0:print('PROGRESS',i,len(verified),flush=True)
json.dump(verified,open('verified-candidates.json','w'),ensure_ascii=False,indent=2)
print('VERIFIED',len(verified),collections.Counter(r['printing'].split('/')[0] for r in verified),flush=True)
for offset in range(0,len(verified),40):
 subset=verified[offset:offset+40];sheet=Image.new('RGB',(960,((len(subset)+5)//6)*140),'white');d=ImageDraw.Draw(sheet)
 for i,r in enumerate(subset):
  p=next(pathlib.Path('review-images').glob(r['sourcePrintId']+'.*'));im=Image.open(p);im.thumbnail((154,110));x=(i%6)*160;y=(i//6)*140;sheet.paste(im,(x+(160-im.width)//2,y));d.text((x+3,y+110),str(i+offset)+' '+r['printing'],fill='black')
 sheet.save(f'review-sheet-{offset//40}.jpg',quality=90)
