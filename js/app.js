/* The Obitual: pages, player, clippings. Content lives in content.js. */
{
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const main = $('#main'), by = Object.fromEntries(OBITS.map(o => [o.id, o]));
const num = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + ' million' : Math.round(n).toLocaleString('en-US');
const mins = s => s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min ${s % 60 ? s % 60 + ' sec' : ''}`;
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/* kept in this browser only */
let S = { respects: {}, book: {}, votes: {}, sorry: [], notices: [], mail: '' };
try { S = { ...S, ...JSON.parse(localStorage.obitual || '{}') }; } catch (e) {}
const save = () => { try { localStorage.obitual = JSON.stringify(S); } catch (e) { toast('This browser is not keeping records today.'); } };
let tt; const toast = t => { const e = $('#toast'); e.textContent = t; e.className = 'on'; clearTimeout(tt); tt = setTimeout(() => { e.className = ''; }, 4200); };
const hosted = window.claude?.use ? window.claude.use('downloads').catch(() => null) : null;
async function hand(canvas, filename) {
  let blob;
  try { blob = await new Promise((ok, no) => { try { canvas.toBlob(b => b ? ok(b) : no()); } catch (e) { no(e); } }); }
  catch (e) { return toast('Saving a clipping needs the site to be on a web address, not opened from a folder.'); }
  if (hosted) {
    const d = await Promise.race([hosted, new Promise(ok => setTimeout(ok, 3000, null))]);
    if (!d) return toast('Saving files is not available in this view.');
    try { await d.save({ filename, data: blob }); } catch (e) { toast('The clipping was not saved.'); } return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}

/* ---- pieces ---- */
const playIcon = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2.5l13 7.500-13 7.500z"/></svg>', pauseIcon = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 3h4v14H4zM12 3h4v14h-4z"/></svg>';
const pic = (img, alt = '') => `<img class="por" src="img/${img}.webp" alt="${esc(alt)}" width="1140" height="1140" loading="lazy">`;
const listen = o => `<button class="btn" data-play="${o.id}">${playIcon}<span>Listen, ${mins(LENGTHS[o.id] || 90)}</span></button>`;
const ad = i => { const a = ADS[i % ADS.length]; return `<aside class="ad" aria-label="Advertisement"><small>Advertisement</small><p class="line">${a.line}</p><p class="who">${a.who}</p><p class="sm">${a.small}</p></aside>`; };
const tile = o => `<a class="tile" href="#${o.id}" style="--c:${o.color}"><span class="plate">${pic(o.img)}</span><div><small>${o.kind}, ${o.age.toLowerCase()}</small><h3>${o.hed}</h3></div></a>`;
const yours = `<a class="tile yours" href="#notice"><h3>Something you loved is over. Tell us about it.</h3><span class="btn solid">Write a death notice</span></a>`;
const memo = t => `<p class="memo">${t}</p>`;
const PROD = ['No response.', 'Still no response.', 'The deceased is definitely deceased. Thank you for checking.', 'Please do not prod the deceased.', 'A form is available for prodding the deceased. You have not filled it in.', 'The form has been withdrawn, owing to demand.', 'The deceased has been moved to a quieter part of the page.'];
function month(from, i) { const y = +from.slice(0, 4), m = +from.slice(4) - 1 + i; return new Date(y, m, 1); }
const my = d => d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
function reading(key) {
  const r = VITALS[key]; if (!r) return null; const top = Math.max(...r.v), at = r.v.indexOf(top), now = r.v.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, r.v.length);
  return { ...r, top, at, now, pct: now / top * 100, peak: month(r.from, at), last: month(r.from, r.v.length - 1) };
}
function area(r, w = 600, h = 150, line) {
  const n = r.v.length - 1, x = i => i / n * w, y = v => h - 2 - v / r.top * (h - 8), pts = r.v.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${line ? `<polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="2.5" vector-effect="non-scaling-stroke"/>` : `<polygon points="0,${h} ${pts.join(' ')} ${w},${h}"/>`}</svg>`;
}
function vitals(o) {
  const r = o.data && reading(o.data); if (!r) return `<div class="vit"><h2>Vital signs</h2><p>No record was kept. It moved too fast.</p></div>`;
  const early = o.to < 2015.5, left = r.at / (r.v.length - 1) * 100;
  return `<div class="vit"><h2>Vital signs</h2><p>People reading its Wikipedia article each month.</p>
    <div class="chart" role="img" aria-label="Readership peaked at ${num(r.top)} in ${my(r.peak)} and is now about ${num(r.now)} a month."><span class="pk" style="${left > 60 ? `right:${100 - left}%;text-align:right` : `left:${left}%`}"><b>${num(r.top)}</b><br>${my(r.peak)}</span>${area(r)}</div>
    <p class="axis"><span>${r.from.slice(0, 4)}</span><span>${r.last.getFullYear()}</span></p>
    <p>${early ? `Visitors still come, about ${num(r.now)} a month. The record begins in ${r.from.slice(0, 4)}, after its best years.` : `Now about ${num(r.now)} a month, or ${r.pct < 1 ? 'less than 1' : Math.round(r.pct)} percent of its peak.`}</p></div>`;
}

