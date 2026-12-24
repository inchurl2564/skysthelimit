"""Voices every line in js/plays.js and synthesises every sound, then writes audio/*.js.

Needs: node, ffmpeg, and `pip install kokoro-onnx scipy numpy`
       plus kokoro-v1.0.onnx and voices-v1.0.bin (github.com/thewh1teagle/kokoro-onnx, release model-files-v1.0)
Run:   KOKORO=/folder/with/those/two/files python3 tools/build_audio.py
Voices are cached in $KOKORO/cache, so only changed lines are voiced again.
"""
import base64, hashlib, json, os, subprocess, sys
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR = 24000
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KOKORO = os.environ.get('KOKORO', '.')
CACHE = os.path.join(KOKORO, 'cache')
os.makedirs(CACHE, exist_ok=True)
rng = np.random.default_rng(7)

# ---------- voices ----------
_k = None
def _say(job):
    global _k
    text, voice, speed = job
    path = os.path.join(CACHE, hashlib.sha1(json.dumps(job).encode()).hexdigest() + '.npy')
    if os.path.exists(path):
        return np.load(path)
    if _k is None:
        import onnxruntime as ort
        from kokoro_onnx import Kokoro
        o = ort.SessionOptions(); o.intra_op_num_threads = 1; o.inter_op_num_threads = 1
        s = ort.InferenceSession(os.path.join(KOKORO, 'kokoro-v1.0.onnx'), o, providers=['CPUExecutionProvider'])
        _k = Kokoro.from_session(s, os.path.join(KOKORO, 'voices-v1.0.bin'))
    a, _ = _k.create(text, voice=voice, speed=speed, lang='en-gb' if voice[0] == 'b' else 'en-us')
    a = tidy(np.asarray(a, dtype=np.float32))
    np.save(path, a)
    return a

def tidy(a, target=.085):
    """Trim silence, level to one loudness, soft-limit."""
    w = int(.01 * SR)
    e = np.sqrt(np.convolve(a ** 2, np.ones(w) / w, 'same'))
    on = np.where(e > .012 * max(e.max() / .3, .4))[0]
    if len(on):
        a = a[max(0, on[0] - int(.03 * SR)):on[-1] + int(.09 * SR)]
    e = np.sqrt(np.convolve(a ** 2, np.ones(w) / w, 'same'))
    loud = e[e > e.max() * .15]
    a = a * (target / (np.sqrt((loud ** 2).mean()) + 1e-6))
    a = np.tanh(a * 1.3) / 1.3
    f = int(.01 * SR); a[:f] *= np.linspace(0, 1, f); a[-f:] *= np.linspace(1, 0, f)
    return a.astype(np.float32)

# ---------- a small sound kit ----------
def T(s): return np.arange(int(s * SR)) / SR
def noise(s): return rng.standard_normal(int(s * SR))
def filt(a, kind, f, order=2): return sosfilt(butter(order, f, kind, fs=SR, output='sos'), a)
def band(a, lo, hi): return filt(a, 'band', [lo, hi])
def peak(a, p): return a * (p / (np.abs(a).max() + 1e-9))
def lay(total, parts):
    out = np.zeros(int(total * SR))
    for at, a in parts:
        i = int(at * SR); n = min(len(a), len(out) - i)
        if n > 0: out[i:i + n] += a[:n]
    return out
def pitch(a, r):  # faster and higher together, like a different throat
    return np.interp(np.arange(0, len(a) - 1, r), np.arange(len(a)), a)
def hall(a, s=.9, wet=.35):
    ir = filt(noise(s), 'low', 3800) * np.exp(-T(s) * 6 / s); ir /= np.sqrt((ir ** 2).sum())
    w = fftconvolve(a, ir); d = np.zeros(len(w)); d[:len(a)] = a
    return d + wet * w

def knock(f=170, s=.22, bright=.5):
    t = T(s)
    body = sum(g * np.sin(2 * np.pi * f * m * t) * np.exp(-t * d) for m, g, d in [(1, 1, 26), (2.3, .5, 40), (3.9, .3, 60)])
    return body + bright * band(noise(s), 500, 2500) * np.exp(-t * 90)
