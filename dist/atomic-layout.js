/* AtomicLayout: exact small-grid envelopes, bounded semantic placement.
 * Labels use rows × columns: 1x2 is 100 px wide and 50 px high.
 * No dependencies, no rotation, no generated coordinates from the model.
 * Browser: globalThis.AtomicLayout. Node ESM: import, then globalThis.AtomicLayout.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AtomicLayout = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SIZE = Object.freeze({ '1x1': [1, 1], '1x2': [2, 1], '2x1': [1, 2], '2x2': [2, 2] });
  const KINDS = ['2x2', '1x2', '2x1', '1x1'];
  const MAX_W = 6, MAX_H = 4, MAX_AREA = 24;
  const POLICIES = {
    balanced: { graph: 5, history: 2, aspect: 7, order: .025, holes: .4 },
    stable: { graph: 2, history: 12, aspect: 5, order: .02, holes: .4 },
    compact: { graph: .5, history: .25, aspect: 12, order: .08, holes: 1 }
  };
  const shapeCache = new Map();
  const templateCache = new Map();
  const cache = (map, key, value) => {
    if (map.size >= 512) map.delete(map.keys().next().value);
    map.set(key, value); return value;
  };
  const areaOf = item => SIZE[item.size][0] * SIZE[item.size][1];
  const areaOfItems = items => items.reduce((n, item) => n + areaOf(item), 0);
  const countShapes = items => KINDS.map(k => items.reduce((n, x) => n + (x.size === k), 0));
  const readOrder = (a, b) => a.y - b.y || a.x - b.x;
  const aspectCost = (w, h) => Math.abs(Math.log((w / h) / 1.5));
  const almostLess = (a, b) => a < b - 1e-8;

  function validateItems(items) {
    if (!Array.isArray(items)) throw new TypeError('Layout items must be an array');
    const ids = new Set();
    for (const item of items) {
      if (!item || typeof item.id !== 'string' || !item.id) throw new TypeError('Every layout item needs an id');
      if (ids.has(item.id)) throw new Error('Duplicate layout id: ' + item.id);
      if (typeof item.size !== 'string' || !Object.prototype.hasOwnProperty.call(SIZE, item.size))
        throw new Error('Unsupported atomic size: ' + String(item.size));
      ids.add(item.id);
    }
  }

  // A 24-cell board fits safely in a signed 32-bit JS bitmask.
  function cellMask(x, y, w, h, columns) {
    let mask = 0;
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++)
      mask |= 1 << ((y + dy) * columns + x + dx);
    return mask;
  }

  /* Exact feasibility uses shape counts, not CLI identities. At the first free
   * cell, a legal final tiling either starts a rectangle there or leaves a hole.
   * Earlier cells are already covered or explicitly skipped, so these branches
   * are complete. Memoizing only failed states avoids same-size permutations.
   */
  function solveShapes(initial, w, h, limit = 1, stateBudget = Infinity) {
    const counts = initial.slice(), slots = [], solutions = [], failed = new Set();
    const used = counts.reduce((n, c, i) => n + c * areaOf({ size: KINDS[i] }), 0);
    const full = (1 << (w * h)) - 1;
    let states = 0, truncated = false;
    function visit(mask, holes, left) {
      if (solutions.length >= limit) return true;
      if (++states > stateBudget) { truncated = true; return false; }
      if (!left) { solutions.push(slots.map(s => ({ ...s }))); return true; }
      let p = 0;
      while ((mask & (1 << p)) && p < w * h) p++;
      if (p === w * h) return false;
      const x = p % w, y = Math.floor(p / w);
      const key = mask + ':' + counts.join(',');
      if (failed.has(key)) return false;
      const before = solutions.length;
      // Singleton completion has no geometric constraint and needs no branching.
      if (!counts[0] && !counts[1] && !counts[2]) {
        let available = full ^ mask, added = 0;
        for (let q = p; q < w * h && added < counts[3]; q++) if (available & (1 << q)) {
          slots.push({ size: '1x1', x: q % w, y: Math.floor(q / w), w: 1, h: 1 }); added++;
        }
        if (added === counts[3]) solutions.push(slots.map(s => ({ ...s })));
        slots.splice(slots.length - added, added);
        return added === counts[3];
      }
      for (let k = 0; k < KINDS.length; k++) {
        if (!counts[k]) continue;
        const size = KINDS[k], [tw, th] = SIZE[size];
        if (x + tw > w || y + th > h) continue;
        const bits = cellMask(x, y, tw, th, w);
        if (mask & bits) continue;
        counts[k]--; slots.push({ size, x, y, w: tw, h: th });
        visit(mask | bits, holes, left - 1);
        slots.pop(); counts[k]++;
        if (solutions.length >= limit || truncated) return solutions.length > before;
      }
      if (holes > 0) visit(mask | (1 << p), holes - 1, left);
      if (solutions.length === before && !truncated) failed.add(key);
      return solutions.length > before;
    }
    if (used <= w * h) visit(0, w * h - used, counts.reduce((a, b) => a + b, 0));
    return { solutions, states, truncated };
  }

  function exactShapes(counts, w, h) {
    const key = w + 'x' + h + ':' + counts.join(',');
    if (shapeCache.has(key)) return shapeCache.get(key);
    const solved = solveShapes(counts, w, h);
    return cache(shapeCache, key, { slots: solved.solutions[0] || null, states: solved.states });
  }

  function feasibleEnvelopes(items) {
    const area = areaOfItems(items), counts = countShapes(items), feasible = [];
    if (!items.length || area > MAX_AREA) return { area, feasible, states: 0 };
    const candidates = [];
    for (let w = 1; w <= MAX_W; w++) for (let h = 1; h <= MAX_H; h++)
      if (w * h >= area) candidates.push({ w, h });
    candidates.sort((a, b) => a.w * a.h - b.w * b.h || aspectCost(a.w, a.h) - aspectCost(b.w, b.h) || b.w - a.w);
    let minArea = Infinity, states = 0;
    for (const box of candidates) {
      if (box.w * box.h > minArea) break;
      const exact = exactShapes(counts, box.w, box.h); states += exact.states;
      if (!exact.slots) continue;
      minArea = box.w * box.h; feasible.push({ ...box, slots: exact.slots, counts });
    }
    return { area, feasible, states };
  }

  function previousMap(previous) {
    const out = new Map();
    if (!previous) return out;
    function put(item, page) {
      if (!item || !Number.isInteger(item.x) || !Number.isInteger(item.y)) return;
      const dimensions = SIZE[item.size];
      out.set(item.id, { ...item, w: item.w ?? dimensions?.[0], h: item.h ?? dimensions?.[1], page: item.page ?? page });
    }
    if (previous instanceof Map) for (const [id, v] of previous) put({ ...v, id }, v.page);
    else if (Array.isArray(previous)) previous.forEach((x, i) => {
      if (Array.isArray(x?.items)) x.items.forEach(item => put(item, i));
      else put(x, x?.page);
    });
    else if (Array.isArray(previous.items)) previous.items.forEach(x => put(x, previous.page));
    else for (const [id, v] of Object.entries(previous)) put({ ...v, id }, v?.page);
    return out;
  }

  function normalLinks(links, items) {
    const ids = new Set(items.map(x => x.id)), pairs = new Map(), raw = [];
    for (const e of links || []) {
      const from = e.from ?? e.fromNode, to = e.to ?? e.toNode;
      if (from === to || !ids.has(from) || !ids.has(to)) continue;
      raw.push({ from, to });
      const key = JSON.stringify([from, to]);
      if (!pairs.has(key)) pairs.set(key, { from, to, count: 0 });
      pairs.get(key).count++;
    }
    return { raw, pairs: [...pairs.values()].map(e => ({ ...e, weight: 1 + .2 * Math.min(4, e.count - 1) })) };
  }

  function graphOrder(items, edges) {
    const index = new Map(items.map((x, i) => [x.id, i]));
    const neighbors = new Map(items.map(x => [x.id, []])), indegree = new Map(items.map(x => [x.id, 0]));
    for (const e of edges) {
      neighbors.get(e.from).push(e.to); neighbors.get(e.to).push(e.from);
      indegree.set(e.to, indegree.get(e.to) + 1);
    }
    const seeds = [...items].sort((a, b) => (indegree.get(a.id) > 0) - (indegree.get(b.id) > 0) || index.get(a.id) - index.get(b.id));
    const visited = new Set(), result = [];
    for (const seed of seeds) {
      if (visited.has(seed.id)) continue;
      const queue = [seed.id]; visited.add(seed.id);
      while (queue.length) {
        const id = queue.shift(); result.push(items[index.get(id)]);
        for (const to of neighbors.get(id).sort((a, b) => index.get(a) - index.get(b))) if (!visited.has(to)) {
          visited.add(to); queue.push(to);
        }
      }
    }
    return result;
  }

  function templatesFor(box, limit, budget) {
    const key = box.w + 'x' + box.h + ':' + box.counts.join(',') + ':' + limit + ':' + budget;
    if (templateCache.has(key)) return templateCache.get(key);
    const solved = solveShapes(box.counts, box.w, box.h, limit, budget);
    const unique = new Map();
    for (const template of [box.slots, ...solved.solutions]) for (const flip of [0, 1, 2, 3]) {
      const t = template.map(s => ({ ...s,
        x: flip & 1 ? box.w - s.x - s.w : s.x,
        y: flip & 2 ? box.h - s.y - s.h : s.y
      })).sort(readOrder);
      const k = t.map(s => [s.size, s.x, s.y].join(',')).join(';');
      if (!unique.has(k)) unique.set(k, t);
    }
    return cache(templateCache, key, { templates: [...unique.values()].slice(0, limit * 2), states: solved.states, truncated: solved.truncated });
  }

  function assignment(slots, order, previous, useHistory) {
    const free = slots.map(s => ({ ...s })), out = [];
    for (const item of order) {
      let candidates = free.map((s, i) => ({ s, i })).filter(x => x.s.size === item.size);
      const p = previous.get(item.id);
      if (useHistory && p) candidates.sort((a, b) =>
        Math.abs(a.s.x - p.x) + Math.abs(a.s.y - p.y) - Math.abs(b.s.x - p.x) - Math.abs(b.s.y - p.y) || readOrder(a.s, b.s));
      const pick = candidates[0];
      out.push({ ...item, ...pick.s }); free.splice(pick.i, 1);
    }
    return out;
  }

  function distance(a, b) {
    return Math.abs(a.x + a.w / 2 - b.x - b.w / 2) + Math.abs(a.y + a.h / 2 - b.y - b.h / 2);
  }
  function adjacent(a, b) {
    const yOverlap = Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y);
    const xOverlap = Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x);
    return (yOverlap && (a.x + a.w === b.x || b.x + b.w === a.x)) ||
      (xOverlap && (a.y + a.h === b.y || b.y + b.h === a.y));
  }

  function evaluate(placed, box, ctx) {
    const byId = new Map(placed.map(x => [x.id, x]));
    let graph = 0, movement = 0, order = 0, neighboring = 0, linkDistance = 0, occupancy = 0;
    for (const e of ctx.edges) {
      const a = byId.get(e.from), b = byId.get(e.to), dist = distance(a, b);
      linkDistance += dist; neighboring += adjacent(a, b) ? 1 : 0;
      graph += e.weight * (dist + .35 * Math.max(0, a.y - b.y) + .2 * (a.y === b.y ? Math.max(0, a.x - b.x) : 0));
    }
    for (const item of placed) {
      const p = ctx.previous.get(item.id);
      if (p) movement += Math.abs(item.x - p.x) + Math.abs(item.y - p.y);
      order += Math.abs(ctx.index.get(item.id) / placed.length - (item.y * box.w + item.x) / (box.w * box.h));
      occupancy |= cellMask(item.x, item.y, item.w, item.h, box.w);
    }
    let holes = 0;
    for (let y = 0; y < box.h; y++) for (let x = 0; x < box.w; x++) if (!(occupancy & (1 << (y * box.w + x)))) {
      const filled = (xx, yy) => xx >= 0 && xx < box.w && yy >= 0 && yy < box.h && (occupancy & (1 << (yy * box.w + xx)));
      holes += .015 * (box.w * box.h - y * box.w - x);
      if ((filled(x - 1, y) && filled(x + 1, y)) || (filled(x, y - 1) && filled(x, y + 1))) holes += 1;
    }
    const p = ctx.policy;
    const score = p.graph * graph + p.history * movement + p.aspect * aspectCost(box.w, box.h) + p.order * order + p.holes * holes;
    return { score, neighboring, linkDistance, movement };
  }

  function improve(placed, box, ctx) {
    let best = evaluate(placed, box, ctx);
    // Exchange identities only inside equal shapes; geometry remains legal.
    for (let pass = 0; pass < 4; pass++) {
      let choice = null, score = best.score;
      for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i], b = placed[j];
        if (a.size !== b.size) continue;
        [a.x, b.x] = [b.x, a.x]; [a.y, b.y] = [b.y, a.y];
        const candidate = evaluate(placed, box, ctx);
        if (almostLess(candidate.score, score)) { score = candidate.score; choice = [i, j, candidate]; }
        [a.x, b.x] = [b.x, a.x]; [a.y, b.y] = [b.y, a.y];
      }
      if (!choice) break;
      const [i, j, result] = choice, a = placed[i], b = placed[j];
      [a.x, b.x] = [b.x, a.x]; [a.y, b.y] = [b.y, a.y]; best = result;
    }
    return { placed, ...best };
  }

  function validPrevious(items, previous, box) {
    let mask = 0;
    const placed = [];
    for (const item of items) {
      const p = previous.get(item.id), [w, h] = SIZE[item.size];
      if (!p || p.w !== w || p.h !== h || p.x < 0 || p.y < 0 || p.x + w > box.w || p.y + h > box.h) return null;
      const bits = cellMask(p.x, p.y, w, h, box.w);
      if (mask & bits) return null;
      mask |= bits; placed.push({ ...item, x: p.x, y: p.y, w, h });
    }
    return placed;
  }

  function pack(items, options = {}) {
    validateItems(items);
    const feasible = feasibleEnvelopes(items);
    if (!feasible.feasible.length) return null;
    const policyName = typeof options.policy === 'string' && Object.prototype.hasOwnProperty.call(POLICIES, options.policy)
      ? options.policy : 'balanced';
    const previous = previousMap(options.previous), edges = normalLinks(options.links, items).pairs;
    const ctx = { policy: POLICIES[policyName], previous, edges, index: new Map(items.map((x, i) => [x.id, i])) };
    const ordered = graphOrder(items, edges);
    const limit = Math.max(1, Math.min(24, options.templateLimit || 10));
    const budget = Math.max(100, Math.min(20000, options.searchBudget || 2500));
    let best = null, candidates = 0, boundedStates = 0, truncated = false;
    function consider(placed, box) {
      const candidate = improve(placed, box, ctx); candidates++;
      if (!best || almostLess(candidate.score, best.score)) best = { ...candidate, box };
    }
    for (const box of feasible.feasible) {
      const old = validPrevious(items, previous, box);
      if (old) consider(old, box);
      const templates = templatesFor(box, limit, budget);
      boundedStates += templates.states; truncated ||= templates.truncated;
      for (const slots of templates.templates) {
        consider(assignment(slots, ordered, previous, false), box);
        if (previous.size) consider(assignment(slots, ordered, previous, true), box);
      }
    }
    const w = best.box.w, h = best.box.h;
    return {
      w, h, area: feasible.area,
      items: best.placed.sort(readOrder),
      metrics: {
        policy: policyName, usedCells: feasible.area, envelopeCells: w * h,
        emptyCells: w * h - feasible.area, fillRatio: feasible.area / (w * h),
        connectedPairs: edges.length, adjacentPairs: best.neighboring,
        linkDistance: best.linkDistance, movement: best.movement,
        exactMinimumArea: true, globallyOptimalPlacement: false,
        boundedOptimization: true, candidateCount: candidates,
        shapeSearchStates: feasible.states, optimizationStates: boundedStates,
        searchBudgetReached: truncated, score: best.score
      }
    };
  }

  // The cheap feasibility oracle is reused while deciding page membership.
  function fitsPage(items) { return feasibleEnvelopes(items).feasible.length > 0; }

  function paginate(items, options = {}) {
    validateItems(items);
    const out = [];
    if (!items.length) {
      out.metrics = { pageCount: 0, usedCells: 0, envelopeCells: 0, fillRatio: 0, crossPageLinks: 0, paginationOptimal: false };
      return out;
    }
    const { raw, pairs } = normalLinks(options.links, items), previous = previousMap(options.previous);
    const index = new Map(items.map((x, i) => [x.id, i])), ids = new Set(items.map(x => x.id));
    const bins = [], assigned = new Set();
    // Stable policy first preserves established page membership when possible.
    if (options.policy === 'stable') {
      const oldPages = new Map();
      for (const item of items) {
        const p = previous.get(item.id);
        if (p && Number.isInteger(p.page)) {
          if (!oldPages.has(p.page)) oldPages.set(p.page, []);
          oldPages.get(p.page).push(item);
        }
      }
      for (const [, batch] of [...oldPages].sort((a, b) => a[0] - b[0])) if (fitsPage(batch)) {
        bins.push(batch); batch.forEach(x => assigned.add(x.id));
      }
    }
    const neighbors = new Map(items.map(x => [x.id, new Set()]));
    for (const e of pairs) { neighbors.get(e.from).add(e.to); neighbors.get(e.to).add(e.from); }
    const remaining = items.filter(x => !assigned.has(x.id)), components = [], seen = new Set(assigned);
    for (const seed of remaining) {
      if (seen.has(seed.id)) continue;
      const queue = [seed.id], component = []; seen.add(seed.id);
      while (queue.length) {
        const id = queue.shift(); component.push(items[index.get(id)]);
        for (const n of neighbors.get(id)) if (ids.has(n) && !seen.has(n)) { seen.add(n); queue.push(n); }
      }
      components.push(component);
    }
    const packets = [];
    // Small connected components stay together. Oversized ones are cut greedily
    // by existing affinity, with exact shape feasibility at every insertion.
    for (const component of components) {
      if (fitsPage(component)) { packets.push(component); continue; }
      const pending = new Map(component.map(x => [x.id, x]));
      while (pending.size) {
        const batch = [];
        while (pending.size) {
          const inside = new Set(batch.map(x => x.id));
          const candidates = [...pending.values()].sort((a, b) => {
            const affinity = x => [...neighbors.get(x.id)].reduce((n, id) => n + inside.has(id), 0);
            return affinity(b) - affinity(a) || areaOf(b) - areaOf(a) || index.get(a.id) - index.get(b.id);
          });
          const next = candidates.find(x => fitsPage([...batch, x]));
          if (!next) break;
          batch.push(next); pending.delete(next.id);
        }
        if (!batch.length) throw new Error('A component cannot fit the atomic grid');
        packets.push(batch);
      }
    }
    packets.sort((a, b) => areaOfItems(b) - areaOfItems(a) || index.get(a[0].id) - index.get(b[0].id));
    for (const packet of packets) {
      let pick = -1, bestScore = -Infinity;
      const members = new Set(packet.map(x => x.id));
      bins.forEach((bin, i) => {
        if (!fitsPage([...bin, ...packet])) return;
        const existing = new Set(bin.map(x => x.id));
        const affinity = pairs.reduce((n, e) => n + ((members.has(e.from) && existing.has(e.to)) || (members.has(e.to) && existing.has(e.from)) ? e.weight : 0), 0);
        const score = areaOfItems(bin) + (options.policy === 'compact' ? 1 : 12) * affinity;
        if (score > bestScore) { pick = i; bestScore = score; }
      });
      if (pick < 0) bins.push(packet.slice()); else bins[pick].push(...packet);
    }
    // Merge compatible pages after deletions or packet assignment. This is a
    // local improvement, not a promise of globally minimal page count.
    for (let i = 0; i < bins.length; i++) for (let j = i + 1; j < bins.length; j++)
      if (fitsPage([...bins[i], ...bins[j]])) { bins[i].push(...bins[j]); bins.splice(j--, 1); }
    if (options.policy !== 'stable') bins.sort((a, b) => Math.min(...a.map(x => index.get(x.id))) - Math.min(...b.map(x => index.get(x.id))));
    for (const bin of bins) {
      bin.sort((a, b) => index.get(a.id) - index.get(b.id));
      out.push(pack(bin, options));
    }
    const pageOf = new Map(out.flatMap((page, i) => page.items.map(x => [x.id, i])));
    const cuts = raw.filter(e => pageOf.get(e.from) !== pageOf.get(e.to));
    out.forEach((page, i) => {
      page.metrics.crossPageLinks = cuts.filter(e => pageOf.get(e.from) === i || pageOf.get(e.to) === i).length;
      page.metrics.paginationOptimal = false;
      page.metrics.page = i;
    });
    const usedCells = areaOfItems(items), envelopeCells = out.reduce((n, p) => n + p.w * p.h, 0);
    out.metrics = {
      pageCount: out.length, usedCells, envelopeCells, fillRatio: usedCells / envelopeCells,
      crossPageLinks: cuts.length, bindingCount: raw.length,
      exactMinimumAreaPerPage: true, paginationOptimal: false,
      boundedOptimization: true, method: 'shape-dp + graph-affinity best-fit + bounded swaps'
    };
    return out;
  }

  return Object.freeze({ pack, paginate, dimensions: SIZE, maxWidth: MAX_W, maxHeight: MAX_H, unit: 50 });
});