/* ---- pages ---- */
let leave = () => {};
const pages = { home, corrections, 'life-support': ward, obituarium: hall, notice, advertise };
function route() {
  leave(); leave = () => {}; const h = location.hash.slice(1) || 'home'; if (h === 'main') return main.focus();
  document.body.dataset.page = by[h] ? 'obit' : pages[h] ? h : 'home'; $('#top').innerHTML = top(h); foot();
  const on = $('#top [aria-current]'); if (on) on.parentElement.scrollLeft = on.offsetLeft - 60;
  document.title = by[h] ? `${by[h].name}, obituary. The Obitual` : 'The Obitual';
  by[h] ? obit(by[h]) : (pages[h] || home)(); scrollTo(0, 0);
}
function top(h) {
  const d = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), l = (k, t) => `<a href="#${k}"${k === h ? ' aria-current="page"' : ''}>${t}</a>`;
  return `<div class="ears"><span>${d}</span><span>News of the recently over</span></div><a class="mast" href="#home">The Obitual</a>
  <nav aria-label="Sections">${l('home', 'Obituaries')}${l('corrections', 'Corrections')}${l('life-support', 'Life support')}${l('obituarium', 'Obituarium')}${l('notice', 'Write a death notice')}</nav>`;
}
function foot() {
  $('#foot').innerHTML = `<div class="grid"><div><p class="mast">The Obitual</p><p>We bury things, never people. The facts here are true and link to their sources. The tone is our own fault.</p></div>
  <nav aria-label="Footer"><a href="#home">Obituaries</a><a href="#corrections">Corrections</a><a href="#life-support">Life support</a><a href="#obituarium">Obituarium</a><a href="#notice">Write a death notice</a><a href="#advertise">Advertise</a></nav>
  <p class="sm">Working prototype. The advertisers are invented and Obit Player uses synthetic voices. Votes, signatures and notices stay in your browser. Readership figures are from Wikimedia.</p></div>`;
}

