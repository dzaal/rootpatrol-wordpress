// Renders every schema-1 fixture through connect.js. Bot Protection must stay absent.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const rootDir = path.join(__dirname, '..', 'rootpatrol-connect');
const fixtureDir = path.join(__dirname, 'fixtures');
const VIEWS = ['overview', 'uptime', 'malware', 'wordpress', 'reputation', 'database', 'administrators', 'settings', 'widget'];
const BANNED = ['Bot Protection', 'Latest monitored requests', 'Unique addresses', 'Botbescherming'];

function makeElement(tag) {
  const node = {
    nodeType: 1,
    tagName: String(tag).toUpperCase(),
    parentElement: null,
    children: [],
    attributes: Object.create(null),
    dataset: Object.create(null),
    style: Object.create(null),
    _text: '',
    _class: '',
    hidden: false,
    disabled: false,
  };
  Object.defineProperty(node, 'className', {
    get() { return node._class; },
    set(v) { node._class = v == null ? '' : String(v); },
  });
  Object.defineProperty(node, 'textContent', {
    get() { return node._text + node.children.map(c => (c.textContent == null ? '' : String(c.textContent))).join(''); },
    set(v) { node._text = v == null ? '' : String(v); node.children = []; },
  });
  node.classList = {
    add(...cs) { const t = new Set(node._class.split(/\s+/).filter(Boolean)); for (const c of cs) t.add(c); node._class = [...t].join(' '); },
    remove(...cs) { const drop = new Set(cs); node._class = node._class.split(/\s+/).filter(c => c && !drop.has(c)).join(' '); },
    toggle(c) { const t = node._class.split(/\s+/).filter(Boolean); const i = t.indexOf(c); if (i >= 0) { t.splice(i, 1); node._class = t.join(' '); return false; } t.push(c); node._class = t.join(' '); return true; },
    contains(c) { return node._class.split(/\s+/).includes(c); },
  };
  node.append = (...items) => {
    for (const item of items) {
      if (item == null || item === '') continue;
      if (typeof item === 'string') { node._text += item; continue; }
      if (item.parentElement) item.parentElement.children = item.parentElement.children.filter(c => c !== item);
      item.parentElement = node;
      node.children.push(item);
    }
  };
  node.prepend = (...items) => {
    const existing = node.children.slice();
    node.textContent = node._text;
    node.append(...items);
    node.append(...existing);
  };
  node.replaceChildren = (...items) => { node._text = ''; node.children = []; if (items.length) node.append(...items); };
  node.setAttribute = (k, v) => { node.attributes[k] = String(v); if (k === 'class') node._class = String(v); };
  node.getAttribute = k => (k in node.attributes ? node.attributes[k] : null);
  node.removeAttribute = k => { delete node.attributes[k]; };
  node.addEventListener = () => {};
  node.removeEventListener = () => {};
  node.focus = () => {};
  node.remove = () => { if (node.parentElement) node.parentElement.children = node.parentElement.children.filter(c => c !== node); node.parentElement = null; };
  node.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 400, right: 800, bottom: 400 });
  node.checkValidity = () => true;
  node.reportValidity = () => {};
  Object.defineProperty(node, 'clientWidth', { get() { return 800; } });
  Object.defineProperty(node, 'isConnected', { get() { return true; } });
  node.querySelectorAll = sel => { const out = []; walk(node, sel, out); return out; };
  node.querySelector = sel => node.querySelectorAll(sel)[0] || null;
  return node;
}

