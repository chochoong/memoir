(function () {
  'use strict';
  /* ═══════════════════════════════════════════════════════════════
     postcard-image — 엽서를 그림(PNG) 한 장으로 그린다. 「엽서 공유」가 글 대신 엽서 그 자체를 보내게.
       · v1.29 가로형 (팀 레퍼런스 「가로형 엽서 v1.0」) — 진한 갈색 테두리 엽서 · 왼쪽 줄 친 본문 · 가운데 줄 · 오른쪽 테 두른 사진과 설명
         · 오른쪽 위 우표(그 엽서 아이콘) · 날짜 소인 · 물결 · 오른쪽 아래 「— 누구의 이야기」
       · 얇은 보드 띠 + 핀 (보드 느낌은 남기되 엽서 크기는 그대로) — 휴대폰 · PC 모두 같은 그림 (팀 결정)
       · v1.30: 띠는 엽서보기 보드와 같은 밝은 오트밀(민무늬) + 갈색 틀
       · 보드에서 연노랑인 엽서(card.yellow)는 그림도 연노랑
       · 사진이 없으면 글이 엽서 폭 전체를 쓴다. 세로 사진은 칸 안에 자르지 않고 맞춘다
       · 서버 없이 이 기기에서만 그린다. 글이 길면 글자를 줄이고, 그래도 넘치면 「…」로 끝낸다(전체 글은 함께 보내는 글에)
     ═══════════════════════════════════════════════════════════════ */
  const W = 1600, H = 1176;
  const TITLE_FONT = '"Memoir Cover Serif", "Noto Serif KR", "Batang", "바탕", serif';
  const BODY_FONT = '"Bookk Myungjo", "Memoir Cover Serif", "Noto Serif KR", "Batang", serif';
  const SANS = '"Pretendard Variable", Pretendard, "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  const INK = '#2f2622', BROWN = '#5a3a22', MUTED = '#9b7a52', RULE = '#e0d2bd';
  function wrap(ctx, text, width) {
    const lines = [];
    String(text).split('\n').forEach((para) => {
      if (!para.trim()) { if (lines.length && lines[lines.length - 1] !== '') lines.push(''); return; }
      let line = '';
      for (const word of para.trim().split(/(\s+)/)) {
        const next = line + word;
        if (ctx.measureText(next).width <= width) { line = next; continue; }
        if (line.trim()) { lines.push(line.trimEnd()); line = ''; }
        if (ctx.measureText(word).width <= width) { line = word.trimStart(); continue; }
        for (const ch of word) { if (ctx.measureText(line + ch).width > width) { lines.push(line); line = ''; } line += ch; }
      }
      if (line.trim()) lines.push(line.trimEnd());
    });
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    return lines;
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function iconImage(name, color) {
    const sym = document.getElementById(`i-${/^[a-z-]+$/.test(name || '') ? name : 'letter'}`) || document.getElementById('i-letter');
    if (!sym) return Promise.resolve(null);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${sym.getAttribute('viewBox') || '0 0 24 24'}" width="96" height="96" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${sym.innerHTML}</svg>`;
    return new Promise((res) => { const img = new Image(); img.onload = () => res(img); img.onerror = () => res(null); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
  }
  function dateParts(d) { const m = String(d || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/); return m ? [m[1], `${String(m[2]).padStart(2, '0')}.${String(m[3]).padStart(2, '0')}`] : ['', '']; }
  async function render(card) {
    try { await Promise.all([document.fonts.load(`600 64px ${TITLE_FONT}`, card.title || '가'), document.fonts.load(`400 38px ${BODY_FONT}`, `${card.body || ''}가`), document.fonts.ready]); } catch (_) {}
    const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
    if (!card.__bare) { ctx.fillStyle = '#f4efe6'; ctx.fillRect(0, 0, W, H); }
    // 엽서 — 진한 갈색 테두리 · 종이
    const px = 64, py = 64, pw = W - 128, ph = H - 64 - 118;
    ctx.save(); ctx.shadowColor = 'rgba(70,45,20,.18)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
    ctx.fillStyle = card.yellow ? '#fdf6df' : '#fdfaf2'; rr(ctx, px, py, pw, ph, 20); ctx.fill(); ctx.restore();
    ctx.lineWidth = 8; ctx.strokeStyle = BROWN; rr(ctx, px + 4, py + 4, pw - 8, ph - 8, 18); ctx.stroke();
    const ix = px + 92;
    // 우표 (톱니 · 살짝 기울임)
    const sw = 168, sh = 184, sx = px + pw - 96 - sw, sy = py + 56;
    ctx.save(); ctx.translate(sx + sw / 2, sy + sh / 2); ctx.rotate(4 * Math.PI / 180);
    ctx.fillStyle = '#fbf6ea'; ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
    ctx.fillStyle = '#8a6a4a';
    for (let t = 0; t <= 1.0001; t += 1 / 16) { [[-sw / 2 + sw * t, -sh / 2], [-sw / 2 + sw * t, sh / 2]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 3.2, 0, 7); ctx.fill(); }); }
    for (let t = 0; t <= 1.0001; t += 1 / 18) { [[-sw / 2, -sh / 2 + sh * t], [sw / 2, -sh / 2 + sh * t]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 3.2, 0, 7); ctx.fill(); }); }
    ctx.strokeStyle = '#b39572'; ctx.lineWidth = 3; ctx.strokeRect(-sw / 2 + 18, -sh / 2 + 18, sw - 36, sh - 36);
    const ic = await iconImage(card.icon || 'leaf', '#6b4a2e'); if (ic) ctx.drawImage(ic, -44, -44, 88, 88);
    ctx.restore();
    // 소인 (날짜) · 물결
    const [yy, md] = dateParts(card.date); const mx = sx - 30, my = sy + sh - 34;
    ctx.fillStyle = card.yellow ? '#fdf6df' : '#fdfaf2'; ctx.beginPath(); ctx.arc(mx, my, 66, 0, 7); ctx.fill(); ctx.strokeStyle = '#8a6a4a'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(mx, my, 64, 0, 7); ctx.stroke(); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mx, my, 54, 0, 7); ctx.stroke();
    ctx.fillStyle = '#8a6a4a'; ctx.textAlign = 'center'; ctx.font = `400 26px ${TITLE_FONT}`; ctx.fillText(yy, mx, my - 4); ctx.fillText(md, mx, my + 28); ctx.textAlign = 'left';
    ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) { const y0 = my - 30 + k * 24, x0 = mx - 222, x1 = mx - 90; ctx.beginPath(); for (let x = x0; x <= x1; x += 2) { const y = y0 + Math.sin((x - x0) / 126 * Math.PI * 2) * 6; x === x0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); }
    // 분류 · 제목
    const titleMax = (mx - 230) - ix;
    ctx.fillStyle = MUTED; ctx.font = `400 36px ${TITLE_FONT}`; ctx.fillText(card.category || '', ix, py + 132);
    ctx.fillStyle = INK; let ts = 68; ctx.font = `700 ${ts}px ${TITLE_FONT}`;
    while (ctx.measureText(card.title || '').width > titleMax && ts > 48) { ts -= 2; ctx.font = `700 ${ts}px ${TITLE_FONT}`; }
    let tl = wrap(ctx, card.title || '엽서', titleMax).slice(0, 2);
    tl.forEach((t, i) => ctx.fillText(t, ix, py + 228 + i * (ts + 14)));
    const top = Math.max(py + 228 + (tl.length - 1) * (ts + 14) + 74, sy + sh + 60);
    const bottom = py + ph - 86;
    // 왼쪽 글 · 가운데 줄 · 오른쪽 사진
    const hasPhoto = !!(card.photo && card.photo.naturalWidth);
    const divX = hasPhoto ? px + Math.round(pw * 0.475) : 0;
    const tw = hasPhoto ? divX - 52 - ix : pw - 184;
    let size = 40, lh = 78, lines;
    for (;;) { ctx.font = `400 ${size}px ${BODY_FONT}`; lines = wrap(ctx, card.body || '', tw); if (top + lines.length * lh <= bottom || size <= 30) break; size -= 2; lh = Math.round(size * 1.95); }
    const max = Math.max(1, Math.floor((bottom - top) / lh)); const clipped = lines.length > max;
    if (clipped) { lines = lines.slice(0, max); while (lines.length > 1 && !lines[lines.length - 1].trim()) lines.pop(); const n = lines.length - 1; let last = lines[n]; while (last && ctx.measureText(`${last}…`).width > tw) last = last.slice(0, -1); lines[n] = `${last.trimEnd()}…`; }
    ctx.strokeStyle = RULE; ctx.lineWidth = 3;
    for (let i = 0; i < max; i++) { const y = top + (i + 1) * lh - lh * 0.2; ctx.beginPath(); ctx.moveTo(ix, y); ctx.lineTo(ix + tw, y); ctx.stroke(); }
    ctx.fillStyle = '#3a2f28'; lines.forEach((t, i) => ctx.fillText(t, ix, top + (i + 1) * lh - lh * 0.36));
    if (hasPhoto) {
      ctx.strokeStyle = '#d6c6ae'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(divX, top - 10); ctx.lineTo(divX, bottom); ctx.stroke();
      const ax = divX + 60, aw = px + pw - 92 - ax, capH = card.caption ? 64 : 0, ah = bottom - top - capH;
      const p = card.photo, k = Math.min((aw - 40) / p.naturalWidth, (ah - 40) / p.naturalHeight);
      const w = Math.round(p.naturalWidth * k), h = Math.round(p.naturalHeight * k), fx = ax + (aw - w) / 2, fy = top + (ah - h) / 2;
      ctx.fillStyle = '#fffdf8'; ctx.fillRect(fx - 20, fy - 20, w + 40, h + 40);
      ctx.strokeStyle = BROWN; ctx.lineWidth = 3; ctx.strokeRect(fx - 20, fy - 20, w + 40, h + 40);
      ctx.drawImage(p, fx, fy, w, h);
      if (card.caption) { ctx.fillStyle = MUTED; ctx.font = `400 32px ${SANS}`; ctx.textAlign = 'center'; let cap = card.caption; while (cap && ctx.measureText(cap).width > aw) cap = cap.slice(0, -1); ctx.fillText(cap, ax + aw / 2, fy + h + 20 + 48); ctx.textAlign = 'left'; }
    }
    // 누구의 이야기 — 엽서 오른쪽 아래
    ctx.fillStyle = '#7a5a3a'; ctx.font = `600 32px ${TITLE_FONT}`; ctx.textAlign = 'right';
    ctx.fillText(card.who ? `— ${card.who}의 이야기` : '— 나의 이야기', px + pw - 92, py + ph - 38); ctx.textAlign = 'left';
    if (!card.__bare) {
    // 맨 아래 — 내말싸미
    ctx.fillStyle = '#6b5440'; ctx.font = `600 36px ${TITLE_FONT}`; ctx.fillText('내말싸미', px + 6, H - 50);
    ctx.font = `400 26px ${SANS}`; ctx.fillStyle = '#8a7563'; ctx.fillText('목소리로 남긴 이야기 · naemalssami.com', px + 172, H - 52);
    }
    if (card.__bare) return {canvas: c, clipped, px, py, pw, ph};
    const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
    return {blob, clipped, url: URL.createObjectURL(blob)};
  }
  // ── 보드 띠 — v1.30 밝은 오트밀(민무늬) + 갈색 틀. 엽서보기 보드와 같은 바탕 ──
  function boardFill(ctx, w, h) {
    ctx.fillStyle = '#d7c9b3'; ctx.fillRect(0, 0, w, h);
    const hi = ctx.createRadialGradient(w * .3, h * .15, 0, w * .3, h * .15, Math.max(w, h) * .65); hi.addColorStop(0, '#e1d5c2'); hi.addColorStop(1, 'rgba(225,213,194,0)');
    ctx.fillStyle = hi; ctx.fillRect(0, 0, w, h);
    const lo = ctx.createRadialGradient(w * .8, h * .95, 0, w * .8, h * .95, Math.max(w, h) * .6); lo.addColorStop(0, '#cfc0a8'); lo.addColorStop(1, 'rgba(207,192,168,0)');
    ctx.fillStyle = lo; ctx.fillRect(0, 0, w, h);
  }
  function pinAt(ctx, x, y, r) {
    ctx.fillStyle = 'rgba(40,20,10,.35)'; ctx.beginPath(); ctx.ellipse(x + r * .35, y + r * .6, r * .95, r * .5, 0, 0, 7); ctx.fill();
    const g = ctx.createRadialGradient(x - r * .33, y - r * .33, r * .15, x, y, r * 1.1); g.addColorStop(0, '#e46b5f'); g.addColorStop(1, '#8d1f1c');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  async function renderBoard(card, kind) {
    const inner = await render(Object.assign({}, card, {__bare: true}));
    const src = inner.canvas, cx0 = inner.px, cy0 = inner.py, cw = inner.pw, ch = inner.ph;
    let W2, H2, scale, ox, oy, rot, foot;
    if (kind === 'thin') { const band = 34; scale = 1; W2 = cw + band * 2; foot = 92; H2 = ch + band + foot; ox = band; oy = band; rot = 0; }
    else { W2 = 1600; scale = 0.84; ox = (W2 - cw * scale) / 2; oy = 110; H2 = Math.round(oy + ch * scale + 170); rot = -1.2; foot = 0; }
    const c = document.createElement('canvas'); c.width = W2; c.height = H2; const ctx = c.getContext('2d');
    boardFill(ctx, W2, H2);
    ctx.strokeStyle = '#8b6a4b'; ctx.lineWidth = kind === 'thin' ? 12 : 30; ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, W2 - ctx.lineWidth, H2 - ctx.lineWidth);
    ctx.save();
    const w = cw * scale, h = ch * scale;
    ctx.translate(ox + w / 2, oy + h / 2); ctx.rotate(rot * Math.PI / 180);
    ctx.shadowColor = 'rgba(59,34,14,.38)'; ctx.shadowBlur = kind === 'thin' ? 16 : 34; ctx.shadowOffsetY = kind === 'thin' ? 6 : 16;
    ctx.fillStyle = card.yellow ? '#fdf6df' : '#fdfaf2'; rr(ctx, -w / 2, -h / 2, w, h, 20 * scale); ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.drawImage(src, cx0, cy0, cw, ch, -w / 2, -h / 2, w, h);
    ctx.restore();
    pinAt(ctx, ox + w / 2, oy + 6, kind === 'thin' ? 20 : 24);
    ctx.textAlign = 'center';
    const fy = kind === 'thin' ? H2 - 34 : H2 - 70;
    ctx.fillStyle = '#5a3a22'; ctx.font = `600 ${kind === 'thin' ? 32 : 38}px ${TITLE_FONT}`;
    if (kind === 'thin') { ctx.textAlign = 'left'; ctx.fillText('내말싸미', ox + 4, fy); ctx.font = `400 24px ${SANS}`; ctx.fillStyle = '#7a5f45'; ctx.fillText('목소리로 남긴 이야기 · naemalssami.com', ox + 150, fy - 2); }
    else { ctx.fillText('내말싸미', W2 / 2, fy - 36); ctx.font = `400 26px ${SANS}`; ctx.fillStyle = '#7a5f45'; ctx.fillText('목소리로 남긴 이야기 · naemalssami.com', W2 / 2, fy); }
    ctx.textAlign = 'left';
    const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
    return {blob, clipped: inner.clipped, url: URL.createObjectURL(blob)};
  }
  /**
   * @param {{title:string, body:string, date:string, category?:string, icon?:string, who?:string, yellow?:boolean, photo?:HTMLImageElement, caption?:string}} card
   * @returns {Promise<{blob: Blob, clipped: boolean, url: string}>}
   */
  const draw = (card) => renderBoard(card, 'thin');
  const fileName = (title) => `${String(title || '엽서').replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 40) || '엽서'}.png`;
  window.MemoirPostcardImage = {render: draw, fileName};
}());
