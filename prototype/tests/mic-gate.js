const {chromium} = require('playwright');
/* 인터뷰 마이크 소리 감지 시험 (v1.31) — 덜 민감하게 (CONFIG.mic) · 짧은 「탁」 무시 · 작은 목소리 첫마디 보존 · ?mic= · ?micdebug=1
     node prototype/tests/mic-gate.js
   크롬 가짜 마이크에 만든 소리(WAV)를 넣어 실제 srv-audio.js 녹음기를 돌린다. 서버 · 유료 API 를 부르지 않는다.
   ※ 만든 소리는 말소리 흉내(기본음 + 배음 + 음절 모양)라 실제 휴대폰 · 실제 방 시험을 대신하지 않는다. 실패하면 끝 코드 1. */
const path = require('path'); const fs = require('fs'); const os = require('os');
const file = process.env.FILE || path.resolve(__dirname, '..', 'index.html');
const R = 48000, SEC = 12;
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
function wav(name, noise, segs, clicks) {
  seed = 7; const n = R * SEC, x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = gauss() * noise;
  for (const [a, b, f0, amp] of segs) { const i0 = Math.round(a * R), i1 = Math.min(n, Math.round(b * R)), L = i1 - i0;
    for (let i = i0; i < i1; i++) { const t = (i - i0) / R, env = Math.pow(Math.sin(Math.PI * (i - i0) / L), 0.7); let v = 0; for (let h = 1; h <= 8; h++) v += Math.sin(2 * Math.PI * f0 * h * t) / Math.pow(h, 1.2); x[i] += amp * env * v * 0.55; } }
  for (const c of clicks) { const i0 = Math.round(c * R); for (let i = i0; i < Math.min(n, i0 + R * 0.025); i++) x[i] += 0.5 * Math.exp(-(i - i0) / (0.004 * R)) * (rnd() * 2 - 1); }
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(R, 24); buf.writeUInt32LE(R * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2);
  const p = path.join(os.tmpdir(), `memoir-mic-${process.pid}-${name}.wav`); fs.writeFileSync(p, buf); return p;
}
const syl = (t0, k, f0, amp) => Array.from({length: k}, (_, j) => [t0 + j / 4, t0 + j / 4 + 0.18, f0 * (1 + 0.08 * Math.sin(j)), amp]);
(async () => {
  const fail = []; const check = (ok, msg) => { if (!ok) fail.push(msg); console.log(ok ? 'ok  ' : 'FAIL', msg); };
  const run = async (wavPath, q = '', ms = 12500) => {
    const b = await chromium.launch({args: ['--allow-file-access-from-files', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wavPath}%noloop`]});
    const p = await (await b.newContext({permissions: ['microphone']})).newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`file://${file}?demo=1${q}`); await p.waitForTimeout(800);
    const r = await p.evaluate(async (ms) => {
      const lv = [], ch = []; let t0 = null;
      const rec = await window.SrvAudio.startRecorder({onLevel: (l) => { const t = performance.now(); if (t0 === null) t0 = t; lv.push([(t - t0) / 1000, l.voiced]); }, onChunk: (buf) => ch.push(buf.byteLength)});
      rec.setActive(true); await new Promise((res) => setTimeout(res, ms)); rec.stop();
      return {lv, up: ch.reduce((s, c) => s + c, 0) / 32000, M: window.SrvAudio.micConfig()};
    }, ms);
    await b.close();
    const iv = []; let st = null; r.lv.forEach(([t, v]) => { if (v && st === null) st = t; if (!v && st !== null) { iv.push([st, t]); st = null; } }); if (st !== null) iv.push([st, r.lv[r.lv.length - 1][0]]);
    return Object.assign(r, {iv, errs});
  };
  const quiet = wav('soft', 0.002, [...syl(2.0, 10, 180, 0.05), ...syl(7.0, 8, 190, 0.05)], []);
  const clicks = wav('clicks', 0.002, [], Array.from({length: 10}, (_, k) => 1 + k));
  try {
    // 1. 기본값
    const c = await run(clicks);
    check(c.M.openMult === 5 && c.M.openMultMin === 3 && c.M.floorMin === 0.01 && c.M.openHoldMs === 200 && c.M.prerollMs >= 500, `[기본값] CONFIG.mic ${JSON.stringify(c.M)}`);
    check(c.iv.length === 0 && c.up === 0, `[짧은 「탁」] 조용한 방의 짧은 소리 10번 — 말로 보지 않음 (연 횟수 ${c.iv.length} · 올린 소리 ${c.up.toFixed(2)}초)`);
    // 2. 조용한 방 · 작은 목소리
    const s = await run(quiet);
    const hit = [[2.0, 4.5], [7.0, 9.0]].map(([a, b]) => s.iv.find(([x, y]) => y > a && x < b));
    check(hit.every(Boolean), `[작은 목소리] 두 번 말한 것을 모두 말로 봄 (연 횟수 ${s.iv.length})`);
    const delay = hit.filter(Boolean).map(([x], i) => x - [2.0, 7.0][i]);
    check(delay.every((d) => d * 1000 < s.M.prerollMs - 150), `[첫마디] 말 시작 뒤 ${delay.map((d) => Math.round(d * 1000)).join(' · ')}ms 에 열림 — 그 앞 ${s.M.prerollMs}ms 를 붙여 올려 첫마디가 잘리지 않음`);
    check(s.up > 4, `[작은 목소리] 말씀을 올림 (${s.up.toFixed(2)}초)`);
    // 3. 주소로 맞추기 · 예전 값으로 돌리면 「탁」을 다시 말로 본다
    const o = await run(clicks, '&mic=3.5,2,0.004,0');
    check(o.M.openMult === 3.5 && o.M.openHoldMs === 0 && o.iv.length >= 5, `[?mic=3.5,2,0.004,0] 주소로 값을 바꿀 수 있음 — 예전 값이면 「탁」을 ${o.iv.length}번 말로 봄`);
    const bad = await run(clicks, '&mic=abc,-1,9,99999', 1500);
    check(bad.M.openMult === 5 && bad.M.floorMin === 0.01 && bad.M.openHoldMs === 200, '[?mic= 잘못된 값] 무시하고 기본값');
    check([c, s, o, bad].every((r) => !r.errs.length), '자바스크립트 오류 없음');
  } finally { [quiet, clicks].forEach((f) => { try { fs.unlinkSync(f); } catch (_) {} }); }
  // 4. 맞추기 표시 (?micdebug=1) — 인터뷰 화면
  { const b = await chromium.launch({args: ['--allow-file-access-from-files', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']});
    const ctx = await b.newContext({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, permissions: ['microphone']}); const p = await ctx.newPage();
    const go = async (q) => { await p.goto(`file://${file}?demo=1${q}`); await p.waitForTimeout(1200); await p.evaluate(() => document.querySelector('[data-nav="records"]').click()); await p.waitForTimeout(400); await p.click('[data-login-google]'); await p.waitForTimeout(1400);
      await p.evaluate(() => { location.hash = 'start'; }); await p.waitForTimeout(800); await p.click('[data-start="self"]'); await p.waitForTimeout(500); await p.click('[data-screen="start-self"] .sc-make'); await p.waitForTimeout(3500); };
    await go('&micdebug=1');
    const t = await p.locator('#mic-debug').innerText().catch(() => '');
    check(/여는 기준/.test(t) && /배수 5\/3/.test(t), `[?micdebug=1] 인터뷰 화면에 소리 크기 · 기준 표시`);
    await p.context().clearCookies(); await p.evaluate(() => localStorage.clear()); await go('');
    check(await p.locator('#mic-debug').count() === 0, '[기본] 맞추기 표시는 꺼져 있음');
    await b.close(); }
  console.log(fail.length ? `실패 ${fail.length}` : '모두 통과'); process.exit(fail.length ? 1 : 0);
})();
