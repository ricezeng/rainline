// The sheet with quests, records and the save, and the card that says how a quest or race went.
// Names and codes can come from other people, so everything here is put on the page as plain text, never as HTML.
import { PRICE, CARS, BOARDS, Save, cleanName } from './save.js';
import { QUESTS, LOW, goalText, rank } from './quests.js';
import { RIVALS } from './rivals.js';
import { FIRST, STAR } from './events.js';
import { SPECS } from './physics.js';
import { clock } from './hud.js';
import { store } from './util.js';
import { isTouch } from './quality.js';

const $ = s => document.querySelector(s), num = v => Math.round(v).toLocaleString('en-AU'), ORD = ['1st', '2nd', '3rd', '4th'];
const el = (tag, o = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(o)) if (k in n) n[k] = v; else n.setAttribute(k, v); n.append(...kids.filter(k => k || k === 0)); return n; };
const starRow = n => el('span', { className: 'stars', role: 'img', 'aria-label': `${n} of 3 stars` }, ...[0, 1, 2].map(i => el('i', { className: i < n ? 'on' : '' }, '★')));
const show = (id, v) => BOARDS[id].low ? clock(v) : `${num(v)} points`;

export class Panels {
  // g: { save, G, sound, hud, start(id), paint(name), paints, look(car), go }
  constructor(g) {
    this.g = g; this.tab = null; this.root = $('#sheet'); this.page = $('#page'); for (const b of document.querySelectorAll('#tabs button')) b.onclick = () => { g.sound.click(); this.open(b.dataset.t); }; $('#s-close').onclick = () => { g.sound.click(); this.close(); };
    this.root.addEventListener('keydown', e => { if (e.key !== 'Tab') return; const f = [...this.root.querySelectorAll('button:not(:disabled), input')], i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { f.at(e.shiftKey ? -1 : 0).focus(); e.preventDefault(); } }); // keep the Tab key inside the sheet
  }
  get on() { return !!this.tab; }
  open(tab, note) {
    if (!this.tab) this.from = document.activeElement; const fresh = this.tab !== tab; this.tab = tab; this.note = note || null; this.root.hidden = false; for (const b of document.querySelectorAll('#tabs button')) b.setAttribute('aria-pressed', b.dataset.t === tab); this.draw(); if (fresh) { this.page.scrollTop = 0; $(`#tabs [data-t=${tab}]`).focus({ preventScroll: true }); }
  }
  close() { if (!this.tab) return; this.tab = null; this.root.hidden = true; if (this.from?.isConnected) this.from.focus({ preventScroll: true }); this.from = null; }
  draw() { if (!this.tab) return; $('#s-purse').textContent = `${num(this.g.save.points)} points`; this.page.replaceChildren(...this[this.tab]()); }

  // ---------------------------------------------------------------- quests
  quests() {
    const { save, start, paints } = this.g, dot = n => el('i', { className: 'dot', style: `background:${paints[n].css}` }), go = (id, name) => el('button', { className: 'main', onclick: () => start(id), 'aria-label': `Start ${name}` }, 'Start');
    const row = (id, name, brief, stars, next) => el('li', {}, el('div', {}, el('h2', {}, name, stars), el('p', {}, brief), el('small', {}, ...next)), go(id, name));
    return [el('ul', { className: 'quests' }, ...QUESTS.map(q => { const n = save.stars(q.id); return row(q.id, q.name, q.brief, starRow(n), !n ? [`Finish it for ${num(FIRST)} points and `, dot(q.paint), ` ${paints[q.paint].name} paint. One star: ${goalText(q, 0)}`] : n < 3 ? [`${n === 1 ? 'Two' : 'Three'} stars: ${goalText(q, n)}, for ${STAR} more points`] : [`All done: ${goalText(q, 2)}`]); }),
      row('race', 'River race', 'Once round the river against three drivers, over both bridges.', save.data.races ? el('span', { className: 'tally' }, `won ${save.data.wins} of ${save.data.races}`) : '', save.data.wins ? [`2,000 points for a win${save.best('race') ? '. Your best time is ' + clock(save.best('race')) : ''}`] : ['Win it for 2,000 points and ', dot('gold'), ' Gold paint']),
      row('lap', 'Timed lap', '4 km through all three districts, against the ghost car of your own best lap.', '', [save.best('lap') ? `Your best lap: ${clock(save.best('lap'))}` : 'Your first lap becomes the ghost to beat']))];
  }