function home() {
  const [a, ...rest] = OBITS, k = Math.floor(Date.now() / 864e5) % CORRECTIONS.length;
  main.innerHTML = `
  <article class="lead" style="--c:${a.color}"><a href="#${a.id}" class="art" tabindex="-1" aria-hidden="true">${pic(a.img).replace('lazy', 'eager')}</a>
    <div><h1><a href="#${a.id}">${a.hed}</a></h1><p class="dek">${a.dek}</p><p class="acts"><a class="btn solid" href="#${a.id}">Read the obituary</a>${listen(a)}</p></div></article>
  <section class="dead"><h2>Also departed</h2><div class="tiles">${rest.slice(0, 7).map(tile).join('')}</div></section>
  ${memo('This notice has been placed here by the Department of Small Notices, to stop the obituaries from touching the advertisement.')}
  ${ad(0)}
  <section class="fix one"><div id="onefix">${fixOne(k)}</div><p class="acts"><button class="btn" id="another">Correct something else</button><a class="btn" href="#corrections">All ${CORRECTIONS.length} corrections</a></p></section>
  ${memo('The Department of Small Notices apologizes for its previous notice, which was larger than permitted. This one has been measured by a man named Colin.')}
  <section class="dead"><div class="tiles">${rest.slice(7).map(tile).join('')}${yours}</div></section>
  <section class="life"><h2>On life support</h2><p class="dek">These could go at any time. The family has asked for your opinion.</p>${wardRows(4)}<p class="acts"><a class="btn" href="#life-support">Visit the ward</a></p></section>
  <section class="back"><h2>We were wrong. They got better.</h2><p class="dek">The Obitual retracts the following obituaries in full.</p><div class="ret">${BACK.map(b => `<article>${b.img ? `<div class="disc" style="--c:${b.color}">${pic(b.img)}</div>` : ''}<div class="tx2"><h3>${b.name}</h3><p class="gone">${b.gone}</p><p>${b.back}</p><p class="nb">${b.note}</p><a class="src" href="${b.src}">Source</a></div></article>`).join('')}</div></section>
  ${S.notices.length ? `<section class="dead"><h2>Your notices</h2><ul class="mine">${S.notices.map((n, i) => `<li style="--c:${n.color}"><b>${esc(n.name)}</b> ${esc(n.cause ? 'Cause: ' + n.cause : '')}<button class="tx" data-un="${i}">Withdraw</button></li>`).join('')}</ul></section>` : ''}
  ${memo('The Department of Small Notices has been closed. It is survived by this notice, and by Colin.')}
  <section class="sub"><div><h2>One death a day, before breakfast</h2><p class="dek">The morning email. One obituary, one correction, no flowers.</p></div>${S.mail ? `<p class="dek">You are on the list, ${esc(S.mail)}. <button class="tx" id="unsub">Take me off</button></p>` : `<form id="sub"><label for="em">Your email</label><div><input id="em" name="em" type="email" required autocomplete="email" placeholder="you@example.com"><button class="btn solid">Send it to me</button></div><p class="sm">Prototype: nothing is sent, and your address stays in this browser.</p></form>`}</section>`;
  let i = k; $('#another').onclick = () => { i = (i + 1) % CORRECTIONS.length; $('#onefix').innerHTML = fixOne(i); };
  if ($('#sub')) $('#sub').onsubmit = e => { e.preventDefault(); S.mail = $('#em').value; save(); route(); toast('Thank you. We are sorry we had to meet like this.'); };
  if ($('#unsub')) $('#unsub').onclick = () => { S.mail = ''; save(); route(); };
  $$('[data-un]').forEach(b => { b.onclick = () => { S.notices.splice(+b.dataset.un, 1); save(); route(); }; });
  wardVotes();
}
const fixOne = i => { const c = CORRECTIONS[i]; return `<p class="kick">We regret the error</p><p class="wrong"><s>${c[0]}</s></p><p class="right">${c[1]}</p><p class="to">We apologize to ${c[2]}.</p>`; };

