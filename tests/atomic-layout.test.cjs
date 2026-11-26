const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const moduleBox = { exports: {} };
new Function('module', fs.readFileSync(path.join(__dirname, '../dist/atomic-layout.js'), 'utf8'))(moduleBox);
const Layout = moduleBox.exports;
const sizes = { '1x1': [1, 1], '1x2': [2, 1], '2x1': [1, 2], '2x2': [2, 2] };
const node = (id, size = '1x1') => ({ id, size });
const positions = page => page.items.map(x => [x.id, x.x, x.y, x.w, x.h]).sort((a, b) => a[0].localeCompare(b[0]));
const plain = x => JSON.parse(JSON.stringify(x));

function legal(page, expected) {
  assert.ok(page, 'a legal page exists');
  assert.ok(Number.isInteger(page.w) && page.w >= 1 && page.w <= 6);
  assert.ok(Number.isInteger(page.h) && page.h >= 1 && page.h <= 4);
  assert.equal(page.area, expected.reduce((n, x) => n + sizes[x.size][0] * sizes[x.size][1], 0));
  assert.deepEqual(page.items.map(x => x.id).sort(), expected.map(x => x.id).sort());
  const cells = new Set();
  for (const item of page.items) {
    assert.deepEqual([item.w, item.h], sizes[item.size]);
    assert.ok(Number.isInteger(item.x) && Number.isInteger(item.y));
    assert.ok(item.x >= 0 && item.y >= 0 && item.x + item.w <= page.w && item.y + item.h <= page.h);
    for (let dy = 0; dy < item.h; dy++) for (let dx = 0; dx < item.w; dx++) {
      const key = `${item.x + dx},${item.y + dy}`;
      assert.ok(!cells.has(key), 'rectangles cannot overlap'); cells.add(key);
    }
  }
  assert.equal(cells.size, page.area);
  assert.equal(Math.min(...page.items.map(x => x.x)), 0);
  assert.equal(Math.min(...page.items.map(x => x.y)), 0);
  assert.equal(Math.max(...page.items.map(x => x.x + x.w)), page.w);
  assert.equal(Math.max(...page.items.map(x => x.y + x.h)), page.h);
  assert.equal(page.metrics.exactMinimumArea, true);
  assert.equal(page.metrics.globallyOptimalPlacement, false);
}

// Independent identity-first oracle: tries every position of the next rectangle.
// It deliberately does not use the implementation's first-empty-cell strategy.
function bruteFits(items, w, h) {
  const order = items.map(x => sizes[x.size]).sort((a, b) => b[0] * b[1] - a[0] * a[1]);
  const failed = new Set();
  function go(i, mask) {
    if (i === order.length) return true;
    const key = i + ':' + mask;
    if (failed.has(key)) return false;
    const [tw, th] = order[i];
    for (let y = 0; y + th <= h; y++) for (let x = 0; x + tw <= w; x++) {
      let bits = 0;
      for (let dy = 0; dy < th; dy++) for (let dx = 0; dx < tw; dx++) bits |= 1 << ((y + dy) * w + x + dx);
      if (!(mask & bits) && go(i + 1, mask | bits)) return true;
    }
    failed.add(key); return false;
  }
  return go(0, 0);
}
function bruteArea(items) {
  const used = items.reduce((n, x) => n + sizes[x.size][0] * sizes[x.size][1], 0);
  const boxes = [];
  for (let w = 1; w <= 6; w++) for (let h = 1; h <= 4; h++) if (w * h >= used) boxes.push([w, h]);
  boxes.sort((a, b) => a[0] * a[1] - b[0] * b[1]);
  for (const [w, h] of boxes) if (bruteFits(items, w, h)) return w * h;
  return null;
}
let seed = 0x62A17;
function random() { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; }

test('size convention, empty input, oversized input, and invalid contracts', () => {
  assert.equal(Layout.pack([]), null);
  assert.equal(Layout.paginate([]).length, 0);
  assert.deepEqual(plain(Layout.pack([node('wide', '1x2')]).items[0]), { id: 'wide', size: '1x2', x: 0, y: 0, w: 2, h: 1 });
  assert.deepEqual(plain(Layout.pack([node('tall', '2x1')]).items[0]), { id: 'tall', size: '2x1', x: 0, y: 0, w: 1, h: 2 });
  assert.equal(Layout.pack(Array.from({ length: 25 }, (_, i) => node('n' + i))), null);
  assert.throws(() => Layout.pack([node('same'), node('same')]), /Duplicate/);
  assert.throws(() => Layout.pack([node('bad', '3x3')]), /Unsupported/);
  assert.throws(() => Layout.pack([node('bad', 'toString')]), /Unsupported/);
  assert.throws(() => Layout.pack([node('bad', { toString: () => '1x1' })]), /Unsupported/);
  assert.equal(Layout.pack([node('a')], { policy: 'constructor' }).metrics.policy, 'balanced');
});

test('shape parity and bar orientation are checked instead of treating area as sufficient', () => {
  const squares = [0, 1, 2].map(i => node('q' + i, '2x2'));
  const squarePage = Layout.pack(squares, { policy: 'compact' });
  legal(squarePage, squares);
  assert.deepEqual([squarePage.w, squarePage.h], [6, 2]);
  const bars = Array.from({ length: 5 }, (_, i) => node('b' + i, '1x2'));
  const barPage = Layout.pack(bars, { policy: 'compact' });
  legal(barPage, bars);
  assert.equal(barPage.w * barPage.h, 12, 'five horizontal bars do not tile a 5×2 rectangle');
  const mixed = [node('a', '2x1'), node('b', '1x2'), node('c', '1x2')];
  const mixedPage = Layout.pack(mixed, { policy: 'compact' });
  legal(mixedPage, mixed);
  assert.deepEqual([mixedPage.w, mixedPage.h], [3, 2]);
});

