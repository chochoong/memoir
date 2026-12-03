const {chromium} = require('playwright');
/* 엽서 새 모양 시험 (v1.30 — 오트밀 보드 · PC 가로 엽서 · 공유 띠 오트밀) — 엽서보기 보드 · 펼친 엽서 · 엽서 공유 그림(가로형 · 얇은 코르크 띠). 예시 모드.
     node prototype/tests/postcard-look.js [pc|m] [사진 폴더]
   서버 · 유료 API 를 부르지 않는다. 실패하면 끝 코드 1. */
const path = require('path'); const fs = require('fs');
const [,, which = 'pc', out = ''] = process.argv;
const file = process.env.FILE || path.resolve(__dirname, '..', 'index.html');
if (out) fs.mkdirSync(out, {recursive: true});
const mobile = which === 'm';
(async () => {
  const fail = []; const check = (ok, msg) => { if (!ok) fail.push(msg); console.log(ok ? 'ok  ' : 'FAIL', msg); };
  const b = await chromium.launch({args: ['--allow-file-access-from-files']});
  const ctx = await b.newContext(mobile ? {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true} : {viewport: {width: 1366, height: 900}});
  const p = await ctx.newPage();
  if (process.env.ROUTE) require(process.env.ROUTE)(p);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const W = (ms) => p.waitForTimeout(ms);
  let n = 0; const shot = async (t) => { if (out) await p.screenshot({path: path.join(out, `${which}_postcard_${String(++n).padStart(2, '0')}_${t}.jpg`), type: 'jpeg', quality: 85}); };
  await p.goto(`file://${file}?demo=1`); await W(1300);
  await p.evaluate(() => document.querySelector('[data-nav="records"]').click()); await W(400); await p.click('[data-login-google]'); await W(1500);
  await p.evaluate(() => { location.hash = 'records'; }); await W(1800);
  await p.evaluate(() => { document.getElementById('record-list').scrollIntoView({block: 'start'}); scrollBy(0, -20); }); await W(400);

  // ═══ 1. 보드 엽서 ═══
  const info = await p.evaluate(() => [...document.querySelectorAll('#record-list > .pc-slot > .postcard-card')].map((c) => {
    const r = c.getBoundingClientRect(), vis = (s) => { const e = c.querySelector(s); return !!(e && e.getClientRects().length && getComputedStyle(e).display !== 'none'); };
    const img = c.querySelector('.pv-frame img'), ir = img && {width: img.offsetWidth, height: img.offsetHeight};   // 기울기 없는 실제 크기
    const ow = c.offsetWidth, oh = c.offsetHeight;
    return {pv: c.classList.contains('pv-card'), head: vis('.pv-head') && vis('.pv-mark') && vis('.pv-stamp') && vis('.pv-wave'), mark: (c.querySelector('.pv-mark') || {}).textContent || '',
      photo: vis('.pv-frame'), ptitle: vis('.pv-ptitle') ? c.querySelector('.pv-ptitle').textContent : '', text: vis('.pv-text'), title: vis('.pv-title') ? c.querySelector('.pv-title').textContent : '',
      body: vis('.pv-body'), who: (c.querySelector('.pv-who') || {}).textContent || '', label: c.getAttribute('aria-label') || '', w: ow, h: oh, ir: ir ? ir.width / ir.height : 0,
      over: [...c.querySelectorAll('.pv-in > *')].some((e) => { const q = e.getBoundingClientRect(); return q.height && q.bottom > r.bottom + 1; }), border: getComputedStyle(c).borderTopColor, bg: getComputedStyle(c).backgroundImage};
  }));
  check(info.length >= 4 && info.every((x) => x.pv && x.head), `[보드] 모든 엽서가 새 모양 · 우표 · 소인 · 물결 (${info.length}장)`);
  check(info.every((x) => /^\d{4}\d{2}\.\d{2}$/.test(x.mark.replace(/\s/g, ''))), `[보드] 소인에 날짜 (${info[0] && info[0].mark})`);
  const ph = info.find((x) => x.photo), tx = info.filter((x) => !x.photo);
  if (mobile) {
    check(ph && ph.ptitle && !ph.text, `[보드 · 사진 · 휴대폰] 사진 아래 제목 「${ph && ph.ptitle}」 · 글 판은 숨김`);
    check(tx.length >= 1 && tx.every((x) => x.title && x.body && x.text && !x.ptitle), '[보드 · 사진 없음] 분류 · 제목 · 줄 친 본문');
  } else {
    check(ph && ph.title && ph.body && !ph.ptitle, `[보드 · 사진 · PC 가로] 왼쪽 제목 「${ph && ph.title}」 · 본문 + 오른쪽 사진`);
    check(tx.length >= 1 && tx.every((x) => x.title && x.body && !x.ptitle), '[보드 · 사진 없음] 분류 · 제목 · 줄 친 본문');
  }
  check(info.every((x) => /의 이야기$/.test(x.who)), `[보드] 「${info[0] && info[0].who}」`);
  check(info.every((x) => x.label && x.label.includes('·')), '[보드] 화면 낭독기용 이름 (분류 · 날짜 · 제목)');
  check(info.every((x) => !x.over), '[보드] 엽서 안 내용이 엽서 밖으로 넘치지 않는다');
  check(info.every((x) => x.border === 'rgb(90, 58, 34)'), '[보드] 진한 갈색 테두리');
  const board = await p.evaluate(() => { const l = getComputedStyle(document.getElementById('record-list')); return {bg: l.backgroundColor, img: l.backgroundImage, bd: l.borderTopColor, bw: l.borderTopWidth}; });
  check(board.bg === 'rgb(215, 201, 179)' && !/repeating|circle at/.test(board.img) && board.bd === 'rgb(139, 106, 75)', `[보드] 밝은 오트밀 #D7C9B3 · 무늬 없음 · 갈색 틀 ${board.bw}`);
  check(info.length >= 4 && /253, 243, 214/.test(info[3].bg) && !/253, 243, 214/.test(info[0].bg), '[보드] 4장마다 1장 연노랑');
  if (mobile) {
    check(info.every((x) => x.h < x.w * 1.4), `[휴대폰] 엽서를 낮게 (내용 높이) — 첫 장 ${Math.round(info[0].w)}×${Math.round(info[0].h)}`);
    check(ph && Math.abs(ph.ir - 16 / 9) < 0.03, `[휴대폰] 사진 16:9 (${ph && ph.ir.toFixed(2)})`);
  } else {
    check(info.every((x) => Math.abs(x.h / x.w - 3 / 4) < 0.02), `[PC] 엽서 가로 4:3 (${info[0] && (info[0].w / info[0].h).toFixed(2)})`);
    const cols = await p.evaluate(() => getComputedStyle(document.getElementById('record-list')).gridTemplateColumns.split(' ').length);
    check(cols === 3, `[PC 1366] 한 줄에 ${cols}장`);
    const ph2 = await p.evaluate(() => { const c = document.querySelector('#record-list .pv-in.has-photo'); const t = c.querySelector('.pv-title').getBoundingClientRect(), f = c.querySelector('.pv-frame').getBoundingClientRect(), h = c.querySelector('.pv-stamp').getBoundingClientRect(); return {left: t.width > 0 && f.left > t.left + 40, below: f.top > h.top}; });
    check(ph2.left && ph2.below, '[PC 가로] 사진은 오른쪽 · 우표 아래 (공유 그림과 같은 배치)');
    check(ph && Math.abs(ph.ir - 4 / 3) < 0.03, `[PC] 사진 4:3 (${ph && ph.ir.toFixed(2)})`);
  }
  await shot('보드');
  // 사진을 못 받으면 글 판으로
  const fb = await p.evaluate(() => { const c = document.querySelector('#record-list .pv-in.has-photo'); if (!c) return null; const clone = c.cloneNode(true); clone.querySelector('.pv-frame').remove(); c.parentElement.append(clone); c.style.display = 'none';
    const vis = (s) => { const e = clone.querySelector(s); return !!(e && e.getClientRects().length && getComputedStyle(e).display !== 'none'); }; const r = {text: vis('.pv-text'), title: vis('.pv-title'), ptitle: vis('.pv-ptitle')}; clone.remove(); c.style.display = ''; return r; });
  check(fb && (mobile ? fb.text : fb.title) && !fb.ptitle, '[보드] 사진을 못 받으면 글 판(분류 · 제목 · 본문)으로 바뀐다');

  // ═══ 2. 펼친 엽서 ═══
  const openCard = async (i) => { await p.click(`#record-list .pc-slot:nth-child(${i}) .postcard-card`); await W(1900); };
  const closeCard = async () => { await p.evaluate(() => document.querySelector('.pc-hold [data-pc-close]')?.click()); await W(1600); };
  await openCard(1);
  const h1 = await p.evaluate(() => { const h = document.querySelector('.pc-held'); const v = (s) => !!(h.querySelector(s) && h.querySelector(s).getClientRects().length); return {pv: h.classList.contains('pv-held'), head: v('.pv-head .pv-stamp') && v('.pv-mark'), photo: v('.pc-held-photo'), cap: (h.querySelector('figcaption') || {}).textContent || '', who: (h.querySelector('.pv-who') || {}).textContent || '', border: getComputedStyle(h).borderTopColor,
    order: [...h.children].map((e) => e.className.split(' ')[0] || e.tagName).join('>')}; });
  check(h1.pv && h1.head && h1.border === 'rgb(90, 58, 34)', '[펼친 엽서] 같은 모양 — 갈색 테두리 · 우표 · 소인 · 물결');
  check(h1.photo && h1.cap && /pc-meta>H2>pc-held-photo>pc-body>pv-who/.test(h1.order), `[펼친 엽서 · 사진] 분류 · 제목 · 사진(설명 「${h1.cap}」) · 본문 · 누구의 이야기`);
  if (!mobile) { const hb = await p.evaluate(() => { const h = document.querySelector('.pc-held'), b = h.querySelector('.pc-body').getBoundingClientRect(), f = h.querySelector('.pc-held-photo').getBoundingClientRect(), r = h.getBoundingClientRect(); return {side: f.left > b.right - 2, wide: r.width > r.height}; });
    check(hb.side && hb.wide, '[펼친 엽서 · PC] 가로 — 왼쪽 본문 · 오른쪽 사진'); }
  await shot('펼친엽서_사진');
  await p.click('[data-pc-share]'); await W(2800);
  const img1 = await p.evaluate(async () => { const im = document.querySelector('.share-image img'); await im.decode().catch(() => {}); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const px = (a, b) => [...x.getImageData(a, b, 1, 1).data].slice(0, 3); const r = im.getBoundingClientRect(); return {w: im.naturalWidth, h: im.naturalHeight, cork: px(22, 600), paper: px(300, 950), shownW: r.width, shownH: r.height}; });
  check(img1.w === 1540 && img1.h === 1120, `[공유 그림] 가로형 ${img1.w}×${img1.h}`);
  check(Math.abs(img1.cork[0] - 215) < 14 && Math.abs(img1.cork[2] - 179) < 16, `[공유 그림] 띠는 밝은 오트밀 (${img1.cork})`);
  check(img1.paper.every((v) => v > 240), `[공유 그림] 흰 엽서 종이 (${img1.paper})`);
  check(Math.abs(img1.shownW / img1.shownH - 1540 / 1120) < 0.05, '[공유 창] 미리보기가 가로 그림 그대로 (잘리지 않음)');
  await shot('공유_사진');
  await p.keyboard.press('Escape'); await W(500); await closeCard();
  await openCard(2);
  const h2 = await p.evaluate(() => { const h = document.querySelector('.pc-held'); return {pv: h.classList.contains('pv-held'), photo: !!h.querySelector('.pc-held-photo'), body: h.querySelectorAll('.pc-body p').length}; });
  check(h2.pv && !h2.photo && h2.body >= 1, '[펼친 엽서 · 사진 없음] 같은 모양 · 본문');
  await closeCard();
  await openCard(4);
  const h4 = await p.evaluate(() => document.querySelector('.pc-held').classList.contains('postit'));
  await p.click('[data-pc-share]'); await W(2800);
  const img4 = await p.evaluate(async () => { const im = document.querySelector('.share-image img'); await im.decode().catch(() => {}); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return [...x.getImageData(300, 950, 1, 1).data].slice(0, 3); });
  check(h4 && img4[2] < 235 && img4[0] > 245, `[노란 엽서] 펼친 엽서 · 공유 그림 모두 연노랑 (${img4})`);
  await shot('공유_노란엽서');
  await p.keyboard.press('Escape'); await W(500); await closeCard();
  check(errs.length === 0, '자바스크립트 오류 없음 ' + errs.join(' | '));
  console.log(fail.length ? `${which} 실패 ${fail.length}` : `${which} 모두 통과`);
  await b.close(); process.exit(fail.length ? 1 : 0);
})();
