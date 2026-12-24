/* Bit Part: the pages, the call, the show and the bill. */
{
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const main = $('#main'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CURTAIN = 21;   // nine o'clock, wherever you are
const PLANS = {
  house: { name: 'House', price: 'Free', per: 'with a word from the sponsor', does: ['Every show at nine', 'Your first line, on us', 'A call when a performer drops out', 'One short sponsor message before the curtain'] },
  company: { name: 'Company', price: '$6', per: 'a month', does: ['A line of your own every day', 'Your name on the bill every night', 'Keep the tape of every show you are in', 'Every past play', 'No sponsor'] },
  troupe: { name: 'Troupe', price: '$18', per: 'a month, up to eight people', does: ['Everything in Company, for each of you', 'All eight cast in the same show', 'Table reads: fill a whole play from one room', 'A private tape of each one'] }
};

/* ---------- what is remembered (in this browser only) ---------- */
const dayStart = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
let S = { start: dayStart(), skip: 0, member: null, seen: [], swapped: {}, open: null };
try { S = { ...S, ...JSON.parse(localStorage.bitpart || '{}') }; } catch (e) {}
const save = () => { try { localStorage.bitpart = JSON.stringify(S); } catch (e) {} };
const today = () => Math.max(0, Math.round((dayStart() - S.start) / 864e5)) + S.skip;
const playOn = day => PLAYS[((day % PLAYS.length) + PLAYS.length) % PLAYS.length];
const partsOf = p => p.lines.map((l, i) => ({ ...l, i })).filter(l => l.by);
const linesOf = p => p.lines.map((l, i) => ({ ...l, i })).filter(l => l.t);

const memory = {};      // stands in when IndexedDB is missing
const db = new Promise(ok => {
  try { const r = indexedDB.open('bitpart', 1); r.onupgradeneeded = () => r.result.createObjectStore('takes'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); }
  catch (e) { ok(null); }
});
async function store(mode, fn) {
  const d = await db; if (!d) return;
  return new Promise(ok => { const r = fn(d.transaction('takes', mode).objectStore('takes')); r.onsuccess = () => ok(r.result); r.onerror = () => ok(); });
}
const takesOn = async day => memory[day] || (memory[day] = await store('readonly', s => s.get(day)) || {});
const keepTake = async (day, i, take) => { const t = { ...await takesOn(day), [i]: take }; memory[day] = t; await store('readwrite', s => s.put(t, day)); };

/* Which line you are sent. First time through a play it is the marked one; after that, and after a swap, another. */
function callFor(day) {
  const parts = partsOf(playOn(day)), first = parts.find(l => l.you);
  const pool = [first, ...parts.filter(l => l.call && !l.you)];
  return pool[(Math.floor(day / PLAYS.length) * 2 + (S.swapped[day] || 0)) % pool.length];
}

/* ---------- time ---------- */
const curtain = () => { const d = new Date(); d.setHours(CURTAIN, 0, 0, 0); return d; };
const until = () => curtain() - Date.now();
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return [s / 3600, s / 60 % 60, s % 60].map(x => String(Math.floor(x)).padStart(2, '0')).join(':'); };
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const dateOf = day => new Date(S.start + (day - 0) * 864e5 + 432e5).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

/* ---------- small pieces ---------- */
// Same letters count, no letters: in a typewriter face the page keeps its exact shape, and the plot stays out of the source.
const bar = t => `<span class="bar" aria-hidden="true">${t.replace(/\S/g, 'x')}</span>`;
const icon = { play: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3l12 7-12 7z"/></svg>', pause: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 3h4v14H4zM12 3h4v14h-4z"/></svg>' };
function script(p, open) {
  return p.lines.map((l, i) => l.sfx ? (l.note ? `<p class="note">${bar(l.note)}</p>` : '')
    : i === open ? `<div class="line"><b>${bar(l.who)}</b><p><mark>${esc(l.t)}</mark></p></div>`
    : `<div class="line"><b>${bar(l.who)}</b><p>${bar(l.t)}</p></div>`).join('');
}
const wave = pk => `<svg class="wave" viewBox="0 0 ${pk.length * 4} 40" preserveAspectRatio="none" aria-hidden="true">${pk.map((v, i) => `<rect x="${i * 4}" y="${20 - Math.max(1, v * 19)}" width="2.4" height="${Math.max(2, v * 38)}"/>`).join('')}</svg>`;
function dress(p) {
  const r = document.documentElement.style;
  r.setProperty('--paper', p.paper); r.setProperty('--ink', p.ink); r.setProperty('--mark', p.mark);
  $('meta[name=theme-color]').content = p.paper;
}
let toastTimer;
function toast(t) { const el = $('#toast'); el.textContent = t; el.className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.className = ''; }, 4500); }
const hosted = window.claude?.use ? window.claude.use('downloads').catch(() => null) : null;
async function hand(blob, filename) {
  if (hosted) {
    const d = await Promise.race([hosted, new Promise(ok => setTimeout(ok, 3000, null))]);
    if (!d) return toast('Saving files is not available in this view.');
    try { await d.save({ filename, data: blob }); } catch (e) { toast('The file was not saved.'); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/* ---------- pages ---------- */
let leave = () => {};       // tidies up whatever the current page started
let ticket = 0;             // so a slow page cannot draw over a newer one
let seat = null;            // what #show is about to play
let table = null;           // a table read in progress

const go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };
const routes = { home, call, join, tonight, show, past, table: tableRead, prices, you };
function route() {
  leave(); leave = () => {}; Engine.stop(); ticket++;
  const [name, arg] = (location.hash.slice(1) || 'home').split('-');
  if (name === 'main') return main.focus();
  document.body.className = 'p-' + (routes[name] ? name : 'home');
  dress(playOn(today())); head(name);
  (routes[name] || home)(arg);
  scrollTo(0, 0);
}
function head(name) {
  const m = S.member, link = (h, t) => `<a href="#${h}"${h === name ? ' aria-current="page"' : ''}>${t}</a>`;
  $('#top').innerHTML = `<a class="logo" href="#home" aria-label="Bit Part, home"><i></i><span>Bit Part</span></a>
    <nav aria-label="Main">${link('past', 'Past plays')}${link('table', 'Table read')}${m ? link('tonight', 'Tonight') + link('you', esc(m.name.split(' ')[0])) : link('prices', 'Prices') + link('call', "Today's line")}</nav>`;
  $('#foot').innerHTML = `<div><p class="logo"><i></i><span>Bit Part</span></p>
    <p>This is a working prototype. The recording, the mixing and the shows are real. The other performers are synthetic voices, and their names and the sponsor are made up. No payment is taken, every seat is unlocked, and your voice stays in this browser.</p></div>
    <nav aria-label="Footer"><a href="#call">Today's line</a><a href="#tonight">Tonight's show</a><a href="#past">Past plays</a><a href="#table">Table read</a><a href="#prices">Prices</a></nav>`;
}

/* ----- home ----- */
function home() {
  const d = today(), p = playOn(d), c = callFor(d), n = ticket;
  main.innerHTML = `
  <section class="hero">
    <div class="pitch">
      <h1>There are only small parts.</h1>
      <p class="lede">Each morning, strangers are sent one line apiece from a play none of them has read. Each night at nine it goes out on the air, with every one of them in it.</p>
      <p class="acts"><a class="btn" href="#call">Take today's line</a><a class="btn quiet" href="#show-${playOn(d - 1).id}">${icon.play}Hear last night's play</a></p>
      <p class="small">Your first line is free. It takes about a minute.</p>
    </div>
    <a class="page" href="#call" aria-label="Today's line: ${esc(c.t)} Take it."><div>${script(p, c.i)}</div></a>
  </section>
  <section class="day" aria-label="How a day goes">
    <h2>One day, one play</h2>
    <ol>
      <li><time>7 am</time><h3>You get a line</h3><p>Just the words and one note on how to say them. No title, no plot, and no idea who you are.</p></li>
      <li><time>By 8 pm</time><h3>You say it</h3><p>Into your phone, as many takes as you like. On the bus is fine. The mix puts you in the room.</p></li>
      <li><time>9 pm</time><h3>You find out</h3><p>Everyone hears it at the same moment. That includes the person who said “It's a very polite knock.”</p></li>
      <li><time>After</time><h3>You keep it</h3><p>A tape of the show, and a bill with your name on it. Tomorrow there is another play.</p></li>
    </ol>
  </section>
  <section class="six">
    <div><h2>“It's not my goose.”</h2><p>Nobody says a line the same way twice. Here it is six ways. A play only needs one.</p></div>
    <div class="takes" id="takes">${['Been asked before', 'Protecting someone', 'It is their goose', 'Heartbroken', 'In a hurry', 'Has just met the goose'].map((t, i) => `<button data-act="take" data-i="${i}"><span class="w"></span><span>${t}</span></button>`).join('')}</div>
  </section>
  <section class="bills"><h2>On this week</h2><div class="posters">${[0, -1, -2].map(k => poster(d + k, k === 0)).join('')}</div></section>
  <section class="cost"><h2>Pull up a chair, or take the stage</h2>${plans()}</section>
  <section class="faq"><h2>Fair questions</h2><div>
    <details open><summary>What if somebody doesn't hand their line in?</summary><p>At eight, any empty part goes out to House members. Whoever answers first is on at nine. If nobody does, a stand-in reads it and the bill says so.</p></details>
    <details><summary>What if somebody says something else entirely?</summary><p>Every take is checked against the written line before it reaches a show. Say it any way you like, but say the line.</p></details>
    <details><summary>What happens when there are ten thousand of us?</summary><p>Then the play is staged four hundred times that night, each with its own cast. You hear the one you are in, and can go and hear the others.</p></details>
    <details><summary>Who writes them?</summary><p>Playwrights, paid per play. The form is strict: about three minutes, one resident actor, and nobody else gets a second line.</p></details>
    <details><summary>Is my voice used for anything else?</summary><p>No. It is used in the shows you are cast in. It is not sold, cloned or used to train anything, and you can pull it.</p></details>
  </div></section>`;
  // Hang the page so the highlighted line sits level with the headline.
  const page = $('.hero .page'), hang = () => { const m = $('mark', page), w = page.firstElementChild; w.style.top = page.clientHeight * .47 - (m.offsetTop + m.parentElement.offsetHeight / 2) + 'px'; };
  hang(); document.fonts.ready.then(() => { if (n === ticket) hang(); });
  addEventListener('resize', hang); leave = () => removeEventListener('resize', hang);
  Engine.load('home').then(b => {
    if (n !== ticket) return;
    $$('#takes .w').forEach((el, i) => { el.innerHTML = wave(Engine.peaks(b['take' + i].getChannelData(0), 44)); });
  }).catch(() => {});
}
function poster(day, sealed) {
  const p = playOn(day), when = sealed ? 'Tonight at nine' : day === today() - 1 ? 'Last night' : dateOf(day).split(',')[0];
  const shut = sealed && !S.seen.includes(day);
  return `<a class="poster" style="--paper:${p.paper};--ink:${p.ink};--mark:${p.mark}" href="#${shut ? 'tonight' : 'show-' + p.id}">
    <span class="when">${when}</span><strong>${shut ? bar(p.title) : esc(p.title)}</strong>
    <span class="kind">${shut ? 'Sealed until the curtain' : esc(p.kind)}</span>
    <p>${shut ? bar(p.blurb) : esc(p.blurb)}</p>
    <span class="go">${shut ? 'Take your seat' : icon.play + 'Listen'}<small>Cast of ${partsOf(p).length + 1}</small></span></a>`;
}
const plans = () => `<div class="plans">${Object.entries(PLANS).map(([k, p]) => `<article class="${k}"><h3>${p.name}</h3><p class="price"><b>${p.price}</b> ${p.per}</p><ul>${p.does.map(x => `<li>${x}</li>`).join('')}</ul>
  ${S.member?.plan === k ? '<p class="btn quiet still">Your seat</p>' : `<button class="btn" data-act="plan" data-plan="${k}">${S.member ? 'Move to ' + p.name : { house: 'Listen for free', company: 'Join the Company', troupe: 'Bring a Troupe' }[k]}</button>`}</article>`).join('')}</div>`;
function prices() { main.innerHTML = `<section class="cost solo"><h1>Pull up a chair, or take the stage</h1><p class="lede">Listening is free and always will be. The sponsor pays for that. Members pay for the parts.</p>${plans()}</section>`; }

/* ----- the call: used for the day's line and for table reads ----- */
async function call() {
  const d = today(), n = ticket, t = await takesOn(d); if (n !== ticket) return;
  const done = Object.keys(t).length;
  if (done && S.member) return go('tonight');
  if (done) return go('join');
  if (S.member?.plan === 'house' && d > 0 && !S.standby) {
    main.innerHTML = `<section class="solo"><h1>No call for you today</h1><p class="lede">House members are called when a performer drops out. Company members get a line every day.</p>
      <p class="acts"><button class="btn" data-act="plan" data-plan="company">Join the Company, $6 a month</button><button class="btn quiet" data-act="standby">Wait by the phone</button></p>
      <p class="small">In this prototype, waiting by the phone always works.</p></section>`;
    return;
  }
  booth({
    play: playOn(d), part: callFor(d),
    top: `<p class="when">${esc(dateOf(d))}</p><h1>Today, you say this.</h1>`,
    swap: () => { S.swapped[d] = (S.swapped[d] || 0) + 1; save(); route(); }, swapped: S.swapped[d],
    done: async take => {
      await keepTake(d, callFor(d).i, { ...take, name: S.member?.name, town: S.member?.town });
      S.standby = false; save();
      go(S.member ? 'tonight' : 'join');
    }
  });
}

function booth({ play, part, top, swap, swapped, done }) {
  const n = ticket, at = play.lines.indexOf(play.lines[part.i]), around = (a, b) => play.lines.slice(Math.max(0, a), b).filter(l => l.t).map(l => `<div class="line"><b>${bar(l.who)}</b><p>${bar(l.t)}</p></div>`).join('');
  let live = null, take = null, takes = 0, timer;
  main.innerHTML = `<section class="booth">${top}
    <div class="sheet"><div class="above" aria-hidden="true">${around(at - 5, at)}</div>
      <blockquote><mark>${esc(part.t)}</mark></blockquote><p class="dir">${esc(part.dir)}</p>
      <div class="below" aria-hidden="true">${around(at + 1, at + 6)}</div></div>
    <div class="deck" id="deck"></div></section>`;
  const deck = $('#deck');
  const ready = msg => {
    deck.innerHTML = `${msg ? `<p class="msg" role="alert">${msg}</p>` : ''}<button class="rec" data-b="rec"><i></i>${takes ? 'Go again' : 'Record it'}</button>
      <p class="alts"><button class="text" data-b="stand">Send a stand-in instead</button>${swap && !swapped ? '<button class="text" data-b="swap">Swap for another line</button>' : ''}</p>
      <p class="small">${swap ? 'That is all anyone gets. You will find out what it means at nine.' : 'Do not read it aloud until you are recording.'}</p>`;
  };
  const review = () => {
    deck.innerHTML = `<button class="play" data-b="hear" aria-label="Hear your take">${icon.play}${wave(Engine.peaks(take, 70))}</button>
      <p class="acts"><button class="btn" data-b="ok">Hand it in</button><button class="btn quiet" data-b="rec">Go again</button></p><p class="small">Take ${takes}. ${takes > 4 ? 'The first one was probably the one.' : 'Nobody has ever liked their own voice. It was good.'}</p>`;
  };
  async function roll() {
    Engine.hush(); take = null;
    try {
      deck.innerHTML = '<p class="count" role="status">Asking for your microphone</p>';
      // Ask first, count second, so the browser's question never lands on top of the line.
      const probe = await Engine.record(() => {}, 60); probe.cancel();
      for (const k of [3, 2, 1]) { if (n !== ticket) return; deck.innerHTML = `<p class="count" role="status"><b>${k}</b></p>`; await new Promise(ok => { timer = setTimeout(ok, 650); }); }
      if (n !== ticket) return;
      deck.innerHTML = `<button class="rec live" data-b="stop"><i></i>Stop</button><div class="meter" aria-hidden="true">${'<span></span>'.repeat(48)}</div><p class="small" role="status">Recording. Go.</p>`;
      const cells = $$('.meter span'); let k = 0;
      live = await Engine.record(m => { const c = cells[k++ % cells.length]; c.style.height = Math.max(6, Math.min(100, Math.sqrt(m) * 110)) + '%'; });
      if (n !== ticket) return live.cancel();
      take = await live.result; live = null; if (n !== ticket) return;
      if (!take) return ready('We could not hear anything. Is the microphone the right one?');
      takes++; review();
    } catch (e) {
      live = null; if (n !== ticket) return;
      ready(e.name === 'NotAllowedError' ? 'The microphone is blocked here. Allow it in your browser and try again, or send a stand-in.' : e.name === 'NotFoundError' ? 'There is no microphone on this device. A stand-in can read it for you.' : 'That recording did not work. Try once more, or send a stand-in.');
    }
  }
  deck.onclick = async e => {
    const b = e.target.closest('[data-b]')?.dataset.b; if (!b) return;
    if (b === 'rec') roll();
    if (b === 'stop') live?.stop();
    if (b === 'swap') swap();
    if (b === 'hear') Engine.once(Engine.fromPCM(take), play.id === 'goose' ? 'room' : 'phone');
    if (b === 'ok') { Engine.hush(); done({ pcm: take }); }
    if (b === 'stand') {
      deck.innerHTML = '<p class="count" role="status">Finding a stand-in</p>';
      try { const v = await Engine.load(play.id); if (n !== ticket) return; done({ standin: true, dur: v[part.i].duration }); }
      catch (err) { ready('The stand-in is stuck in traffic. Check your connection and try again.'); }
    }
  };
  ready();
  leave = () => { live?.cancel(); clearTimeout(timer); };
}

/* ----- joining ----- */
let wanted = 'house';
async function join() {
  const n = ticket, d = today(), t = await takesOn(d); if (n !== ticket) return;
  if (S.member) return go('you');
  const has = Object.keys(t).length > 0;
  main.innerHTML = `<section class="join"><div>
      <h1>${has ? 'It’s in. What name goes on the bill?' : 'What name goes on the bill?'}</h1>
      <p class="lede">${has ? 'The curtain is at nine. Your name is printed next to your part, so make it the one you want remembered.' : 'Join now and your first line is waiting for you.'}</p>
      <div class="ticket" aria-hidden="true"><span>${bar('The character')}</span><i></i><mark id="pv">Your name</mark></div></div>
    <form id="joinf">
      <label for="j-name">Name on the bill<input id="j-name" name="name" required maxlength="40" autocomplete="name" placeholder="Your name"></label>
      <label for="j-town">Town, if you like<input id="j-town" name="town" maxlength="40" autocomplete="address-level2" placeholder="Where you are"></label>
      <label for="j-email">Email, for your line each morning<input id="j-email" name="email" type="email" required autocomplete="email" placeholder="you@example.com"></label>
      <fieldset><legend>Your seat</legend>${Object.entries(PLANS).map(([k, p]) => `<label class="opt" for="p-${k}"><input type="radio" name="plan" id="p-${k}" value="${k}"${k === wanted ? ' checked' : ''}><span><b>${p.name}</b> ${{ house: 'Listen nightly. Called when somebody drops out.', company: 'A line every day. No sponsor.', troupe: 'Company, for up to eight of you.' }[k]}</span><em>${k === 'house' ? 'Free' : p.price + ' a month'}</em></label>`).join('')}</fieldset>
      <button class="btn">Put me on the bill</button>
      <p class="small">Prototype: nothing is charged, no email is sent, and this stays in your browser.</p>
    </form></section>`;
  $('#j-name').oninput = e => { $('#pv').textContent = e.target.value || 'Your name'; };
  $('#joinf').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target), v = k => String(f.get(k) || '').trim();
    if (!v('name')) return $('#j-name').focus();
    S.member = { name: v('name'), town: v('town'), email: v('email'), plan: v('plan') }; save();
    for (const [i, x] of Object.entries(t)) await keepTake(d, i, { ...x, name: S.member.name, town: S.member.town });
    go(has ? 'tonight' : 'call');
  };
}

