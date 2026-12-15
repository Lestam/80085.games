import { quote, split, toGift, WINDOW_H } from './pricing.mjs';
const D = JSON.parse(document.getElementById('data').textContent), { t, tpl, P } = D;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const by = Object.fromEntries(D.models.map(m => [m.id, m]));
const money = n => new Intl.NumberFormat(D.L === 'en' ? 'en-IE' : 'es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
const fill = (s, v) => s.replace('%', v);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: the order lives until the tab closes */ } };
let cart = read('cart', []).filter(i => by[i.id]), orders = read('orders', []);
const thumb = id => `/one-more-print/img/${id}-1.s.webp`;
const owned = id => orders.some(o => o.items.some(i => i.id === id));
// models bought in the last 24 hours keep the ladder going
const openOrders = () => orders.filter(o => Date.now() - o.at < WINDOW_H * 36e5);
const base = () => openOrders().flatMap(o => o.items).filter(i => by[i.id]).length;
const has = id => cart.find(i => i.id === id);
const q = () => quote(cart, base());

function toggle(id, seller = false) {
  cart = has(id) ? cart.filter(i => i.id !== id) : [...cart, { id, seller }];
  save();
}
function save() { write('cart', cart); render(); }

function paint(btn, id, extra = 0) {
  const m = by[id], w = $('.w', btn), d = $('.d', btn), n = q().next;
  btn.classList.remove('gift', 'in'); btn.disabled = false; btn.setAttribute('aria-label', '');
  let word, price;
  if (owned(id)) { word = t.owned; price = '✓'; btn.classList.add('in'); btn.disabled = true; }
  else if (has(id)) { word = t.inCart; price = '✓'; btn.classList.add('in'); }
  else if (n === 0 && !extra) { word = t.take; price = money(extra); btn.classList.add('gift'); }
  else { word = t.add; price = (cart.length || base() ? '+' : '') + money(n + extra); }
  w.textContent = word; d.textContent = price;
  btn.setAttribute('aria-label', has(id) ? `${t.remove}: ${m.name}` : `${word} ${price}: ${m.name}`);
}

function renderBar() {
  const bar = $('#bar'), s = q(), n = cart.length; $('#cartlink').textContent = t.cartNav + (n ? ` (${n})` : '');
  bar.hidden = !n || document.body.classList.contains('is-cart');
  if (bar.hidden) return;
  const pics = cart.slice(-3).map(i => `<img src="${thumb(i.id)}" alt="">`).join('');
  const hint = s.toGift === 0 ? `<span class="g">${t.bar.gift}</span>` : `<span>${s.toGift === 1 ? tpl.more1 : tpl.more2}</span>`;
  bar.innerHTML = `<div class="mini" aria-hidden="true">${pics}${s.toGift === 0 ? '<b>+</b>' : ''}</div><div><strong class="num">${n} ${n === 1 ? t.bar.one : t.bar.many}, ${money(s.total)}</strong>${hint}</div><a class="btn" href="${P}cart/">${t.bar.open}</a>`;
}

let consent = false, asked = false;
function renderOrder() {
  const el = $('#order'); if (!el) return;
  if (!cart.length) { el.style.gridTemplateColumns = '1fr'; el.innerHTML = `<div><p class="d" style="font-size:30px">${t.empty}</p><p style="margin:10px 0 22px">${t.emptyS}</p><a class="btn" href="${P}#models">${t.cta}</a></div>`; return; }
  const s = q(); let k = base();
  const rows = cart.map(i => {
    const m = by[i.id], gift = split(k + 1).gifts > split(k).gifts; k++;
    return `<div class="row-m"><img src="${thumb(i.id)}" alt=""><div><h3><a href="${P}models/${i.id}/">${m.name}</a></h3><label class="sw"><input type="checkbox" id="sell-${i.id}" data-sell="${i.id}" ${i.seller ? 'checked' : ''}><span>${t.ls}, <span style="white-space:nowrap">+${money(D.sellerAdd)}</span></span></label></div><div class="r"><span class="tag ${gift ? 'g' : ''}">${gift ? t.gift : t.paid}</span><button class="x" data-x="${i.id}" aria-label="${t.remove}: ${m.name}">×</button></div></div>`;
  }).join('');
  const slot = s.next === 0
    ? `<a class="slot gift" href="${P}#models"><span><span class="d">${t.slot}</span><small>${t.slotS}</small></span><i>+</i></a>`
    : `<a class="slot" href="${P}#models"><span><span class="d">${fill(tpl.slotNext, money(s.next))}</span><small>${s.toGift === 1 ? tpl.slotNext1 : tpl.slotNext2}</small></span><i>+</i></a>`;
  el.style.gridTemplateColumns = '';
  el.innerHTML = `<div class="rows">${rows}${slot}</div><div class="sum"><div class="row"><span>${t.models}: ${cart.length}</span><b class="num">${money(s.models)}</b></div>${s.sellers ? `<div class="row"><span>${t.sellers}</span><b class="num">${money(s.sellers)}</b></div>` : ''}${s.saved ? `<p class="save">${fill(tpl.save, money(s.saved))}</p>` : ''}<div class="row tot"><span><b>${t.total}</b><small>${t.vat}</small></span><span class="d num">${money(s.total)}</span></div><label class="consent"><input type="checkbox" id="consent" ${consent ? 'checked' : ''}><span>${t.consent}</span></label>${asked && !consent ? `<p class="err" role="alert">${t.needConsent}</p>` : ''}<button class="btn" id="pay">${fill(tpl.pay, money(s.total))}</button></div>`;
}