  // ---------------------------------------------------------------- records
  records() {
    const { save } = this.g, name = el('input', { type: 'text', maxLength: 12, value: save.data.name, placeholder: 'You', autocomplete: 'off', spellcheck: false, id: 'r-name' }); name.oninput = () => { save.data.name = cleanName(name.value); save.write(); for (const c of this.page.querySelectorAll('.mine .who')) c.textContent = save.data.name || 'You'; }; name.onkeydown = e => { if (e.key === 'Enter') name.blur(); }; name.onblur = () => { name.value = save.data.name; };
    const board = id => { const list = save.board(id, RIVALS), mine = save.best(id), next = save.next(id, RIVALS); return el('section', {}, el('h2', {}, BOARDS[id].name), el('ol', {}, ...list.map((r, i) => el('li', { className: r.who === 'me' ? 'mine' : r.who }, el('b', {}, String(i + 1)), el('span', { className: 'who' }, r.name), el('span', { className: 'car' }, r.who === 'rival' ? 'game driver' : r.who === 'friend' ? 'friend' : SPECS[r.car].name), el('span', { className: 'v' }, show(id, r.v).replace(' points', ''))))),
      el('small', {}, !mine ? { lap: 'Drive through the glowing gate at the Docks to start a lap.', race: 'Finish a River race to get on this board.', slide: 'Turn hard at speed and hold the slide.' }[id] : next ? `Next to beat: ${next.name}, ${show(id, next.v)}` : 'Nobody is ahead of you.'), mine ? this.sender('Send a challenge', () => this.dare(id)) : ''); };
    return [this.note ? el('p', { className: 'news' }, ...[].concat(this.note)) : '', el('p', { className: 'name' }, el('label', { htmlFor: 'r-name' }, 'Your name on the boards'), name), el('div', { className: 'boards' }, ...['lap', 'race', 'slide'].map(board)), el('small', { className: 'foot' }, 'These boards are only on this device. Game drivers are part of the game. Friends appear when you open a challenge link from them.')].filter(Boolean);
  }
  dare(id) { const { save } = this.g, v = save.best(id); return { text: { lap: `Beat my lap of ${clock(v)} in Rainline`, race: `I finished the River race in ${clock(v)}. Can you beat it in Rainline?`, slide: `I scored ${num(v)} points with one slide in Rainline. Your turn` }[id], hash: 'beat=' + save.dare(id) }; }
  link(hash) { return location.href.split('#')[0] + '#' + hash; }
  // a button that shares or copies a link and says what happened; if neither works, the link appears so it can be copied by hand
  sender(label, what, cls = '') {
    const b = el('button', { className: cls }, label), box = el('div', { className: 'send' }, b); b.onclick = async () => {
      const { text, hash } = what(), url = this.link(hash), say = t => { b.textContent = t; clearTimeout(b.t); b.t = setTimeout(() => { b.textContent = label; }, 2200); }; this.g.sound.click(); if (text && isTouch() && navigator.share) { try { await navigator.share({ title: 'Rainline', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(text ? `${text}: ${url}` : url); say('Link copied'); } catch { const i = el('input', { type: 'text', readOnly: true, value: url, 'aria-label': 'Link to copy' }); box.replaceChildren(el('small', {}, 'Copy this link:'), i); i.focus(); i.select(); }
    }; return box;
  }

  // ---------------------------------------------------------------- the save
  save() {
    const { save, G } = this.g, about = d => `${num(Math.max(0, d.earned - d.cars.reduce((s, n) => s + PRICE[n], 0)))} points, ${d.cars.length} ${d.cars.length > 1 ? 'cars' : 'car'}, ${Object.values(d.quests).filter(Boolean).length} of ${QUESTS.length} quests`, out = el('p', { className: 'news', role: 'status', hidden: true }), say = (...t) => { out.hidden = false; out.replaceChildren(...t); };
    const ask = d => say(`This save has ${about(d)}. Loading it keeps the best of both, so nothing here is lost. `, el('button', { className: 'main', onclick: () => { save.merge(d); this.g.sound.win(); this.open('save', `Loaded. You now have ${about(save.data)}.`); } }, 'Load it')), box = el('input', { type: 'text', placeholder: 'Paste a save link or code', autocomplete: 'off', spellcheck: false, 'aria-label': 'Save link or code' });
    const read = () => { const d = Save.read(box.value); if (d) ask(d); else say(box.value.trim() ? 'That is not a complete save link. Copy the whole link and paste it again.' : 'Paste a save link or code first.'); }; box.onkeydown = e => { if (e.key === 'Enter') read(); };
    const wipe = el('button', { className: 'wipe' }, 'Start over'); wipe.onclick = () => say('This removes your points, cars, paints, quests and records from this device. It cannot be undone. ', el('button', { className: 'warn', onclick: () => { this.g.wipe(); this.open('save', 'Everything is back to the start.'); } }, 'Remove everything')); if (this.incoming) { const d = this.incoming; this.incoming = null; ask(d); } else if (this.note) say(this.note);
    const kept = store.ok; return [out, el('h2', {}, kept ? 'Saved on this device' : 'Not saved yet'), el('p', {}, `${about(save.data)}. ${kept ? 'The game saves by itself in this browser. There is no account, so clearing your browsing data removes it. Safari also removes it if you do not play for about a week. Keep a save link somewhere safe.' : 'This browser does not let the game save. Copy the save link before you close the page, and open it next time to carry on.'}`), this.sender('Copy save link', () => ({ text: '', hash: 'save=' + save.code() }), 'main'), el('h2', {}, 'Move to another device'), el('p', {}, 'Send yourself the save link and open it there, or paste it here. The ghost car of your best lap stays behind.'), el('div', { className: 'load' }, box, el('button', { onclick: read }, 'Load')), wipe];
  }

  // ---------------------------------------------------------------- links from other people, after the # in the address
  arrive() {
    const h = location.hash.slice(1); if (!/^(save|beat)=/.test(h)) return false; history.replaceState(null, '', location.pathname + location.search); const { save } = this.g, v = h.slice(5); // removed from the address so that a reload does not ask again
    if (h.startsWith('save=')) { const d = Save.read(v); this.incoming = d; this.open('save', d ? '' : 'The save link was not complete. Ask for it again, or copy all of it.'); return true; }
    const r = save.accept(v); this.open('records', r ? [`${r.name} sent you a challenge: ${BOARDS[r.id].name}, ${show(r.id, r.v)}. It is on your board now. `, el('button', { className: 'main', onclick: () => this.g.start({ lap: 'lap', race: 'race', slide: 'sideways' }[r.id]) }, 'Try to beat it')] : 'The challenge link was not complete. Ask for it again.'); return true;
  }

  // ---------------------------------------------------------------- how it went
  result(r) {
    const { save, go, again, paint, paints, look } = this.g, q = r.q, how = [], bits = [], rare = q ? r.first && q.paint : r.gold && 'gold', val = q && (q.fragile ? r.value ? `${r.value} knock${r.value > 1 ? 's' : ''}` : 'No knocks' : q.kind === 'stops' ? clock(r.value) : q.kind === 'speed' ? `${r.value} km/h` : q.kind === 'slide' ? `${num(r.value)} points` : `${r.value} ${r.value === 1 ? 'car' : 'cars'}`);
    const title = q ? q.name : 'River race', big = r.fail || (q ? val : `${ORD[r.place - 1]} place`), next = q && r.stars < 3 ? `${['One star', 'Two stars', 'Three stars'][r.stars]}: ${goalText(q, r.stars)}` : '';
    if (q) how.push(starRow(r.stars)); if (r.fail && q && !LOW(q) && r.value) how.push(el('p', {}, val)); if (r.table) how.push(el('ol', { className: 'table' }, ...r.table.map((t, i) => el('li', { className: t.me ? 'mine' : '' }, el('b', {}, String(i + 1)), el('span', { className: 'who' }, t.name), el('span', { className: 'car' }, SPECS[t.car].name), el('span', { className: 'v' }, Number.isFinite(t.t) ? clock(t.t) : 'not finished')))));
    if (next) how.push(el('p', {}, next)); if (r.record) { const n = save.next('race', RIVALS); bits.push(el('p', {}, 'Your best time so far.' + (n ? ` Next on the board: ${n.name}, ${clock(n.v)}` : ' Nobody on the board is faster.'))); } if (r.pay) bits.push(el('p', { className: 'pay' }, `+${num(r.pay)} points`, el('span', {}, `${num(save.points)} in total`)));
    if (rare) { const b = el('button', {}, 'Use it'); b.onclick = () => { this.g.sound.click(); paint(rare); b.disabled = true; b.textContent = 'In use'; }; bits.push(el('p', { className: 'prize' }, el('i', { className: 'dot', style: `background:${paints[rare].css}` }), `New paint: ${paints[rare].name}`, b)); }
    const can = CARS.find(n => !save.owns(n) && !save.short(n) && r.had < PRICE[n]); if (can) { const b = el('button', { onclick: () => look(can) }, 'See it'); bits.push(el('p', { className: 'prize' }, `You can unlock the ${SPECS[can].name} now`, b)); }
    const on = el('button', { onclick: () => { this.g.sound.click(); go('on'); } }, 'Drive on'), re = el('button', { onclick: () => { this.g.sound.click(); again(); } }, r.good ? 'Again' : 'Try again'), me = el('button', { onclick: () => { this.g.sound.click(); go('menu'); } }, 'Menu'), main = r.good ? on : re; main.className = 'main';
    $('#result').replaceChildren(el('div', {}, el('h1', {}, title), el('p', { className: 'big' + (r.good ? '' : ' bad') }, big), ...how), el('div', {}, ...bits, el('div', { className: 'go' }, main, main === on ? re : on, me), r.record ? this.sender('Send a challenge', () => this.dare('race')) : '')); main.focus({ preventScroll: true });
  }
}