def knocks(beats, beat=.29, **k):
    return lay(beats[-1] * beat + .6, [(b * beat, knock(**k) * rng.uniform(.85, 1.05)) for b in beats])
def bell(f, s, parts=((1, 1, 3), (2.0, .4, 5), (2.76, .5, 6), (5.4, .2, 11))):
    t = T(s); return sum(g * np.sin(2 * np.pi * f * m * t) * np.exp(-t * d) for m, g, d in parts)
def honk(s=.34, f=430, up=1.18, rough=.35):
    """A reed (harmonic buzz) with a break in it, through a goose-sized throat."""
    t = T(s); x = t / s
    f0 = f * np.where(x < .3, .74 + .1 * x, up * (1 - .22 * (x - .3) / .7)) * (1 + .012 * np.sin(2 * np.pi * 31 * t))
    ph = 2 * np.pi * np.cumsum(f0) / SR
    src = sum(np.sin(n * ph) / n ** .55 for n in range(1, 15))
    src = src * (1 - rough + rough * np.sin(2 * np.pi * 68 * t)) + .5 * noise(s)
    out = 1.0 * band(src, 850, 1350) + .7 * band(src, 2100, 2900) + .25 * band(src, 350, 600)
    env = np.minimum(1, t / .015) * np.minimum(1, (s - t) / .07) * (.55 + .45 * (x > .28))
    return np.tanh(2.2 * peak(out * env, 1))
def clap():
    s = .045; return band(noise(s), rng.uniform(700, 1100), rng.uniform(1900, 3600)) * np.exp(-T(s) * rng.uniform(70, 130))
def crowd(voices, spread, total, room=1.1):
    parts = []
    for i, v in enumerate(voices):
        for r in (rng.uniform(.9, .98), rng.uniform(1.02, 1.12)):
            parts.append((rng.uniform(0, spread), pitch(v, r) * rng.uniform(.4, 1)))
    return hall(lay(total, parts), room, .6)
def loopable(a, fade=1.5):
    n = int(fade * SR); w = np.linspace(0, 1, n); out = a[:-n].copy()
    out[:n] = a[:n] * np.sqrt(w) + a[-n:] * np.sqrt(1 - w); return out

CROWD = ['af_heart', 'am_adam', 'bf_emma', 'bm_george', 'af_bella', 'am_eric', 'bf_lily', 'bm_lewis', 'am_puck', 'af_nova', 'am_onyx', 'bf_alice']
SHAVE = [0, 1, 1.5, 2, 3]