/* ----- tonight: the wait ----- */
async function tonight() {
  const n = ticket, d = today(), p = playOn(d), t = await takesOn(d); if (n !== ticket) return;
  const mine = Object.keys(t).length > 0, parts = partsOf(p), i = +Object.keys(t)[0], seen = S.seen.includes(d);
  main.innerHTML = `<section class="wait"><div class="big">
      <h1 id="wt"></h1><p class="digits" id="cd" role="timer"></p>
      <p class="lede">${mine ? `${t[i].standin ? 'Your stand-in is ready.' : 'Your line is in.'} You are one of ${parts.length} strangers in tonight's play, and none of you knows what it is.` : `${parts.length} strangers are in tonight's play. You could be one of them.`}</p>
      <p class="acts" id="wa"></p>
      <p class="small"><button class="text" data-act="ics">Put nine o'clock in my calendar</button></p></div>
    <div class="bill" aria-label="Tonight's bill"><h2>${seen ? esc(p.title) : bar(p.title)}</h2><ul>${parts.map(l => `<li>${mine && l.i === i ? `<span>${bar(l.who)}</span><mark>${esc(t[i].name || 'You')}</mark>` : `<span>${bar(l.who)}</span><span>${bar(l.by[0])}</span>`}</li>`).join('')}</ul></div></section>`;
  let was;
  const tick = () => {
    const ms = until(), up = ms <= 0; $('#cd').textContent = up ? '9:00' : clock(ms);
    if (up === was) return; was = up;
    $('#wt').textContent = up ? 'The curtain is up' : 'Curtain at nine';
    $('#wa').innerHTML = `${mine ? '' : `<a class="btn" href="#call">Take today's line</a>`}<button class="btn${mine ? '' : ' quiet'}" data-act="sit">${up ? 'Take your seat' : 'Skip to nine o’clock'}</button>${up ? '' : '<span class="small">The skip is only in this prototype.</span>'}`;
  };
  tick(); const iv = setInterval(tick, 500); leave = () => clearInterval(iv);
}