function renderDone() {
  const el = $('#done'); if (!el) return;
  const last = orders.at(-1), win = $('#openwin');
  if (!last) { el.innerHTML = `<p>${t.noOrder}</p>`; return; }
  el.innerHTML = `<div class="rows">${last.items.filter(i => by[i.id]).map(i => `<div class="row-m"><img src="${thumb(i.id)}" alt=""><h3>${by[i.id].name}</h3><button class="tag" disabled style="min-height:44px;margin-right:8px">${t.dl}</button></div>`).join('')}</div>`;
  const left = last.at + WINDOW_H * 36e5 - Date.now(); win.hidden = left <= 0;
  const h = Math.floor(left / 36e5), m = Math.floor(left / 6e4) % 60;
  win.innerHTML = `<p class="d">${fill(tpl.timer, `${h} h ${m} min`)}</p><p>${t.timerS}</p>`;
}

function render() {
  $$('[data-suggest]').forEach(g => { let n = +g.dataset.suggest; $$('.card', g).forEach(c => { const id = $('[data-buy]', c).dataset.buy; c.hidden = owned(id) || has(id) || n-- <= 0; }); });
  $$('[data-buy]').forEach(b => paint(b, b.dataset.buy));
  const main = $('[data-main]');
  if (main) {
    const id = main.dataset.main, sell = $('[name=lic]:checked')?.value ? D.sellerAdd : 0, n = q().next;
    paint(main, id, sell);
    const opts = $('fieldset'); if (opts) opts.hidden = owned(id);
    if ($('[data-lp]') && !has(id) && !owned(id)) { $('[data-lp]').textContent = money(n); $('[data-ls]').textContent = money(n + D.sellerAdd); }
  }
  renderBar(); renderOrder(); renderDone();
}

// 3D loads only when somebody can see it
let recolor, started, relight;
async function show3d(b) {
  if (started) return; started = true;
  try { const v = await import('/one-more-print/assets/scene.mjs'); recolor = await v.viewer($('#view'), b.dataset['3d'], +b.dataset.mm, $('[data-c][aria-pressed=true]').dataset.c, !!b.dataset.pot); recolor($('[data-c][aria-pressed=true]').dataset.c); }
  catch (e) { console.error(e); $('#v3').hidden = true; b.hidden = true; }
}
const sceneEl = $('#scene');
if (sceneEl) (window.requestIdleCallback || setTimeout)(() => import('/one-more-print/assets/scene.mjs').then(v => { relight = v.hero(sceneEl, D.hero); }).catch(e => { console.error(e); $('.spin').hidden = true; }));

// colour test: remove together with .themes once a colour is chosen
const markTheme = () => $$('[data-theme-set]').forEach(x => x.setAttribute('aria-pressed', x.dataset.themeSet === document.documentElement.dataset.theme)); markTheme();

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
  if (b.id === 'mode') { const h = document.documentElement.dataset, m = h.mode === 'dark' ? 'light' : 'dark'; h.mode = m; try { localStorage.setItem('mode', m); } catch { /* not remembered */ } relight?.(); return; }
  if (s.themeSet) { document.documentElement.dataset.theme = s.themeSet; localStorage.setItem('theme', s.themeSet); markTheme(); return; }
  if (s.buy) toggle(s.buy);
  else if (s.main) toggle(s.main, !!$('[name=lic]:checked')?.value);
  else if (s.x) toggle(s.x);
  else if ('f' in s) { $$('[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b)); $$('#grid .card').forEach(c => c.hidden = s.f && !c.dataset.k.split(' ').includes(s.f)); }
  else if (s.view || s['3d']) {
    if (s.view) $('#shot').src = s.view; else show3d(b);
    if ($('#v3')) $('#v3').hidden = !!s.view; $$('.thumbs button').forEach(x => x.setAttribute('aria-pressed', x === b));
  }
  else if (s.c) { recolor?.(s.c); $$('[data-c]').forEach(x => x.setAttribute('aria-pressed', x === b)); }
  else if (b.id === 'pay') {
    if (!consent) { asked = true; renderOrder(); $('#consent').focus(); return; }
    orders = [...orders, { at: Date.now(), items: cart, total: q().total }]; write('orders', orders); cart = []; write('cart', cart); location.href = P + 'done/';
  }
});
document.addEventListener('change', e => {
  const x = e.target;
  if (x.id === 'consent') { consent = x.checked; renderOrder(); $('#consent').focus(); }
  else if (x.dataset.sell) { has(x.dataset.sell).seller = x.checked; const id = x.id; save(); document.getElementById(id)?.focus(); }
  else if (x.name === 'lic') { const it = has($('[data-main]').dataset.main); if (it) { it.seller = !!x.value; save(); } else render(); }
});
const here = $('[data-main]'); if (here && has(here.dataset.main)?.seller) $('[name=lic][value="1"]').checked = true;
addEventListener('pageshow', e => { if (e.persisted) { cart = read('cart', []); orders = read('orders', []); render(); } });
render(); setInterval(renderDone, 3e4);
