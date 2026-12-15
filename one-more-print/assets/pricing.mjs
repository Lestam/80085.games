// Price engine. Pure functions, used by the browser now and by the checkout server later.
// Every model costs the same; the total depends only on how many there are.
export const LADDER = [0, 7, 12, 16, 20, 24, 28]; // total for N paid models, EUR
export const STEP = 4;          // every paid model after the sixth
export const SELLER = 12;       // add-on per model: the right to sell prints
export const WINDOW_H = 24;     // after an order, the ladder keeps going for this long

export const ladder = paid => paid < LADDER.length ? LADDER[paid] : LADDER.at(-1) + (paid - LADDER.length + 1) * STEP;

/** n models -> how many are paid, how many are gifts, how many gifts are still unclaimed */
export function split(n) {
  let paid = 0;
  while (paid + Math.floor(paid / 2) < n) paid++;
  return { n, paid, gifts: n - paid, open: paid + Math.floor(paid / 2) - n, total: ladder(paid) };
}

/** items: [{id, seller}], free models excluded. base: models already bought inside the window. */
export function quote(items, base = 0) {
  const all = split(base + items.length), was = split(base);
  const models = all.total - was.total, sellers = items.filter(i => i.seller).length * SELLER;
  const gifts = all.gifts - was.gifts;
  return {
    count: items.length, gifts, paid: items.length - gifts, open: all.open,
    models, sellers, total: models + sellers,
    next: split(base + items.length + 1).total - all.total,
    toGift: toGift(base + items.length),
    saved: Math.max(0, items.length * LADDER[1] - models),
  };
}

/** paid models to add before a gift opens (0 = a gift is waiting) */
export function toGift(n) {
  if (split(n).open > 0) return 0;
  let k = 1; while (split(n + k).open === 0) k++;
  return k;
}