function matches(el, sel) {
  if (!el || el.nodeType !== 1) return false;
  sel = sel.trim();
  if (!sel) return false;
  if (sel.includes(' ')) {
    const parts = sel.split(/\s+/);
    let cur = el, part = parts.pop();
    if (!matches(cur, part)) return false;
    for (let i = parts.length - 1; i >= 0; i--) {
      cur = cur.parentElement;
      while (cur && !matches(cur, parts[i])) cur = cur.parentElement;
      if (!cur) return false;
    }
    return true;
  }
  if (sel.startsWith('.')) return el.classList.contains(sel.slice(1));
  const dot = sel.indexOf('.');
  if (dot > 0) return el.tagName === sel.slice(0, dot).toUpperCase() && el.classList.contains(sel.slice(dot + 1));
  return el.tagName === sel.toUpperCase();
}
function walk(el, sel, out) {
  for (const part of sel.split(',')) {
    for (const c of el.children || []) {
      if (c.nodeType !== 1) continue;
      if (matches(c, part)) out.push(c);
      walk(c, part, out);
    }
  }
}
function headings(el, out = []) {
  if (el && el.tagName === 'H2') out.push(el.textContent);
  for (const c of (el && el.children) || []) if (c.nodeType === 1) headings(c, out);
  return out;
}

const body = makeElement('body');
const document = {
  body,
  createElement: makeElement,
  createElementNS: (_ns, tag) => makeElement(tag),
  createTextNode: text => ({ nodeType: 3, textContent: String(text), parentElement: null, children: [] }),
  addEventListener() {},
  removeEventListener() {},
  querySelector(sel) { return document.querySelectorAll(sel)[0] || null; },
  querySelectorAll(sel) { const out = []; walk(body, sel, out); return out; },
};
const hook = {};
const pending = [];
const sandbox = {
  window: {
    RootPatrolConnect: {
      strings: {},
      locale: 'en-US',
      ajax: '/wp-admin/admin-ajax.php',
      nonce: 'test-nonce',
      labels: { loading: 'Loading website status…', unavailable: 'Website data is unavailable. Contact your hosting provider.' },
    },
    __rpcTest: hook,
    devicePixelRatio: 1,
    addEventListener() {},
    removeEventListener() {},
  },
  document,
  navigator: {},
  getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)' }),
  URLSearchParams,
  fetch: async () => ({ ok: false, json: async () => ({}) }),
  setTimeout, clearTimeout,
  setInterval(fn, ms) { const id = setInterval(fn, ms); if (id && typeof id.unref === 'function') id.unref(); pending.push(id); return id; },
  clearInterval(id) { clearInterval(id); },
  Intl, Date, Math, Number, console, Map, Set, Promise, JSON, Object, Array, String, Error, TypeError, RegExp,
  encodeURIComponent, decodeURIComponent, isFinite, isNaN, parseInt, parseFloat,
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(rootDir, 'assets', 'connect.js'), 'utf8'), sandbox);
assert.strictEqual(typeof hook.render, 'function');

const php = fs.readFileSync(path.join(rootDir, 'rootpatrol-connect.php'), 'utf8');
assert.ok(!php.includes("'bots'"), 'bots page must be gone');
assert.ok(php.includes("'wordpress'=>'WordPress'"), 'WordPress page must be registered');
assert.ok(php.includes("RootPatrol '.esc_html(self::VERSION)"), 'page heading must show the plugin version');
assert.ok(php.includes("add_menu_page('RootPatrol','RootPatrol'"), 'admin menu must hide the plugin version');
assert.ok(php.includes("($data['schema']??0)!==1"), 'unknown schema stays unrendered');

