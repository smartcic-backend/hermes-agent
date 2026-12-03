// small helper: node api.mjs <METHOD> <path under host> [jsonBody | @file.xml]
import { readFileSync } from 'fs';
import { createRequire } from 'module';
const req = createRequire('C:/Users/2600066/Desktop/2600408/PlaywrightAgent/package.json');
req('dotenv').config({ path: 'C:/Users/2600066/Desktop/2600408/PlaywrightAgent/.env', quiet: true });
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
const tok = (await (await fetch(`${B}/esmanageapi/auth/login/`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: process.env.TEST_USERNAME, password: process.env.TEST_PASSWORD, auth_type: 'local', ldap_set: null }) })).json()).access_token;
const [m, path, arg] = process.argv.slice(2);
const headers = { Authorization: 'Basic ' + tok, App: 'gcb', Path: '/unauthorizedSoftwarePolicy' };
let body;
if (arg?.startsWith('@')) { const fd = new FormData(); fd.append('xml_file', new Blob([readFileSync(arg.slice(1))], { type: 'text/xml' }), arg.slice(1).split(/[\/]/).pop()); fd.append('force', 'true'); body = fd; }
else if (arg) { headers['content-type'] = 'application/json'; body = arg; }
const r = await fetch(B + path, { method: m, headers, body });
const __t = await r.text(); if (process.env.OUT) (await import("fs")).writeFileSync(process.env.OUT, __t); console.log(r.status, __t.slice(0, 3000));