/* ----- the show ----- */
async function show(id) {
  const n = ticket, d = today();
  let p, takes, live = false;
  if (id === 'table') { if (!table?.ready) return go('table'); p = table.play; takes = table.takes; }
  else if (id) { p = PLAYS.find(x => x.id === id); if (!p) return go('past'); takes = await lastTakes(p); }
  else { p = playOn(d); takes = await takesOn(d); live = true; }
  if (n !== ticket) return;
  dress(p);
  const sponsor = live && (S.member?.plan || 'house') === 'house';
  main.innerHTML = `<section class="stage" id="stage">
    <div class="rail"><a class="text" href="#${id === 'table' ? 'table' : live ? 'tonight' : 'past'}">Leave</a><div class="lamps" id="lamps" hidden><span class="stand"><i></i>Stand by</span><span class="gogo"><i></i>Go</span></div><span id="tm"></span></div>
    <div class="scroll" id="scr"><div class="paper"><h1 id="ttl">${live ? bar(p.title) : esc(p.title)}</h1><p class="set" id="set">${live ? bar(p.set) : esc(p.set)}</p>
      ${p.lines.map((l, i) => l.sfx ? (l.note ? `<p class="note" id="l${i}">${bar(l.note)}</p>` : '') : `<div class="line${takes[i] ? ' yours' : ''}" id="l${i}"><b>${bar(l.who)}</b><p>${bar(l.t)}</p></div>`).join('')}
      <p class="fin" id="fin"></p></div></div>
    <div class="cap"><p id="who" aria-live="off"></p><div class="ctl"><button id="pp" aria-label="Pause">${icon.pause}</button><input type="range" id="sk" min="0" max="1000" value="0" aria-label="Place in the show"><button class="text" id="mine" hidden>My line</button></div></div>
    <div class="curtain" id="curt"><div><p class="when">${id === 'table' ? 'Table read' : live ? 'Tonight' : 'From the shelf'}</p><h2>${live ? 'House lights down.' : esc(p.title)}</h2><p>${live ? 'Nobody in the cast has heard this. Turn it up.' : esc(p.kind) + '. ' + esc(p.set)}</p><button class="btn" id="up" disabled>Setting the stage</button></div></div>
    <div class="ad" id="ad" hidden><div><svg viewBox="0 0 200 190" aria-hidden="true"><path d="M100 22v-14M16 96a84 74 0 0 1 168 0q-14-13-28 0-14-13-28 0-14-13-28 0-14-13-28 0-14-13-28 0-14-13-28 0z"/><path d="M100 90v74a15 15 0 0 0 30 0" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/></svg><h2>Harrow & Pell</h2><p>A perfectly adequate umbrella</p><p class="small">Tonight's sponsor. Company members go straight to the curtain.</p><button class="text" data-act="plan" data-plan="company">Join the Company</button></div></div>
  </section>`;
  const up = $('#up');
  try { await Promise.all([Engine.load(p.id), Engine.load('sfx'), Engine.load('home')]); }
  catch (e) { if (n === ticket) { up.textContent = 'Try again'; up.disabled = false; up.onclick = route; toast('The show did not load. Check your connection.'); } return; }
  if (n !== ticket) return;
  up.disabled = false; up.textContent = live ? 'Curtain up' : 'Play it'; up.focus({ preventScroll: true });

  const tl = Engine.timeline(p, takes, { sponsor }), cues = tl.items.filter(x => x.i !== undefined), mine = cues.filter(x => takes[x.i]);
  const first = tl.items.find(x => x.kind === 'intro').at, stage = $('#stage'), scr = $('#scr');
  let cur = -2, ended = false, drag = false, titled = !live;
  $('#lamps').hidden = !mine.length; $('#mine').hidden = !mine.length;
  const open = (el, l) => {
    el.classList.add('open'); if (l.sfx) { el.textContent = l.note; return; }
    $('b', el).textContent = l.who; $('p', el).textContent = l.t;
  };
  const shut = (el, l) => { el.classList.remove('open', 'on'); if (l.sfx) el.innerHTML = bar(l.note); else { $('b', el).innerHTML = bar(l.who); $('p', el).innerHTML = bar(l.t); } };
  const credit = i => { const l = p.lines[i], k = takes[i]; return l.res ? p.resident : k ? [(k.name || 'You') + (k.standin ? ', read by a stand-in' : ''), k.town] : l.by; };
  function tick(t) {
    if (!drag) $('#sk').value = t / tl.end * 1000;
    $('#tm').textContent = mmss(Math.min(t, tl.end)) + ' / ' + mmss(tl.end);
    $('#ad').hidden = !(sponsor && t < first - .4);
    if (!titled && t > first + 5.5) { titled = true; $('#ttl').textContent = p.title; $('#set').textContent = p.set; }
    const k = cues.findLastIndex(x => x.at <= t), i = k < 0 ? -1 : cues[k].i;
    if (i !== cur) {
      const back = i < cur; cur = i;
      p.lines.forEach((l, j) => { const el = $('#l' + j); if (!el) return; if (j <= i && !el.classList.contains('open')) open(el, l); if (j > i && back && el.classList.contains('open')) shut(el, l); el.classList.toggle('on', j === i); });
      const el = i >= 0 && $('#l' + i);
      if (el) scr.scrollTo({ top: el.offsetTop - scr.clientHeight * .42, behavior: calm ? 'auto' : 'smooth' }); else if (i < 0) scr.scrollTo({ top: 0 });
      const l = p.lines[i];
      if (l?.t) { const [a, b] = credit(i); $('#who').innerHTML = `<b>${esc(a)}</b>${b ? ` ${esc(b)}` : ''}`; }
      else if (i < 0) $('#who').textContent = live ? 'Quiet, please.' : '';
    }
    const now = mine.find(x => t >= x.at && t < x.at + x.buf.duration), next = mine.find(x => x.at > t);
    stage.classList.toggle('go', !!now); stage.classList.toggle('standby', !now && !!next && next.at - t < 12);
    if (t >= tl.end && !ended) { ended = true; bow(); }
  }
  function bow() {
    stage.classList.add('done'); $('#pp').innerHTML = icon.play;
    if (live && !S.seen.includes(d)) { S.seen.push(d); save(); }
    const list = [[p.title === 'Any Other Business' ? 'The Chair' : p.id === 'lost' ? 'The night clerk' : 'The night porter', ...p.resident, false], ...partsOf(p).map(l => { const [a, b] = credit(l.i); return [l.who, a, b, !!takes[l.i]]; })];
    $('#fin').outerHTML = `<div class="credits" id="fin"><h2>${mine.length ? 'That was you.' : 'Goodnight, everybody.'}</h2><dl>${list.map(([w, a, b, me]) => `<div class="${me ? 'me' : ''}"><dt>${esc(w)}</dt><dd>${esc(a)}${b ? `<small>${esc(b)}</small>` : ''}</dd></div>`).join('')}</dl>
      <p class="acts"><button class="btn" id="kb">Keep the bill</button><button class="btn quiet" id="kt">Keep the tape</button>${id ? '' : `<button class="btn quiet" data-act="morning">Wake up tomorrow</button>`}<button class="btn quiet" id="ag">Hear it again</button></p>
      ${!S.member ? '<p>Tomorrow there is a different play. <a href="#join">Get a line in it.</a></p>' : ''}</div>`;
    const f = $('#fin'); $('#kb').onclick = () => bill(p, list); $('#ag').onclick = () => { f.outerHTML = '<p class="fin" id="fin"></p>'; ended = false; stage.classList.remove('done'); pl.play(first); $('#pp').innerHTML = icon.pause; };
    $('#kt').onclick = async e => { const b = e.target; b.disabled = true; b.textContent = 'Winding the tape'; try { await hand(await Engine.tape(Engine.timeline(p, takes)), `bit-part-${p.id}.wav`); } catch (x) { toast('The tape jammed. Try again.'); } b.disabled = false; b.textContent = 'Keep the tape'; };
    scr.scrollTo({ top: f.offsetTop - 40, behavior: calm ? 'auto' : 'smooth' });
  }
  const pl = Engine.player(tl, tick, () => { $('#pp') && ($('#pp').innerHTML = icon.play); });
  const toggle = async () => { if (pl.on) pl.pause(); else { if (pl.now() >= tl.end - .1) return $('#ag')?.click(); await Engine.wake(); pl.play(); } $('#pp').innerHTML = pl.on ? icon.pause : icon.play; $('#pp').setAttribute('aria-label', pl.on ? 'Pause' : 'Play'); };
  const jump = t => { if (ended) { const f = $('#fin'); f.outerHTML = '<p class="fin" id="fin"></p>'; ended = false; stage.classList.remove('done'); } pl.seek(t); };
  up.onclick = async () => { await Engine.wake(); if (n !== ticket) return; $('#curt').remove(); pl.play(0); };
  $('#pp').onclick = toggle;
  $('#sk').oninput = e => { drag = true; $('#tm').textContent = mmss(e.target.value / 1000 * tl.end) + ' / ' + mmss(tl.end); };
  $('#sk').onchange = e => { drag = false; jump(Math.min(tl.end - .5, e.target.value / 1000 * tl.end)); };
  $('#mine').onclick = async () => { const t = pl.now(), m = mine.find(x => x.at - 7 > t) || mine[0]; await Engine.wake(); jump(Math.max(first, m.at - 7)); if (!pl.on) toggle(); };
  const key = e => { if (e.code === 'Space' && !/INPUT|BUTTON|A/.test(e.target.tagName) && !$('#curt')) { e.preventDefault(); toggle(); } };
  addEventListener('keydown', key); leave = () => removeEventListener('keydown', key);
}
/* A past play is heard with your voice in it, if you were ever in it. */
async function lastTakes(p) {
  for (let d = today() - (S.seen.includes(today()) ? 0 : 1); d >= 0; d--) if (playOn(d) === p) { const t = await takesOn(d); if (Object.keys(t).length) return t; }
  return {};
}