def make_sfx(voice):
    s = {}
    many = lambda text, sp=1.0: [voice[(text, v, sp)] for v in CROWD]
    g = lambda: knock(620, .16, 1.2) + .6 * knock(230, .16, .3)
    s['gavel'] = hall(lay(.75, [(0, g()), (.27, g())]), .8, .5), .55
    s['groan'] = crowd(many('Oh, no, not again.', .8), .25, 2.4), .3
    s['aye'] = crowd(many('Aye!'), .14, 1.3), .6
    s['surprise'] = crowd(many('Surprise!') , .1, 1.9) * 1.0, .75
    s['honk'] = hall(lay(.9, [(0, honk())]), .7, .35), .6
    s['rival'] = hall(lay(1.1, [(0, honk(.2, 520)), (.26, honk(.4, 560))]), 1.1, .8), .42
    s['speech'] = hall(lay(4.4, [(0, honk(.3, 400)), (.45, honk(.22, 430)), (.75, honk(.42, 390, 1.25)),
                                 (1.6, .8 * honk(.2, 440)), (1.86, .8 * honk(.2, 460)), (2.12, honk(.55, 420, 1.3)),
                                 (3.3, .32 * honk(.5, 330, 1.05))]), .9, .4), .6
    t = T(1.1); creak = np.sin(2 * np.pi * np.cumsum(70 + 60 * np.sin(2.4 * t) + 14 * np.sin(31 * t)) / SR)
    s['door'] = hall(lay(1.5, [(0, .8 * knock(95, .3)), (.12, .35 * band(np.sign(creak) * np.abs(creak) ** .3, 400, 1800) * np.hanning(len(t)))]), .8, .4), .4
    t = T(1.7); hammer = .25 + .75 * np.abs(np.sin(2 * np.pi * 11 * t)) ** .5
    r = sum(a * np.sin(2 * np.pi * f * t) for f, a in ((1180, 1), (1475, .9), (2360, .35), (3190, .25))) * hammer
    s['ring'] = hall(np.concatenate([r * np.minimum(1, t / .01), bell(1180, .9) * .9]), .6, .25), .3
    s['pickup'] = lay(.4, [(0, knock(420, .12, 1.6)), (.09, .6 * knock(610, .1, 1.4)), (.2, .3 * knock(500, .1, 1))]), .35
    s['click'] = lay(.12, [(0, knock(900, .06, 2)), (.05, .5 * knock(1300, .05, 2))]), .16
    t = T(1.3); f0 = np.where(t < .42, 233, 220 * (1 - .17 * np.clip((t - .5) / .6, 0, 1))) * (1 + .008 * np.sin(2 * np.pi * 5.5 * t) * (t > .6))
    ph = 2 * np.pi * np.cumsum(f0) / SR; env = np.where(t < .4, np.minimum(1, t / .05), np.minimum(1, np.maximum(0, t - .47) / .06)) * np.minimum(1, (1.3 - t) / .15)
    s['trombone'] = hall(filt(sum(np.sin(n * ph) / n ** .8 for n in range(1, 16)), 'low', 1300) * env, .7, .35), .42
    s['doorbell'] = band(lay(1.7, [(0, bell(659, 1.2)), (.5, bell(523, 1.2))]), 450, 2600), .3
    s['steps'] = hall(lay(2.6, [(i * .5, (.45 + .13 * i) * lay(.2, [(0, knock(105, .2, .25)), (0, .3 * knock(300, .1, .8))])) for i in range(5)]), 1.0, .5), .42
    t = T(5); horn = sum(a * np.sin(2 * np.pi * f * t * (1 - .002 * t)) for f, a in ((311, 1), (370, .9), (415, .8), (494, .7), (622, .3)))
    blow = np.clip(t / .25, 0, 1) * np.clip((1.5 - t) / .35, 0, 1) + np.clip((t - 1.9) / .25, 0, 1) * np.clip((4.0 - t) / 1.2, 0, 1)
    s['train'] = filt(hall(horn * np.clip(blow, 0, 1), 2.5, 1.2)[:int(6.5 * SR)], 'low', 1100) + 0, .24
    t = T(.7); s['buzz'] = band(np.sign(np.sin(2 * np.pi * 118 * t)) + .4 * noise(.7), 250, 2600) * np.minimum(1, np.minimum(t, .7 - t) / .012), .2
    s['shave'] = band(knocks(SHAVE, f=210), 350, 3000), .45
    s['shaveNear'] = hall(knocks(SHAVE, .31, f=150), .7, .4), .85
    s['shaveLow'] = hall(filt(knocks(SHAVE, .36, f=82, bright=.3), 'low', 900), 1.8, .9), .8
    s['twobits'] = hall(knocks([0, 1], .31, f=185), .5, .25), .7
    s['ding'] = hall(bell(988, 1.6), 1.0, .3), .38
    hands = [(max(0, rng.beta(1.6, 2.2) * 8.4), clap() * rng.uniform(.2, 1)) for _ in range(2600)]
    s['applause'] = hall(lay(9.4, hands), 1.2, .5) * 1.0, .5
    # room tones
    babble = lay(14, [(rng.uniform(0, 11), pitch(v, rng.uniform(.85, 1.1)) * rng.uniform(.2, .6)) for v in many('Oh, no, not again.', .8) * 3 + many('So the goose is the mayor.', .9) * 2])
    s['bed_hall'] = loopable(filt(hall(babble, 1.6, 1.5)[:14 * SR], 'low', 700) + .012 * filt(noise(14), 'low', 400)), .09
    t = T(14); rain = band(noise(14), 900, 5200) * (.8 + .2 * filt(noise(14), 'low', 1) * 20) 
    drips = lay(14, [(rng.uniform(0, 13.8), rng.uniform(.5, 2.5) * np.sin(2 * np.pi * rng.uniform(900, 2300) * T(.04)) * np.exp(-T(.04) * 110)) for _ in range(90)])
    s['bed_night'] = loopable(.25 * rain + .5 * drips + 1.6 * filt(noise(14), 'low', 160)), .1
    s['bed_lobby'] = loopable(sum(a * np.sin(2 * np.pi * f * t) for f, a in ((60, 1), (120, .7), (180, .22), (360, .1))) + .8 * filt(noise(14), 'low', 220)), .07
    return {k: peak(a, p) for k, (a, p) in s.items()}

