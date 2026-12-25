"""Monthly Wikipedia readership for everyone in js/content.js, written to js/vitals.js. Run it monthly.
Slow on purpose: it asks for one article at a time and waits as long as Wikimedia tells it to."""
import json, os, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = sys.argv[1] if len(sys.argv) > 1 else None      # a folder of <title>.json files already fetched
C = json.loads(subprocess.check_output(['node', '-e', 'console.log(JSON.stringify(require(process.argv[1])))', ROOT + '/js/content.js']))
NOW = time.strftime('%Y%m'); out = {}
def fetch(t):
    u = f"https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/{urllib.parse.quote(t.replace(' ', '_'), safe='')}/monthly/2015070100/{NOW}0100"
    for _ in range(12):
        try: return {i['timestamp'][:6]: i['views'] for i in json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'the-obitual/1.0'}), timeout=30))['items']}
        except urllib.error.HTTPError as e:
            if e.code != 429: return None
            time.sleep(int(e.headers.get('Retry-After') or 20) + 1)
def one(t):
    f = CACHE and f'{CACHE}/{t}.json'
    d = json.load(open(f)) if f and os.path.exists(f) else None if CACHE else fetch(t)
    if not d: print('no record:', t)
    return d or {}
# an article that was renamed is written 'Now|Before|Before that', and its readers are added together
for key in [x['data'] for k in ('OBITS', 'WARD', 'BACK') for x in C[k] if x.get('data')]:
    d = {}
    for t in key.split('|'):
        for m, v in one(t).items(): d[m] = d.get(m, 0) + v
    if not d: continue
    months = [m for m in sorted(d) if m < NOW]              # whole months only
    out[key] = {'from': months[0], 'v': [d[m] for m in months]}
open(ROOT + '/js/vitals.js', 'w').write('const VITALS = ' + json.dumps(out, separators=(',', ':')).replace('},', '},\n') + ';\n')
print(len(out), 'records')