/* The bill, as a picture to keep. */
async function bill(p, list) {
  await Promise.all(['800 90px "Schibsted Grotesk"', '700 26px "Courier Prime"', '400 26px "Courier Prime"'].map(f => document.fonts.load(f)));
  const W = 1200, row = 46, H = Math.max(1500, 640 + list.length * row), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H;
  g.fillStyle = p.paper; g.fillRect(0, 0, W, H); g.fillStyle = p.ink; g.textBaseline = 'alphabetic';
  g.font = '800 34px "Schibsted Grotesk"'; g.fillText('Bit Part', 80, 100); g.textAlign = 'right'; g.fillText(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), W - 80, 100); g.textAlign = 'left';
  let s = 132; do { s -= 4; g.font = `800 ${s}px "Schibsted Grotesk"`; } while (g.measureText(p.title).width > W - 160); g.fillText(p.title, 74, 280);
  g.font = '400 28px "Courier Prime"'; g.fillText(p.set, 80, 345, W - 160); g.fillRect(80, 395, W - 160, 10);
  list.forEach(([who, a, b, me], i) => {
    const y = 470 + i * row;
    if (me) { g.fillStyle = p.mark; g.fillRect(60, y - 33, W - 120, row); g.fillStyle = p.ink; }
    g.font = `${me ? 700 : 400} 27px "Courier Prime"`; g.textAlign = 'left'; g.fillText(who, 80, y, 480); g.textAlign = 'right'; g.fillText(a + (b ? ', ' + b : ''), W - 80, y, 540);
  });
  g.textAlign = 'left'; g.font = '800 40px "Schibsted Grotesk"'; g.fillText('There are only small parts.', 80, H - 70);
  c.toBlob(b => hand(b, `bit-part-${p.id}-bill.png`), 'image/png');
}

