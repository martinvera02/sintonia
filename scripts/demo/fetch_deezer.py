import json, time, urllib.request, urllib.parse, unicodedata
from concurrent.futures import ThreadPoolExecutor
from clusters import CLUSTERS
def get(url):
    for a in range(4):
        try:
            with urllib.request.urlopen(url, timeout=12) as r: j=json.load(r)
            if isinstance(j,dict) and j.get('error',{}).get('code')==4: time.sleep(1.5*(a+1)); continue
            return j
        except Exception as e: time.sleep(1+a)
    return {}
def norm(s): return ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if unicodedata.category(c)!='Mn')
def artist(name):
    s=get('https://api.deezer.com/search/artist?limit=3&q='+urllib.parse.quote(name))
    cands=s.get('data',[])
    hit=next((c for c in cands if norm(c['name'])==norm(name)), cands[0] if cands else None)
    if not hit: return name, None
    top=get(f"https://api.deezer.com/artist/{hit['id']}/top?limit=6").get('data',[])
    tracks=[{'id':t['id'],'title':t['title_short'] or t['title'],'artist':hit['name'],'cover':t.get('album',{}).get('cover_medium'),'preview':bool(t.get('preview'))} for t in top]
    return name, {'name':hit['name'],'fans':hit.get('nb_fan'),'tracks':tracks}
names=sorted({a for v in CLUSTERS.values() for a in v})
out={}
with ThreadPoolExecutor(4) as ex:
    for n,res in ex.map(artist, names):
        out[n]=res; time.sleep(0.05)
json.dump(out, open('deezer.json','w'), ensure_ascii=False, indent=1)
miss=[n for n,v in out.items() if not v or not v['tracks']]
print('artistas', len(out), 'sin datos', miss)
print('canciones', sum(len(v['tracks']) for v in out.values() if v), 'con preview', sum(t['preview'] for v in out.values() if v for t in v['tracks']))
for n in ['Masayoshi Takanaka','Los Chichos','Fred again..','Platero y Tu','Lola Indigo']:
    v=out.get(n); print(n,'→',v and v['name'], v and [t['title'] for t in v['tracks'][:3]])