function obit(o) {
  const i = OBITS.indexOf(o), next = OBITS[(i + 1) % OBITS.length], prev = OBITS[(i + OBITS.length - 1) % OBITS.length];
  main.innerHTML = `<article class="obit" style="--c:${o.color}">
    <header><div class="art"><button class="prod" id="prod" aria-label="Prod the deceased">${pic(o.img, 'Engraved portrait of ' + o.name).replace('lazy', 'eager')}</button><p id="prodn" role="status">Do not prod the deceased.</p></div><div><h1>${o.hed}</h1><p class="dek">${o.dek}</p><p class="acts">${listen(o)}<button class="btn" id="clip">Save the clipping</button></p></div></header>
    <dl class="facts"><div><dt>Born</dt><dd>${o.born}</dd></div><div><dt>Died</dt><dd>${o.died}</dd></div><div><dt>Age</dt><dd>${o.age}</dd></div><div><dt>Cause</dt><dd>${o.cause}</dd></div></dl>
    <div class="read"><div class="text">${o.body.map(p => `<p>${p}</p>`).join('')}<a class="src" href="${o.src}">Source</a></div>
      <aside>${vitals(o)}<div><h2>Survived by</h2><p>${o.kin}</p></div><div><h2>In lieu of flowers</h2><p>${o.flowers}</p></div></aside></div>
    <section class="wake"><div class="pay"><h2>Pay your respects</h2><button class="eff" id="eff" aria-label="Pay respects"><b>F</b></button><p id="effn" role="status"></p></div>
      <div class="book"><h2>Guest book</h2><form id="gb"><label for="gm">Share a memory of ${o.name}</label><textarea id="gm" name="gm" rows="3" maxlength="400" required placeholder="We were close, for about a month."></textarea><label for="gn">Signed</label><div><input id="gn" name="gn" maxlength="40" placeholder="A friend"><button class="btn solid">Sign the book</button></div></form><ul id="gl"></ul></div></section></article>
  ${ad(i + 1)}
  <nav class="next" aria-label="More obituaries">${tile(prev)}${tile(next)}</nav>`;
  const eff = () => { const n = S.respects[o.id] || 0; $('#effn').textContent = n ? `You have paid your respects ${n === 1 ? 'once' : n + ' times'}.${n > 9 ? ' It would have been embarrassed.' : ''}` : 'Press F, or the button.'; }; eff();
  const pay = () => { S.respects[o.id] = (S.respects[o.id] || 0) + 1; save(); eff(); const b = $('#eff'); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); };
  $('#eff').onclick = pay; const key = e => { if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) pay(); };
  addEventListener('keydown', key); leave = () => removeEventListener('keydown', key);
  const list = () => { const g = S.book[o.id] || []; $('#gl').innerHTML = g.length ? g.map((x, k) => `<li><p>${esc(x.t)}</p><span>${esc(x.n || 'A friend')}</span><button class="tx" data-rm="${k}">Remove</button></li>`).join('') : '<li class="none">Nobody has signed yet. It is always hardest to go first.</li>'; }; list();
  $('#gl').onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { S.book[o.id].splice(+b.dataset.rm, 1); save(); list(); } };
  $('#gb').onsubmit = e => { e.preventDefault(); const t = $('#gm').value.trim(); if (!t) return; (S.book[o.id] ||= []).unshift({ t, n: $('#gn').value.trim() }); save(); $('#gm').value = ''; list(); };
  let pr = 0; $('#prod').onclick = () => { const i = Math.min(pr++, 7), b = $('#prod'); if (i === 7) { pr = 0; b.className = 'prod'; $('#prodn').textContent = 'The deceased is back, and would like it known that it was not worried.'; return; }
    $('#prodn').textContent = PROD[i]; b.className = 'prod'; void b.offsetWidth; b.className = 'prod ' + (i === 6 ? 'gone-off' : i % 2 ? 'jolt2' : 'jolt'); };
  $('#clip').onclick = async () => { const c = document.createElement('canvas'); await clipping(c, { name: o.name, img: o.img, color: o.color, hed: o.hed, lines: [['Born', o.born], ['Died', o.died], ['Cause', o.cause], ['Survived by', o.kin]] }); hand(c, `the-obitual-${o.id}.png`); };
}

function corrections() {
  const kinds = ['All', ...new Set(CORRECTIONS.map(c => c[3]))]; let on = 'All';
  main.innerHTML = `<section class="fix all"><h1>We regret the errors</h1><p class="dek">Not only ours. Yours, your uncle’s and the internet’s. Mark the ones you have personally repeated.</p>
    <div class="chips" role="group" aria-label="Show">${kinds.map(k => `<button data-k="${k}" aria-pressed="${k === on}">${k}</button>`).join('')}</div><ol id="cl"></ol></section>
    <div class="debt" id="debt"></div>${ad(2)}`;
  const draw = () => { $('#cl').innerHTML = CORRECTIONS.map((c, i) => on !== 'All' && c[3] !== on ? '' : `<li><p class="wrong"><s>${c[0]}</s></p><div><p>${c[1]}</p><p class="to">We apologize to ${c[2]}. <a class="src" href="${c[4]}">Source</a></p></div><button class="btn" data-s="${i}" aria-pressed="${S.sorry.includes(i)}">${S.sorry.includes(i) ? 'I said this' : 'Did you say this?'}</button></li>`).join(''); };
  const debt = () => { const n = S.sorry.length; $('#debt').innerHTML = n ? `<p>You owe <b>${n}</b> ${n === 1 ? 'apology' : 'apologies'}.</p><button class="btn" id="letter">Save my apology</button>` : `<p>You owe no apologies. We find that hard to believe.</p>`; $('#debt').classList.toggle('stick', n > 0); if (n) $('#letter').onclick = async () => { const c = document.createElement('canvas'); await letter(c); hand(c, 'the-obitual-apology.png'); }; };
  draw(); debt();
  $('.chips').onclick = e => { const b = e.target.closest('button'); if (!b) return; on = b.dataset.k; $$('.chips button').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); };
  $('#cl').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; const i = +b.dataset.s, k = S.sorry.indexOf(i); k < 0 ? S.sorry.push(i) : S.sorry.splice(k, 1); save(); b.setAttribute('aria-pressed', k < 0); b.textContent = k < 0 ? 'I said this' : 'Did you say this?'; debt(); };
}

