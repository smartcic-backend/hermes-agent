// node q.cjs '[["POST","/path",{body}],...]'  -> runs API calls on .90 with browser-captured auth
const { createRequire } = require('module');
const req = createRequire('C:/Users/2600066/Desktop/2600408/PlaywrightAgent/package.json');
const { chromium } = req('playwright');
(async () => {
  const calls = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8'));
  const b = await chromium.launch();
  const ctx = await b.newContext({ storageState: 'C:/Users/2600066/Desktop/2600408/PlaywrightAgent/tests/_docs-capture/.auth/state_90.json' });
  const p = await ctx.newPage();
  let h = null;
  p.on('request', r => { if (!h && r.url().includes('software-compliance')) h = r.headers(); });
  await p.goto('http://10.11.233.90/gcb/#/unauthorizedSoftwarePolicy'); await p.waitForTimeout(4000);
  if (!h) { console.log('no auth captured'); process.exit(1); }
  const hd = { authorization: h.authorization, 'x-csrftoken': h['x-csrftoken'] || '', app: h.app || 'gcb', path: h.path || '/unauthorizedSoftwarePolicy' };
  for (const [m, u, body] of calls) {
    const r = await ctx.request.fetch('http://10.11.233.90' + u, { method: m, headers: { ...hd, 'content-type': 'application/json' }, data: body ? JSON.stringify(body) : undefined });
    console.log(`>> ${m} ${u} ${r.status()}\n${(await r.text()).slice(0, 1500)}\n`);
  }
  await b.close();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