/* ----- past plays ----- */
function past() {
  const d = today(), days = Array.from({ length: Math.max(3, Math.min(d + 1, 9)) }, (_, k) => d - k);
  const seen = new Set(), list = days.filter(x => { const id = playOn(x).id; if (seen.has(id)) return false; seen.add(id); return true; });
  main.innerHTML = `<section class="bills solo"><h1>Past plays</h1><p class="lede">Each one went out once, at nine, with everybody listening. These are the tapes. If you were in it, you are in it here.</p><div class="posters">${list.map(x => poster(x, x === d)).join('')}</div></section>`;
}

/* ----- the table read ----- */
let crew = ['', ''];
function tableRead() {
  if (table && !table.ready) return nextUp();
  main.innerHTML = `<section class="join"><div><h1>Fill a play from one room</h1><p class="lede">Pass one phone around. Everybody records their lines in secret, then you all sit down and hear what you have made.</p><p class="small">Part of Troupe. Open to everyone in this prototype.</p></div>
    <form id="tf"><fieldset><legend>Who is here?</legend><div id="crew"></div><button type="button" class="text" data-t="add">Add somebody</button></fieldset>
      <fieldset><legend>Pick a script by its colour</legend><div class="stocks">${PLAYS.map((p, i) => `<label for="s-${p.id}" style="--paper:${p.paper};--ink:${p.ink}"><input type="radio" name="s" id="s-${p.id}" value="${i}"${i === 1 ? ' checked' : ''}><span>${p.stock[0].toUpperCase() + p.stock.slice(1)}<small>${partsOf(p).length} parts</small></span></label>`).join('')}</div></fieldset>
      <button class="btn">Deal the lines</button></form></section>`;
  const draw = () => { $('#crew').innerHTML = crew.map((c, i) => `<div class="mate"><input id="c-${i}" aria-label="Person ${i + 1}" value="${esc(c)}" maxlength="30" placeholder="Person ${i + 1}">${crew.length > 1 ? `<button type="button" class="text" data-t="rm" data-i="${i}" aria-label="Remove person ${i + 1}">Remove</button>` : ''}</div>`).join(''); $('[data-t=add]').hidden = crew.length > 7; };
  draw(); const f = $('#tf');
  f.oninput = e => { const m = e.target.id.match(/^c-(\d+)/); if (m) crew[m[1]] = e.target.value; };
  f.onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; if (b.dataset.t === 'add') { crew.push(''); draw(); $('#c-' + (crew.length - 1)).focus(); } else { crew.splice(+b.dataset.i, 1); draw(); } };
  f.onsubmit = e => {
    e.preventDefault(); const who = crew.map((c, i) => c.trim() || `Person ${i + 1}`), play = PLAYS[new FormData(f).get('s')];
    // Lines that work blind go first; each person gets up to three.
    const parts = partsOf(play), pool = [...parts.filter(l => l.call).sort(() => Math.random() - .5), ...parts.filter(l => !l.call)].slice(0, Math.min(parts.length, who.length * 3));
    const hands = who.map(() => []); pool.forEach((l, i) => hands[i % who.length].push(l));
    table = { play, takes: {}, queue: who.flatMap((name, i) => hands[i].map((part, k) => ({ name, part, k, of: hands[i].length }))), ready: false };
    route();
  };
}
function nextUp() {
  const q = table.queue[0]; dress(table.play);
  const begin = () => booth({
    play: table.play, part: q.part, top: `<p class="when">Line ${q.k + 1} of ${q.of}</p><h1>${esc(q.name)}, you say this.</h1>`,
    done: take => { table.takes[q.part.i] = { ...take, name: q.name }; table.queue.shift(); if (!table.queue.length) { table.ready = true; go('show-table'); } else route(); }
  });
  if (q.k > 0) return begin();
  main.innerHTML = `<section class="solo pass"><h1>Hand the phone to ${esc(q.name)}</h1><p class="lede">Everybody else, look away. ${q.of > 1 ? `There are ${q.of} lines here` : 'There is one line here'}, and nobody else should hear ${q.of > 1 ? 'them' : 'it'} yet.</p><p class="acts"><button class="btn" id="ime">I'm ${esc(q.name)}</button><button class="btn quiet" id="quit">Call it off</button></p></section>`;
  $('#ime').onclick = () => { ticket++; begin(); }; $('#quit').onclick = () => { table = null; route(); };
}