const wardRows = n => `<ul class="ward">${WARD.slice(0, n).map(w => { const r = reading(w.data), v = S.votes[w.name]; return `<li><div class="nm"><h3>${w.name}</h3><p>${w.note}</p></div><div class="pulse">${r ? `${area(r, 400, 60, true)}<p>${r.pct > 60 ? 'Strong pulse' : r.pct > 25 ? 'Steady pulse' : r.pct > 10 ? 'Weak pulse' : 'Barely a pulse'}, ${r.pct < 1 ? 'under 1' : Math.round(r.pct)}% of its ${r.peak.getFullYear()} peak</p>` : '<p>The monitor is being repaired.</p>'}</div>
  <div class="vote" role="group" aria-label="${w.name}"><button class="btn" data-v="go" data-w="${w.name}" aria-pressed="${v === 'go'}">Let it go</button><button class="btn" data-v="stay" data-w="${w.name}" aria-pressed="${v === 'stay'}">Keep trying</button></div></li>`; }).join('')}</ul>`;
function wardVotes() { $$('.vote button').forEach(b => { b.onclick = () => { const { v, w } = b.dataset; S.votes[w] = S.votes[w] === v ? undefined : v; save(); $$('button', b.parentElement).forEach(x => x.setAttribute('aria-pressed', S.votes[w] === x.dataset.v)); toast(!S.votes[w] ? 'Your vote has been withdrawn.' : v === 'go' ? 'Noted. We have started the obituary.' : 'Noted. We will give it another year.'); }; }); }
function ward() {
  main.innerHTML = `<section class="life"><h1>On life support</h1><p class="dek">Each patient is wired to its own Wikipedia readership. Below a tenth of its peak, we send for the family. Several of these should have been pronounced already, but somebody always wants to give it another day.</p>${wardRows(99)}</section>
  <section class="sub"><div><h2>Is somebody missing?</h2><p class="dek">If you already know how it ends, write it up yourself.</p></div><p><a class="btn solid" href="#notice">Write a death notice</a></p></section>`; wardVotes();
}

function hall() {
  const list = [...OBITS].sort((a, b) => a.from - b.from), A = 1985, B = 2027, x = y => (y - A) / (B - A) * 100;
  main.innerHTML = `<section class="hall"><h1>The Obituarium</h1><p class="dek">Everyone we have buried, laid out by the years they had. The penny had a head start, and runs off the edge of the page. The ice buckets had one summer.</p>
    <div class="plot"><div class="years" aria-hidden="true">${[1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2025].map(y => `<span style="left:${x(y)}%">${y}</span>`).join('')}</div>
    <ol>${list.map(o => { const r = x(o.to), flip = x(o.from) > 52, inn = !flip && r > 72; return `<li><a href="#${o.id}" aria-label="${o.name}, ${o.since || Math.floor(o.from)} to ${Math.floor(o.to)}"><span class="bar" style="left:${x(o.from)}%;width:${Math.max(.7, r - x(o.from))}%;background:${o.color}"></span><span class="lb${flip ? ' fl' : inn ? ' in' : ''}" style="${inn ? `left:${x(o.from)}%` : flip ? `right:${100 - x(o.from)}%` : `left:${r}%`}">${o.name} <small>${Math.floor(o.from) === Math.floor(o.to) ? Math.floor(o.from) : (o.since || Math.floor(o.from)) + ' to ' + Math.floor(o.to)}</small></span></a></li>`; }).join('')}</ol></div>
    <p class="sm">Companies and products are shown with their official dates. Crazes are pronounced by the Death Desk, from readership where there is a record and by estimate where there is not.</p></section>
  <section class="dead"><h2>Pay a visit</h2><div class="tiles">${list.map(tile).join('')}${yours}</div></section>`;
}