def mp3(a, rate='48k'):
    raw = (np.clip(a, -1, 1) * 32767).astype('<i2').tobytes()
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', rate, '-f', 'mp3', '-'], input=raw, capture_output=True, check=True)
    return base64.b64encode(p.stdout).decode()

NUM = {14: 'Fourteen', 17: 'Seventeen', 25: 'Twenty-five'}
SPONSOR = ("Tonight's performance is brought to you by Harrow and Pell, makers of a perfectly adequate umbrella. "
           "Harrow and Pell. You'll still get a bit wet.")

def main():
    plays = json.loads(subprocess.check_output(['node', '-e', 'console.log(JSON.stringify(require(process.argv[1])))', os.path.join(ROOT, 'js/plays.js')]))
    books = {'home': {}}
    for p in plays:
        b = books[p['id']] = {}
        for i, l in enumerate(p['lines']):
            if l.get('t'): b[str(i)] = (l.get('say', l['t']), l['v'], l.get('sp', 1.0))
        n = sum(1 for l in p['lines'] if l.get('by'))
        b['intro'] = (f"This is Bit Part. {NUM[n]} strangers were each sent one line this morning. None of them has read the play. "
                      f"Neither have you. Tonight: {p['title']}.", 'bf_isabella', .95)
    for i, (v, sp) in enumerate([('bm_george', 1), ('af_nicole', .9), ('am_fenrir', 1.05), ('bf_lily', .8), ('am_puck', 1.15), ('af_bella', .85)]):
        books['home'][f'take{i}'] = ("It's not my goose.", v, sp)
    books['home']['sponsor'] = (SPONSOR, 'am_santa', 1.0)
    jobs = {j for b in books.values() for j in b.values()}
    jobs |= {(t, v, sp) for v in CROWD for t, sp in (('Oh, no, not again.', .8), ('Aye!', 1.0), ('Surprise!', 1.0), ('So the goose is the mayor.', .9))}
    jobs = sorted(jobs)
    with ProcessPoolExecutor(4) as ex: voice = dict(zip(jobs, ex.map(_say, jobs)))
    clips = {name: {k: voice[j] for k, j in b.items()} for name, b in books.items()}
    clips['sfx'] = make_sfx(voice)
    os.makedirs(os.path.join(ROOT, 'audio'), exist_ok=True)
    with ThreadPoolExecutor(4) as ex:
        for name, b in clips.items():
            enc = dict(zip(b, ex.map(mp3, b.values())))
            with open(os.path.join(ROOT, 'audio', name + '.js'), 'w') as f:
                f.write(f'(window.AUDIO=window.AUDIO||{{}}).{name}=' + json.dumps(enc, separators=(',', ':')).replace('","', '",\n"') + ';\n')
            print(name, len(b), 'clips', round(sum(map(len, b.values())) / SR, 1), 's', round(os.path.getsize(os.path.join(ROOT, 'audio', name + '.js')) / 1e6, 2), 'MB')

if __name__ == '__main__': main()