test('minimum area agrees with an independent exhaustive placement oracle', () => {
  const choices = Object.keys(sizes);
  for (let t = 0; t < 70; t++) {
    const items = Array.from({ length: 1 + Math.floor(random() * 7) }, (_, i) => node('x' + i, choices[Math.floor(random() * choices.length)]));
    const page = Layout.pack(items, { templateLimit: 3, searchBudget: 300, policy: 'compact' });
    const minimum = bruteArea(items);
    assert.equal(page ? page.w * page.h : null, minimum, JSON.stringify(items));
  }
});

test('300 randomized compositions retain every CLI with no overlap, rotation, overflow, or input mutation', () => {
  const choices = Object.keys(sizes);
  for (let t = 0; t < 300; t++) {
    const count = 1 + Math.floor(random() * 28);
    const items = Array.from({ length: count }, (_, i) => ({ ...node('x' + i, choices[Math.floor(random() * choices.length)]), args: { query: 'example ' + i } }));
    const links = items.slice(1).filter(() => random() > .45).map(x => ({ from: 'x' + Math.floor(random() * Number(x.id.slice(1))), to: x.id }));
    const before = JSON.stringify(items);
    const pages = Layout.paginate(items, { links, templateLimit: 2, searchBudget: 250 });
    assert.equal(JSON.stringify(items), before);
    assert.deepEqual(pages.flatMap(p => p.items.map(x => x.id)).sort(), items.map(x => x.id).sort());
    for (const page of pages) legal(page, items.filter(x => page.items.some(y => x.id === y.id)));
    assert.equal(pages.metrics.pageCount, pages.length);
    assert.equal(pages.metrics.paginationOptimal, false);
    assert.ok(pages.metrics.fillRatio > 0 && pages.metrics.fillRatio <= 1);
  }
});

test('28 commands paginate without dropping IDs, and small linked components remain together', () => {
  const items = Array.from({ length: 28 }, (_, i) => node('x' + i, '2x2'));
  const pages = Layout.paginate(items);
  assert.equal(pages.length, 5);
  assert.equal(new Set(pages.flatMap(p => p.items.map(x => x.id))).size, 28);
  const mixed = Array.from({ length: 11 }, (_, i) => node('linked' + i)).concat(Array.from({ length: 6 }, (_, i) => node('square' + i, '2x2')));
  const links = mixed.slice(1, 11).map((x, i) => ({ from: 'linked' + i, to: x.id }));
  const partition = Layout.paginate(mixed, { links });
  const groupPage = partition.find(p => p.items.some(x => x.id === 'linked0'));
  assert.equal(groupPage.items.filter(x => x.id.startsWith('linked')).length, 11);
  assert.equal(partition.metrics.crossPageLinks, 0);
});

test('cross-page link metrics count actual bindings and never hide a necessary split', () => {
  const items = Array.from({ length: 25 }, (_, i) => node('x' + i));
  const links = items.slice(1).map(x => ({ from: 'x0', to: x.id }));
  const pages = Layout.paginate(items, { links });
  const pageOf = new Map(pages.flatMap((p, i) => p.items.map(x => [x.id, i])));
  const actualCuts = links.filter(e => pageOf.get(e.from) !== pageOf.get(e.to)).length;
  assert.ok(actualCuts >= 1);
  assert.equal(pages.metrics.crossPageLinks, actualCuts);
  assert.equal(pages.reduce((n, p) => n + p.metrics.crossPageLinks, 0), actualCuts * 2);
});

test('deterministic layout ignores data changes; stable policy honors an equally compact prior arrangement', () => {
  const items = [node('a'), node('b'), node('c'), node('d')];
  const links = [{ from: 'a', to: 'd' }];
  const first = Layout.pack(items, { links });
  const second = Layout.pack(items.map(x => ({ ...x, args: { value: random() }, selected: 2 })), { links });
  assert.deepEqual(positions(first), positions(second));
  const prior = { w: 2, h: 2, items: [
    { ...node('a'), x: 1, y: 1, w: 1, h: 1 },
    { ...node('b'), x: 0, y: 1, w: 1, h: 1 },
    { ...node('c'), x: 1, y: 0, w: 1, h: 1 },
    { ...node('d'), x: 0, y: 0, w: 1, h: 1 }
  ] };
  const stable = Layout.pack(items, { policy: 'stable', previous: [prior] });
  assert.deepEqual(positions(stable), positions(prior));
  assert.equal(stable.metrics.movement, 0);
  const asObject = Object.fromEntries(prior.items.map(x => [x.id, x]));
  assert.deepEqual(positions(Layout.pack(items, { policy: 'stable', previous: asObject })), positions(prior));
});

test('binding placement improves proximity within the legal envelope', () => {
  const items = [node('a'), node('b'), node('c'), node('d')];
  const links = [{ from: 'a', to: 'd' }, { from: 'a', to: 'c' }];
  const page = Layout.pack(items, { links, policy: 'balanced' });
  assert.equal(page.metrics.adjacentPairs, 2);
  assert.equal(page.w * page.h, 4);
});

test('24 identical single cells do not trigger identity permutation search', () => {
  const items = Array.from({ length: 24 }, (_, i) => node('n' + i));
  const links = items.slice(1).map((x, i) => ({ from: 'n' + i, to: x.id }));
  const started = performance.now();
  const page = Layout.pack(items, { links });
  const elapsed = performance.now() - started;
  legal(page, items);
  assert.equal(page.metrics.shapeSearchStates, 1);
  assert.ok(page.metrics.candidateCount <= 2);
  assert.ok(elapsed < 1500, `24 singleton layout took ${elapsed.toFixed(1)} ms`);
});