/* ---- write your own ---- */
let N = { name: 'My gym membership', born: 'January 2', died: 'January 19', cause: 'A slight drizzle', kin: 'one water bottle and a direct debit', flowers: 'Please take the stairs.', did: 'made me feel like a different person for seventeen days', img: 'urn', color: '#dfb950' };
const caps = t => t.split(' ').map((w, i, a) => i && i < a.length - 1 && /^(a|an|the|and|but|or|for|of|in|on|at|to|by|as|with|from)$/i.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const headline = n => `${caps(n.name || 'The Deceased')}, ${n.did ? 'Which ' + caps(n.did) + ', ' : ''}Dies`;
function notice() {
  const f = (id, l, ph, max = 70) => `<label for="n-${id}">${l}<input id="n-${id}" data-f="${id}" value="${esc(N[id])}" maxlength="${max}" placeholder="${ph}"></label>`;
  main.innerHTML = `<section class="write"><div><h1>Write a death notice</h1><p class="dek">For the haircut, the app, the group chat, the phase. Things only, please. We do not bury people.</p>
    <form id="nf">${f('name', 'Who has died?', 'My gym membership', 40)}${f('did', 'It will be remembered as something which...', 'made me feel like a different person')}<div class="two">${f('born', 'Born', '2019', 30)}${f('died', 'Died', 'Last Tuesday', 30)}</div>${f('cause', 'Cause of death', 'A slight drizzle')}${f('kin', 'Survived by', 'one water bottle')}
      <fieldset><legend>Portrait</legend><div class="pick">${['urn', ...OBITS.map(o => o.img), 'record'].map(i => `<label for="p-${i}"><input type="radio" name="img" id="p-${i}" value="${i}"${N.img === i ? ' checked' : ''}><img src="img/${i}.webp" alt="${i}"></label>`).join('')}</div></fieldset>
      <fieldset><legend>Color</legend><div class="pick sw">${['#dfb950', '#dd6a4b', '#c97391', '#e3b0bd', '#a9a1d6', '#8fb6d3', '#86b59b', '#c3cace'].map((c, i) => `<label for="c-${i}" style="background:${c}"><input type="radio" name="color" id="c-${i}" value="${c}" aria-label="Color ${i + 1}"${N.color === c ? ' checked' : ''}></label>`).join('')}</div></fieldset></form></div>
    <div class="prev"><canvas id="cv" role="img"></canvas><p class="acts"><button class="btn solid" id="ns">Save the clipping</button><button class="btn" id="np">Print it in the paper</button></p><p class="sm">Printed notices appear on your own front page.</p></div></section>`;
  let t; const draw = () => { clipping($('#cv'), { ...N, hed: headline(N), lines: [['Born', N.born], ['Died', N.died], ['Cause', N.cause], ['Survived by', N.kin]].filter(x => x[1]) }); $('#cv').setAttribute('aria-label', headline(N)); }; draw();
  $('#nf').oninput = e => { const x = e.target; if (x.dataset.f) N[x.dataset.f] = x.value.trim(); else N[x.name] = x.value; clearTimeout(t); t = setTimeout(draw, 120); }; $('#nf').onsubmit = e => e.preventDefault();
  $('#ns').onclick = () => { draw(); setTimeout(() => hand($('#cv'), 'the-obitual-notice.png'), 200); };
  $('#np').onclick = () => { if (!N.name) return $('#n-name').focus(); S.notices.unshift({ name: N.name, cause: N.cause, color: N.color }); S.notices.length = Math.min(S.notices.length, 12); save(); location.hash = 'home'; toast('It has been printed. We are sorry for your loss.'); };
  leave = () => clearTimeout(t);
}
const cache = {}, image = n => cache[n] ||= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `img/${n}.webp`; });
const fonts = () => Promise.all(['400 80px "Libre Caslon Display"', '400 30px Newsreader', 'italic 400 28px Newsreader'].map(f => document.fonts.load(f)));
function wrap(g, t, w) { const o = []; let l = ''; for (const x of String(t).split(/\s+/)) { const n = l ? l + ' ' + x : x; if (g.measureText(n).width > w && l) { o.push(l); l = x; } else l = n; } return l ? [...o, l] : o; }
async function clipping(c, d) {
  const [im] = await Promise.all([image(d.img), fonts()]); const W = 1080, H = 1350, g = c.getContext('2d'); c.width = W; c.height = H;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.fillRect(14, 14, W - 28, H - 28); g.strokeStyle = g.fillStyle = '#000'; g.lineWidth = 1.5; g.strokeRect(24, 24, W - 48, H - 48); g.textAlign = 'center'; g.font = '400 78px "Libre Caslon Display"'; g.fillText('The Obitual', W / 2, 112); g.fillRect(65, 144, W - 130, 1.5);
  let s = 88, L; do { s -= 4; g.font = `400 ${s}px "Libre Caslon Display"`; L = wrap(g, d.hed, W - 130); } while (L.length > 3 && s > 44); L = L.slice(0, 5);
  const lh = s * 1.06, facts = d.lines.map(([k, v]) => { g.font = '400 31px Newsreader'; return [k, wrap(g, v, W - 330).slice(0, 2)]; }), fh = facts.reduce((a, f) => a + f[1].length * 38 + 12, 0), base = H - 66 - fh, hy = base - 34 - L.length * lh;
  g.fillStyle = d.color; g.fillRect(65, 172, W - 130, hy - 172 - 24); const q = Math.min(W - 130, hy - 172), box = hy - 196; g.save(); g.beginPath(); g.rect(65, 172, W - 130, box); g.clip(); const z = Math.min(q * 1.06, box * 1.18); g.drawImage(im, W / 2 - z / 2, 172 + box / 2 - z / 2, z, z); g.restore();
  g.fillStyle = '#000'; g.textAlign = 'left'; g.font = `400 ${s}px "Libre Caslon Display"`; L.forEach((l, i) => g.fillText(l, 65, hy + s * .82 + i * lh)); g.fillRect(65, base - 16, W - 130, 1.5);
  let y = base + 24; for (const [k, v] of facts) { g.font = 'italic 400 31px Newsreader'; g.fillText(k, 65, y); g.font = '400 31px Newsreader'; v.forEach((l, i) => g.fillText(l, 262, y + i * 38)); y += v.length * 38 + 12; }
}
async function letter(c) {
  await fonts(); const W = 1080, g = c.getContext('2d'); c.width = W; c.height = 10; g.font = '400 34px Newsreader'; const all = S.sorry.map(i => CORRECTIONS[i]), rows = all.map(x => wrap(g, x[0], W - 220)), H = Math.max(1350, 720 + rows.reduce((a, r) => a + r.length * 46 + 14, 0)); c.height = H;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.fillRect(14, 14, W - 28, H - 28); g.strokeStyle = g.fillStyle = '#000'; g.lineWidth = 1.5; g.strokeRect(24, 24, W - 48, H - 48); g.font = '400 78px "Libre Caslon Display"'; g.textAlign = 'center'; g.fillText('The Obitual', W / 2, 112); g.fillRect(65, 144, W - 130, 1.5); g.textAlign = 'left'; g.font = '400 100px "Libre Caslon Display"'; g.fillText('I regret the ' + (all.length === 1 ? 'error' : 'errors'), 80, 290); g.font = '400 34px Newsreader'; let y = 365;
  for (const l of wrap(g, 'At one time or another, at dinner, with great confidence, I have told people that:', W - 160)) { g.fillText(l, 80, y); y += 46; } y += 24;
  rows.forEach(r => { r.forEach(l => { g.fillStyle = '#000'; g.fillText(l, 110, y); g.fillStyle = '#b3122b'; g.fillRect(106, y - 12, g.measureText(l).width + 8, 2.5); y += 46; }); y += 14; }); g.fillStyle = '#000'; y += 16;
  for (const l of wrap(g, 'None of this is so. I apologize to those I told, and to those who told me I was wrong and were asked to leave.', W - 160)) { g.fillText(l, 80, y); y += 46; } y += 80; g.fillRect(80, y, 460, 2); g.font = 'italic 400 31px Newsreader'; g.fillText('Signed', 80, y + 38);
}

