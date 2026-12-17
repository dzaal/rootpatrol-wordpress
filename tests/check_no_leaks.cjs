#!/usr/bin/env node
// Leak check for customer-API responses (fixtures or a saved live response):
// no absolute paths, tokens/selectors, IP addresses, other e-mail addresses or other websites may appear.
// Usage: node check_no_leaks.cjs <file.json> [...]   (default: every file in ./fixtures)
'use strict';
const fs = require('fs'), path = require('path');
const files = process.argv.slice(2).length ? process.argv.slice(2)
  : fs.readdirSync(path.join(__dirname, 'fixtures')).filter(f => f.endsWith('.json')).map(f => path.join(__dirname, 'fixtures', f));
const rules = [
  ['absolute path', /(^|[\s"'=(])(\/(var|usr|etc|home|root|tmp|opt|srv)\/|[A-Za-z]:\\)/],
  ['bearer token', /\b[a-f0-9]{24}\.[a-f0-9]{64}\b/],
  ['credential selector', /\b[a-f0-9]{24}\b/],
  ['IPv4 address', /\b(?:\d{1,3}\.){3}\d{1,3}\b/],
  ['IPv6 address', /\b(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{1,4}\b/i],
  ['e-mail address', /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/],
];
// Fields that may legitimately carry a vendor's public contact address or link
const allowed = p => /\.vendors\[\d+\]\.review\.(email|url)$/.test(p);
// Malware findings: signature names (Php.Trojan.X) and paths inside this site's own webroot look like host names
// but are not another website; every other rule still applies to them
const noHostCheck = p => /\.scanners\[\d+\]\.findings\[\d+\]\.(rule|path)$/.test(p);
let failures = 0;
function walk(v, p, site, file) {
  if (v && typeof v === 'object') { for (const [k, x] of Object.entries(v)) walk(x, Array.isArray(v) ? `${p}[${k}]` : `${p}.${k}`, site, file); return; }
  if (typeof v !== 'string' || allowed(p)) return;
  for (const [name, re] of rules) if (re.test(v)) { failures++; console.log(`FAIL ${path.basename(file)} ${p}: ${name}`); }
  // Another website: any host-like string that is not this website or a subdomain of it
  if (!noHostCheck(p)) for (const host of v.match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/gi) || []) {
    const h = host.toLowerCase();
    if (site && h !== site && !h.endsWith('.' + site) && !/^(virustotal\.com|[a-z0-9-]+\.invalid)$/.test(h) && /^[a-z]/.test(h) && !/\.(php|json|js|css|webp)$/.test(h)) {
      failures++; console.log(`FAIL ${path.basename(file)} ${p}: other website "${host}"`);
    }
  }
}
for (const file of files) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8')), body = j.body ?? j;
  walk(body, '$', typeof body.website === 'string' ? body.website.toLowerCase() : '', file);
}
console.log(failures ? `${failures} leak(s) found` : `No leaks in ${files.length} file(s)`);
process.exit(failures ? 1 : 0);
