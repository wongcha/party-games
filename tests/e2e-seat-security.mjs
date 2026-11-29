// A client must not be able to take over another player's seat by sending their pid.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080/';
const b = await chromium.launch(); const ctx = await b.newContext();
const A = await ctx.newPage(); await A.goto(BASE + '?local=1'); await A.fill('#name', 'Host'); await A.click('[data-game=dummy]'); await A.waitForSelector('.code');
const code = (await A.textContent('.code')).trim();
const B = await ctx.newPage(); await B.addInitScript(() => localStorage.removeItem('pg-name'));
await B.goto(`${BASE}?room=${code}&local=1`); await B.fill('#name', 'Bo'); await B.click('#go');
await A.waitForFunction(() => document.querySelectorAll('.players li').length === 2);
const hostPid = await A.evaluate(() => sessionStorage.getItem('pg-pid'));
const boPid = await B.evaluate(() => sessionStorage.getItem('pg-pid'));
const forge = (pid) => B.evaluate(({ code, pid }) => new Promise((res) => {
  const ch = new BroadcastChannel('pg-' + code); const me = 'evil' + Math.random();
  const got = [];
  ch.onmessage = ({ data }) => {
    if (data.to !== me) return;
    if (data.welcome) ch.postMessage({ to: 'host', from: me, msg: { t: 'hello', pid, secret: 'f'.repeat(32), name: 'Evil' } });
    else got.push(data.msg);
  };
  ch.postMessage({ to: 'host', from: me, hello: true });
  setTimeout(() => res(got.map((m) => m.t + ':' + (m.key ?? ''))), 800);
}), { code, pid });
const r1 = await forge(hostPid);
const r2 = await forge(boPid);
console.log('forge host seat ->', r1, '| forge Bo seat ->', r2);
const names = await A.locator('.players .pname').allTextContents();
console.log('players', names.length);
await b.close();
const ok = r1.includes('error:notYou') && r2.includes('error:notYou') && !r1.some((x) => x.startsWith('state')) && !r2.some((x) => x.startsWith('state')) && names.length === 2;
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
