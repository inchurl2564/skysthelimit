/* Sound: loading voices, recording a line, and mixing a whole play with your line in it. */
const Engine = (() => {
  const RATE = 24000;
  const clips = {};           // bundle name -> { key: AudioBuffer }
  const loading = {};
  let ctx, playing = null;

  const context = () => ctx || (ctx = new (window.AudioContext || window.webkitAudioContext)());
  const wake = () => { const c = context(); return c.state === 'running' ? Promise.resolve() : c.resume(); };

  function bytes(b64) {
    const s = atob(b64), a = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a.buffer;
  }

  // Audio ships as script files, so the site also works opened straight from a folder.
  function load(name) {
    return loading[name] || (loading[name] = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = `audio/${name}.js`;
      s.onload = ok; s.onerror = () => no(new Error('Could not load ' + name));
      document.head.append(s);
    }).then(async () => {
      const oc = new OfflineAudioContext(1, 1, RATE), out = {};
      await Promise.all(Object.entries(AUDIO[name]).map(async ([k, v]) => { out[k] = await oc.decodeAudioData(bytes(v)); }));
      delete AUDIO[name];
      return clips[name] = out;
    }).catch(e => { delete loading[name]; throw e; }));
  }

  function fromPCM(pcm) {
    const b = new AudioBuffer({ length: pcm.length, sampleRate: RATE, numberOfChannels: 1 });
    b.copyToChannel(pcm, 0);
    return b;
  }

  /* ---- the desk: one mixer, used live and for the tape ---- */
  function desk(c) {
    const out = c.createDynamicsCompressor();
    out.threshold.value = -14; out.ratio.value = 3; out.release.value = .2;
    out.connect(c.destination);
    const len = Math.floor(c.sampleRate * .8), ir = c.createBuffer(1, len, c.sampleRate), d = ir.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i++) { lp += .45 * ((Math.random() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - i / len, 3); }
    const verb = c.createConvolver(); verb.buffer = ir;
    const wet = c.createGain(); wet.gain.value = .5; verb.connect(wet).connect(out);
    const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const flt = (type, f) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; return b; };
    const dry = gain(1, out);
    const room = gain(1, out); const send = gain(.55, verb); room.connect(send);
    const phone = flt('highpass', 380), p2 = flt('highpass', 380), p3 = flt('lowpass', 3000), sh = c.createWaveShaper();
    sh.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(2.6 * (i / 128 - 1)) / 1.5);
    phone.connect(p2).connect(p3).connect(sh).connect(gain(1.25, out));
    return { out, dry, close: dry, room, phone };
  }

  /* Every item gets a start time. A performer's own recording changes the timing around it. */
  function timeline(play, takes = {}, opts = {}) {
    const v = clips[play.id], fx = clips.sfx, items = [];
    let t = .4;
    if (opts.sponsor) { items.push({ kind: 'sponsor', at: t, buf: clips.home.sponsor, bus: 'dry' }); t += clips.home.sponsor.duration + .9; }
    items.push({ kind: 'intro', at: t, buf: v.intro, bus: 'dry' }); t += v.intro.duration + .5;
    const bedAt = t - 1.2;
    play.lines.forEach((l, i) => {
      if (l.sfx) {
        t += l.gap ?? .3;
        items.push({ kind: 'sfx', i, at: t, buf: fx[l.sfx], bus: 'dry' });
        t += l.over ?? fx[l.sfx].duration;
      } else {
        t += l.gap ?? .45;
        const take = takes[i], buf = take && take.pcm ? fromPCM(take.pcm) : v[i];
        items.push({ kind: 'line', i, at: t, buf, bus: l.fx || (l.res ? 'dry' : play.fx), mine: !!take });
        t += buf.duration;
      }
    });
    const end = t + .8;
    items.push({ kind: 'end', at: end, buf: fx.applause, bus: 'dry' });
    return { play, items, bed: { buf: fx['bed_' + play.bed], from: bedAt, to: end }, end, total: end + fx.applause.duration };
  }

  function schedule(c, tl, from, t0) {
    const d = desk(c), nodes = [];
    const put = (buf, bus, at, loop) => {
      if (!loop && at + buf.duration <= from) return null;
      const s = c.createBufferSource(); s.buffer = buf; s.loop = !!loop;
      const late = Math.max(0, from - at);
      s.connect(bus); s.start(t0 + Math.max(0, at - from), loop ? late % buf.duration : late);
      nodes.push(s); return s;
    };
    tl.items.forEach(it => put(it.buf, d[it.bus], it.at));
    if (from < tl.bed.to) {
      const g = c.createGain(); g.connect(d.out);
      const a = t0 + Math.max(0, tl.bed.from - from), z = t0 + tl.bed.to - from;
      g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(1, Math.min(a + 1.5, z));
      g.gain.setValueAtTime(1, z); g.gain.linearRampToValueAtTime(0, z + 1);
      put(tl.bed.buf, g, tl.bed.from, true).stop(z + 1.1);
    }
    return nodes;
  }

  /* A player with a clock. onTick(t) runs every frame; onEnd once. */
  function player(tl, onTick, onEnd) {
    stop();
    const c = context(); let nodes = [], base = 0, pos = 0, on = false, raf;
    const now = () => on ? Math.min(tl.total, Math.max(pos, c.currentTime - base)) : pos;
    const kill = () => { nodes.forEach(n => { try { n.stop(); } catch (e) {} n.disconnect(); }); nodes = []; };
    const p = {
      now, tl, get on() { return on; },
      play(from = pos) {
        kill(); pos = from; const t0 = c.currentTime + .08; base = t0 - from;
        nodes = schedule(c, tl, from, t0); on = true; clearInterval(raf);
        // A timer, not animation frames, so a hidden tab still reaches the end of the show.
        raf = setInterval(() => {
          const t = now(); onTick(t);
          if (t >= tl.total) { p.pause(); onEnd && onEnd(); }
        }, 50);
      },
      pause() { pos = now(); on = false; clearInterval(raf); kill(); },
      seek(t) { pos = Math.max(0, t); if (on) p.play(pos); else onTick(pos); }
    };
    playing = p;
    return p;
  }

  let one = null;
  async function once(buf, bus = 'dry') {
    await wake(); hush();
    const c = context(), s = c.createBufferSource(); s.buffer = buf; s.connect(desk(c)[bus]); s.start(); one = s;
    return new Promise(ok => { s.onended = ok; });
  }
  function hush() { if (one) { try { one.stop(); } catch (e) {} one = null; } }
  function stop() { hush(); if (playing) { playing.pause(); playing = null; } }

  /* ---- recording ---- */
  async function record(onLevel, max = 12) {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw Object.assign(new Error('none'), { name: 'NotFoundError' });
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    await wake();
    const c = context(), src = c.createMediaStreamSource(stream), an = c.createAnalyser(); an.fftSize = 1024; src.connect(an);
    const rec = new MediaRecorder(stream), parts = [], buf = new Float32Array(1024);
    rec.ondataavailable = e => parts.push(e.data);
    const done = new Promise(ok => { rec.onstop = ok; });
    const begun = performance.now();
    const meter = setInterval(() => {
      an.getFloatTimeDomainData(buf); let m = 0; for (const x of buf) m = Math.max(m, Math.abs(x));
      const s = (performance.now() - begun) / 1000; onLevel(m, s);
      if (s > max && rec.state !== 'inactive') rec.stop();
    }, 50);
    const release = () => { clearInterval(meter); src.disconnect(); stream.getTracks().forEach(t => t.stop()); };
    rec.start();
    return {
      stop() { if (rec.state !== 'inactive') rec.stop(); },
      cancel() { rec.onstop = null; if (rec.state !== 'inactive') rec.stop(); release(); },
      result: done.then(async () => { release(); return clean(await new Blob(parts, { type: rec.mimeType }).arrayBuffer()); })
    };
  }

  /* To mono at the show's rate, silence trimmed, level matched to the rest of the cast. Null if nobody spoke. */
  async function clean(data) {
    const src = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(data);
    const n = src.length, a = new Float32Array(n);
    for (let ch = 0; ch < src.numberOfChannels; ch++) { const d = src.getChannelData(ch); for (let i = 0; i < n; i++) a[i] += d[i] / src.numberOfChannels; }
    const w = 480, env = [];
    for (let i = 0; i + w <= n; i += w) { let s = 0; for (let j = i; j < i + w; j++) s += a[j] * a[j]; env.push(Math.sqrt(s / w)); }
    const top = Math.max(0, ...env); if (top < .006) return null;
    const floor = [...env].sort((x, y) => x - y)[Math.floor(env.length * .1)] || 0;
    const gate = Math.max(top * .1, Math.min(floor * 2.5, top * .35));
    const first = env.findIndex(e => e > gate), last = env.length - 1 - [...env].reverse().findIndex(e => e > gate);
    const from = Math.max(0, first * w - 2000), to = Math.min(n, (last + 1) * w + 4000), out = a.slice(from, to);
    const loud = env.filter(e => e > top * .15), rms = Math.sqrt(loud.reduce((s, e) => s + e * e, 0) / loud.length), g = Math.min(20, .085 / rms);
    for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * g * 1.3) / 1.3;
    const f = Math.min(240, out.length >> 1);
    for (let i = 0; i < f; i++) { out[i] *= i / f; out[out.length - 1 - i] *= i / f; }
    return out;
  }

  /* The tape: the same mix, faster than real time, as a WAV. */
  async function tape(tl) {
    const oc = new OfflineAudioContext(1, Math.ceil(tl.total * RATE), RATE);
    schedule(oc, tl, 0, 0);
    const pcm = (await oc.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + pcm.length * 2));
    const str = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
    return new Blob([v.buffer], { type: 'audio/wav' });
  }

  function peaks(pcm, n) {
    const s = pcm.length / n, out = [];
    for (let i = 0; i < n; i++) { let m = 0; for (let j = Math.floor(i * s); j < (i + 1) * s; j++) m = Math.max(m, Math.abs(pcm[j] || 0)); out.push(m); }
    const top = Math.max(...out, .001); return out.map(x => x / top);
  }
  return { load, clips, wake, timeline, player, once, stop, hush, record, tape, peaks, fromPCM, get playing() { return playing; } };
})();