let rendered = 0;
for (const file of fs.readdirSync(fixtureDir).filter(f => f.endsWith('.json')).sort()) {
  const fixture = JSON.parse(fs.readFileSync(path.join(fixtureDir, file), 'utf8'));
  const data = fixture.body;
  const schema1 = fixture.http_status === 200 && data && data.schema === 1 && data.uptime && data.security;
  if (!schema1) {
    assert.ok(fixture.http_status !== 200 || data.schema !== 1, file + ' is not a renderable schema-1 body');
    continue;
  }
  for (const view of VIEWS) {
    const root = makeElement('div');
    root.dataset.rpcView = view;
    root.parentElement = makeElement('div');
    hook.render(root, data);
    const text = root.textContent;
    for (const banned of BANNED) assert.ok(!text.includes(banned), file + ' ' + view + ' shows ' + banned);
    const titles = headings(root);
    if (view === 'wordpress') {
      assert.ok(titles.includes('WordPress file review'), file + ' wordpress page');
      assert.ok(root.querySelectorAll('.rpc-wp-review-item').length === 4, file + ' wordpress review rows');
      if (file === '200-full.json') {
        assert.ok(root.querySelectorAll('.rpc-wp-detail').length >= 4, file + ' wordpress detail sections');
        assert.ok(root.querySelectorAll('.rpc-wp-detail').every(node => node.tagName === 'DETAILS'), file + ' wordpress findings are collapsible');
        assert.ok(text.includes('example-plugin') && text.includes('Disable file editing') && text.includes('wp-content/uploads') && text.includes('wp-admin/example.php'), file + ' wordpress findings');
      }
      assert.ok(!titles.includes('Malware Scanner') && !titles.includes('Database scan'), file + ' wordpress page is only WordPress');
      assert.ok(root.querySelector('.rpc-wp-logo') && root.querySelectorAll('.rpc-wp-review-item').length === 4, file + ' wordpress branding and review items');
      if (file === '200-full.json') assert.ok(root.querySelectorAll('.rpc-wp-detail').length >= 4, file + ' wordpress clickable detail sections');
    }
    if (view === 'malware') {
      assert.ok(!titles.includes('WordPress integrity') && !titles.includes('WordPress scan'), file + ' malware page repeats WordPress');
      if (file === '200-empty.json') assert.ok(text.includes('No stored scan result is available.'), file);
      if (file === '200-full.json') {
        assert.ok(titles.includes('WordPress core') && titles.includes('Startup & plugins') && titles.includes('File scan results'), file + ' malware sections');
        assert.ok(titles.includes('Malware File Scanner') && titles.includes('ClamAV') && titles.includes('Maldet') && titles.includes('Heuristic Malware Detection'), file);
        assert.ok(root.querySelector('.rpc-mal-board'), file + ' malware summary charts');
        assert.ok(text.includes('dk-legacy [2]') && text.includes('dk-legacy/wp-x.php'), file);
        assert.ok(text.includes('The file list is not available for this scan.'), file + ' running scan');
        assert.ok(text.includes('1 file is not shown'), file);
        assert.ok(text.includes('Quarantined') && text.includes('Approved') && text.includes('Handled'), file);
      }
      if (file === '200-partial.json' || file === '200-stale.json') {
        assert.ok(text.includes('The file list is not available for this scan.'), file);
        assert.ok(!text.includes('No findings in the stored scan.'), file + ' must not read a missing list as zero');
      }
    }
    if (view === 'overview' && file === '200-full.json') {
      assert.ok(!text.includes('dk-legacy/wp-x.php'), 'overview stays a summary');
      assert.ok(root.querySelector('.rpc-cleanup-prediction'), file + ' overview cleanup graph');
      assert.ok(text.includes('Potentially reclaimable'), file + ' overview cleanup summary');
    }
    if (view === 'database') {
      assert.ok(titles.includes('Database scan'), file + ' database page');
      assert.ok(titles.includes('Database cleanup') && titles.includes('Database information') && titles.includes('How the data is stored'), file + ' database panels');
      assert.ok(root.querySelector('.rpc-db-masonry'), file + ' database masonry layout');
      assert.ok(root.querySelectorAll('.rpc-storage-chart').length >= 1, file + ' database graph at top');
      if (file === '200-full.json') {
        assert.ok(root.querySelectorAll('.rpc-storage-segment').length >= 3, file + ' interactive storage segments');
        assert.ok(root.querySelectorAll('.rpc-db-storage-item').length >= 3, file + ' interactive storage labels');
        assert.ok(root.querySelector('.rpc-cleanup-prediction'), file + ' cleanup prediction');
        assert.ok(root.querySelector('.rpc-cleanup-ring') && root.querySelectorAll('.rpc-cleanup-tile').length >= 1, file + ' cleanup ring and tiles');
        assert.ok(root.querySelector('.rpc-cleanup-settings'), file + ' collapsed cleanup settings');
      }
      if (file === '200-full.json') assert.ok(text.includes('Comments') && text.includes('Plugin data') && text.includes('Database size') && text.includes('Rows scanned'), file + ' database explanation');
      assert.ok(!titles.includes('WordPress scan'), file + ' database page repeats WordPress');
    }
    if (view === 'administrators') {
      assert.ok(titles.includes('Pwned administrators') && root.querySelector('.rpc-admin-overview'), file + ' administrator overview panels');
      if (file === '200-full.json') assert.ok(text.includes('Password changed') && text.includes('Pwned'), file + ' administrator details');
    }
    if (view === 'overview') {
      assert.ok(titles.includes('Uptime Monitor'), file + ' overview uptime widget');
      assert.ok(!titles.includes('Response time'), file + ' overview must not render uptime detail');
      assert.ok(root.querySelector('.rpc-overview-tiles'), file + ' overview uptime tiles');
      assert.ok(titles.includes('WordPress integrity'), file + ' overview summary');
      assert.ok(titles.includes('Malware Scanner'), file + ' overview malware summary');
      assert.ok(!titles.includes('WordPress scan'), file + ' overview keeps the short card');
      assert.ok(root.querySelectorAll('.rpc-tile-link').length === 4, file + ' overview uptime tiles link to uptime');
      assert.ok(root.querySelector('.rpc-overview-response'), file + ' overview today response graph');
      assert.ok(root.querySelector('.rpc-tile-mini'), file + ' overview response mini tile');
      assert.ok(root.querySelector('.rpc-tile-mini').tagName === 'A', file + ' overview response tile links to uptime');
      assert.ok(root.querySelector('.rpc-widget-http-status'), file + ' overview HTTP status');
      if (file === '200-full.json') {
        const malwareWidget = root.querySelector('.rpc-mal-board');
        assert.ok(malwareWidget && !malwareWidget.querySelector('.rpc-mal-chart'), file + ' overview malware widget stays compact');
        assert.ok(text.includes('100%') && text.includes('99.86%') && !text.includes('100.000%') && !text.includes('99.861%'), file + ' overview percentages use at most two decimals');
      }
    }
    if (view === 'uptime') {
      assert.ok(root.querySelectorAll('.rpc-range-button').length === 8, file + ' uptime range buttons');
      assert.ok(root.textContent.includes('LIVE'), file + ' uptime live button');
      assert.ok(root.querySelector('.rpc-incidents'), file + ' uptime downtime report');
      assert.ok(root.querySelector('.rpc-incident-list') || root.textContent.includes('No recorded incidents'), file + ' downtime list');
      if (file === '200-full.json') {
        assert.ok(root.querySelector('.rpc-rt-average'), file + ' uptime average line');
        assert.ok(root.querySelector('.rpc-rt-average-annotation'), file + ' uptime average annotation');
        assert.ok(root.querySelector('.rpc-certificate') && root.textContent.includes("Let's Encrypt") && root.textContent.includes('Alternative names'), file + ' uptime certificate card');
        assert.ok(root.querySelector('.rpc-rt-vgrid'), file + ' uptime vertical grid');
        assert.ok(root.textContent.includes('Click and drag across the timeline to zoom in.'), file + ' uptime drag hint');
      }
      if (root.querySelector('.rpc-dayblocks')) assert.ok(root.querySelectorAll('.rpc-dayblock').length <= 30, file + ' uptime bar capped at 30 days');
    }
    if (view === 'settings') assert.ok(titles.includes('Hosting connection'), file + ' settings');
    rendered++;
  }
}
for (const id of pending) clearInterval(id);
assert.ok(rendered > 0, 'no schema-1 fixtures rendered');
console.log('connect views: ' + rendered + ' renders, Bot Protection absent');