/* ----- you ----- */
async function you() {
  const m = S.member, n = ticket; if (!m) return go('join');
  const parts = [];
  for (let d = today(); d >= 0 && parts.length < 60; d--) { const t = await takesOn(d); for (const i in t) parts.push([d, playOn(d), playOn(d).lines[i], t[i]]); }
  if (n !== ticket) return;
  main.innerHTML = `<section class="solo"><h1>${esc(m.name)}</h1><p class="lede">${PLANS[m.plan].name} member. ${parts.length ? `${parts.length} ${parts.length === 1 ? 'part' : 'parts'} to your name.` : 'No parts yet. Everyone starts somewhere.'}</p>
    <ul class="parts">${parts.map(([d, p, l, t]) => { const s = S.seen.includes(d); return `<li style="--paper:${p.paper};--ink:${p.ink};--mark:${p.mark}"><span>${esc(dateOf(d))}${t.standin ? ', by stand-in' : ''}</span><q>${esc(l.t)}</q><b>${s ? `${esc(l.who)}, <a href="#show-${p.id}">${esc(p.title)}</a>` : 'You find out at nine'}</b></li>`; }).join('')}</ul>
    ${parts.length ? '' : `<p class="acts"><a class="btn" href="#call">Take today's line</a></p>`}</section>
    <section class="cost"><h2>Your seat</h2>${plans()}</section>
    <section class="solo reset"><h2>Start over</h2><p>Forget my name and delete every recording in this browser.</p><button class="btn quiet" data-act="reset">Delete everything</button></section>`;
}

/* ---------- actions shared between pages ---------- */
const acts = {
  async take(b) { const v = await Engine.load('home'); await Engine.wake(); $$('#takes button').forEach(x => x.classList.toggle('on', x === b)); await Engine.once(v['take' + b.dataset.i], 'room'); b.classList.remove('on'); },
  plan(b) {
    wanted = b.dataset.plan;
    if (!S.member) return go('join');
    S.member.plan = wanted; save(); toast(`You're in ${PLANS[wanted].name} now. Nothing was charged.`);
    go(document.body.classList.contains('p-call') ? 'call' : 'you');
  },
  standby() { S.standby = true; save(); toast('The phone rings. Somebody has dropped out.'); route(); },
  sit() { go('show'); },
  morning() { S.skip++; save(); toast('Good morning. New day, new play.'); go('call'); },
  ics() {
    const c = curtain(), z = x => String(x).padStart(2, '0'), day = c.getFullYear() + z(c.getMonth() + 1) + z(c.getDate());
    hand(new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bit Part//EN', 'BEGIN:VEVENT', `UID:bit-part-${day}@bitpart.example`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${day}T210000`, 'DURATION:PT10M', 'RRULE:FREQ=DAILY', 'SUMMARY:Bit Part: curtain up', 'DESCRIPTION:Tonight\'s play. You might be in it.', 'BEGIN:VALARM', 'TRIGGER:-PT5M', 'ACTION:DISPLAY', 'DESCRIPTION:Five minutes to curtain', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')], { type: 'text/calendar' }), 'bit-part.ics');
  },
  async reset(b) {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Yes, delete it all'; return; }
    await store('readwrite', s => s.clear()); for (const k in memory) delete memory[k];
    S = { start: dayStart(), skip: 0, member: null, seen: [], swapped: {} }; table = null; save(); toast('All gone.'); go('home');
  }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) acts[b.dataset.act](b); });
addEventListener('hashchange', route);
save(); route();
}