/* ---- for sponsors ---- */
function advertise() {
  main.innerHTML = `<section class="hall"><h1>Be there at the end</h1><p class="dek">The Obitual is free to read. It is paid for by people with something to sell to anyone who has ever owned a fidget spinner.</p></section>
  <section class="offers">${[['Sponsor a death', '#dd6a4b', 'spinner', 'One obituary, one sponsor. Your name on the page, at the end of the reading in Obit Player and on every clipping that is shared.'], ['The morning email', '#8fb6d3', 'phone', 'One advertiser a day in front of people who have only just woken up and are already thinking about 2014.'], ['In Memoriam', '#dfb950', 'urn', 'The year-end edition, with everything we lost, in print and in a live reading. One presenting sponsor. Black tie.'], ['Nostalgia, by numbers', '#86b59b', 'vine', 'What people mourn, defend and want back, from votes, guest books and notices. In totals only, never by name.']].map(([h, c, i, t]) => `<article style="--c:${c}"><span class="plate">${pic(i)}</span><h2>${h}</h2><p>${t}</p></article>`).join('')}</section>
  <section class="fix one"><p class="kick">House rules</p><p class="right">Advertising is always marked. No sponsor can buy an obituary, delay one, or bring anybody back.</p></section>`;
}

/* ---- Obit Player ---- */
const au = new Audio(); au.preload = 'none'; let cur = null;
function play(id) {
  if (cur === id) return au.paused ? au.play().catch(() => {}) : au.pause();
  cur = id; const o = by[id]; au.src = `audio/${id}.mp3`; au.play().catch(e => { if (e.name !== 'AbortError') toast('The reading could not start. Try again.'); });
  const p = $('#player'); p.hidden = false; document.body.classList.add('playing'); p.style.setProperty('--c', o.color);
  p.innerHTML = `<div class="art">${pic(o.img)}</div><button id="pp" class="pp" aria-label="Pause">${pauseIcon}</button><div class="now"><p><b>Obit Player</b> <a href="#${id}">${o.name}</a></p><input type="range" id="pk" min="0" max="1000" value="0" aria-label="Place in the reading"></div><span id="pt"></span><button class="tx" id="pn">Next</button><button class="tx" id="px">Close</button>`;
  $('#pp').onclick = () => play(cur); $('#pn').onclick = skip; $('#px').onclick = () => { au.pause(); cur = null; p.hidden = true; document.body.classList.remove('playing'); mark(); }; $('#pk').oninput = e => { if (au.duration) au.currentTime = e.target.value / 1000 * au.duration; }; mark();
}
const skip = () => play(OBITS[(OBITS.findIndex(o => o.id === cur) + 1) % OBITS.length].id);
function mark() { const on = cur && !au.paused; if ($('#pp')) { $('#pp').innerHTML = on ? pauseIcon : playIcon; $('#pp').setAttribute('aria-label', on ? 'Pause' : 'Play'); } $$('[data-play]').forEach(b => { const me = b.dataset.play === cur && on; b.innerHTML = `${me ? pauseIcon : playIcon}<span>${me ? 'Pause the reading' : `Listen, ${mins(LENGTHS[b.dataset.play] || 90)}`}</span>`; }); }
au.onplay = au.onpause = mark; au.onended = skip; au.ontimeupdate = () => { if ($('#pk') && au.duration) { if (document.activeElement !== $('#pk')) $('#pk').value = au.currentTime / au.duration * 1000; $('#pt').textContent = `${fmt(au.currentTime)} / ${fmt(au.duration)}`; } };
document.addEventListener('click', e => { const b = e.target.closest('[data-play]'); if (b) play(b.dataset.play); });
addEventListener('hashchange', () => { route(); mark(); }); route();
}
