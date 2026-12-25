"""Obit Player: reads every obituary in js/content.js aloud, as audio/<id>.mp3.
Needs node, ffmpeg, `pip install kokoro-onnx numpy`, and KOKORO=/folder with kokoro-v1.0.onnx and voices-v1.0.bin
(github.com/thewh1teagle/kokoro-onnx, release model-files-v1.0). Unchanged paragraphs come from its cache."""
import hashlib, json, os, re, subprocess, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
SR, ROOT, K = 24000, os.path.dirname(os.path.dirname(os.path.abspath(__file__))), os.environ.get('KOKORO', '.')
CACHE = os.path.join(K, 'obits'); os.makedirs(CACHE, exist_ok=True); _k = None
SAY = [(r'A\.L\.S\.', 'A L S'), (r'N\.F\.L\.', 'N F L'), (r'4chan', 'four chan'), (r'3D', 'three D'), (r'8K', 'eight K'), (r'\bQuibi\b', 'Kwibby'), (r'Migos', 'Meegos'), (r'[“”]', '"'), (r'’', "'"), (r'\$1\.75 Billion', '1.75 billion dollars')]
def say(job):
    global _k
    text, voice = job
    for a, b in SAY: text = re.sub(a, b, text)
    f = os.path.join(CACHE, hashlib.sha1((voice + text).encode()).hexdigest() + '.npy')
    if os.path.exists(f): return np.load(f)
    if _k is None:
        import onnxruntime as ort; from kokoro_onnx import Kokoro
        o = ort.SessionOptions(); o.intra_op_num_threads = o.inter_op_num_threads = 1
        _k = Kokoro.from_session(ort.InferenceSession(K + '/kokoro-v1.0.onnx', o, providers=['CPUExecutionProvider']), K + '/voices-v1.0.bin')
    a, _ = _k.create(text, voice=voice, speed=.95, lang='en-gb' if voice[0] == 'b' else 'en-us'); a = np.asarray(a, np.float32)
    on = np.where(np.abs(a) > .01)[0]; a = a[max(0, on[0] - 400):on[-1] + 1500]; np.save(f, a); return a
def bell():   # one toll
    t = np.arange(int(3.4 * SR)) / SR
    return .16 * sum(g * np.sin(2 * np.pi * 196 * m * t) * np.exp(-t * d) for m, g, d in ((.5, .6, .9), (1, 1, 1.3), (1.19, .6, 1.7), (1.5, .4, 2), (2, .6, 2.4), (2.74, .3, 3.5), (4.1, .15, 6))).astype(np.float32)
if __name__ == '__main__':
    C = json.loads(subprocess.check_output(['node', '-e', 'console.log(JSON.stringify(require(process.argv[1]).OBITS))', ROOT + '/js/content.js']))
    jobs, plan = [], []
    for i, o in enumerate(C):
        v = ['bm_george', 'bf_emma'][i % 2]; parts = [o['hed'] + '.'] + o['body']; plan.append((o['id'], len(jobs), len(parts))); jobs += [(p, v) for p in parts]
    order = sorted(range(len(jobs)), key=lambda i: -len(jobs[i][0]))
    with ProcessPoolExecutor(4) as ex: got = dict(zip(order, ex.map(say, [jobs[i] for i in order])))
    os.makedirs(ROOT + '/audio', exist_ok=True); gap = lambda s: np.zeros(int(s * SR), np.float32); lens = {}
    for id, at, n in plan:
        b = bell(); out = [b[:int(2.2 * SR)]]
        for k in range(n): out += [got[at + k], gap(1.0 if k == 0 else .6)]
        a = np.concatenate(out); q = np.abs(a).max(); a = a * min(1, .9 / q) ; lens[id] = round(len(a) / SR)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', 'loudnorm=I=-17:TP=-1.5', '-ar', '24000', '-b:a', '40k', f'{ROOT}/audio/{id}.mp3'], input=a.astype('<f4').tobytes(), check=True)
    open(ROOT + '/js/lengths.js', 'w').write('const LENGTHS = ' + json.dumps(lens) + ';\n'); print(lens)
