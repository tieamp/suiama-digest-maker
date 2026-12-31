/* 完成動画の見た目。デザインを変えるときは、このファイルだけを書き換える。
   返すもの: face(曲) … 曲ごとの絵（いまは回る盤面）を s.face に作っておく
             draw(t, END, put, b, st) … 時刻 t 秒の1コマを g に描く
   座標は常に W×H（4Kで書き出すときも同じ。拡大は app.js がする）。
   t: いまの秒  END: 全体の秒  b: 音の強さ48本（0〜1、低い音から）
   put(g, x, y, 幅, 高さ): ライブ映像を描く（縦横比は W:VH で切り出し済み）
   st.runs: [{t: 始まりの秒, id: 曲, title: 出す名前, note: 備考（新曲など）, nc: 曲数に数えない（MCなど）}] 曲の並び  st.date / st.venue / st.event: 文字  st.lyr: 歌詞を出すか
   光の演出は FL.paint(g, t, st.fx, st.power) で、映像の上（0,0〜W,VH）に重ねる。種類は flare.js
   歌詞は lyricAt(いまの曲の run, t) が {text, in: 出てからの秒} か null を返す
   同じ t なら必ず同じ絵になるように書く（乱数や現在時刻を使わない。書き出しと画面がずれる） */
export function createDesign(E) {
const { g, cv, W, H, VH, FPS, TAU, C, CN, TH, cl, eo, rgb, hue, loadBlob, byId, blank, lyricAt, FL } = E, Y = TH.accent;
const tiny = document.createElement('canvas'); tiny.width = 20; tiny.height = 12; const tg = tiny.getContext('2d');
/* ---------- 盤面 ---------- */
async function face(s) {
  const d = document.createElement('canvas'); d.width = d.height = 520 * E.K; const q = d.getContext('2d'); q.scale(E.K, E.K); q.imageSmoothingQuality = 'high'; q.beginPath(); q.arc(260, 260, 258, 0, TAU); q.clip();
  let im = null; if (s.jacket) try { im = await loadBlob(s.jacket); } catch {}
  if (im) { const m = Math.min(im.width, im.height); q.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, 520, 520); }
  else {
    let k = q.createConicGradient(0, 260, 260); for (let i = 0; i <= CN; i++) k.addColorStop(i / CN, C[i % CN]); q.fillStyle = k; q.fillRect(0, 0, 520, 520);
    k = q.createRadialGradient(260, 260, 70, 260, 260, 260); k.addColorStop(0, 'rgba(255,226,238,.97)'); k.addColorStop(.86, 'rgba(255,205,225,.95)'); k.addColorStop(.92, 'rgba(255,205,225,.12)'); q.fillStyle = k; q.fillRect(0, 0, 520, 520);
    const w = 250, h = w * E.logo.height / E.logo.width; q.drawImage(E.logo, 260 - w / 2, 52, w, h); q.save(); q.translate(260, 260); q.rotate(Math.PI); q.drawImage(E.logo, -w / 2, -208, w, h); q.restore();
  }
  q.strokeStyle = 'rgba(255,255,255,.07)'; for (let r = 92; r < 256; r += 7) { q.beginPath(); q.arc(260, 260, r, 0, TAU); q.stroke(); }
  s.face = d;
}

/* ---------- 1コマ ---------- */
const FF = `"${TH.titleFont}","${TH.textFont}",sans-serif`, JF = `"${TH.textFont}",sans-serif`, LF = `"${TH.lyricFont}","Yu Mincho","Hiragino Mincho ProN",serif`;
function fit(c, t, w, s, min) { for (; ; s -= 2) { c.font = `400 ${s}px ${FF}`; if (s <= min || c.measureText(t).width <= w) return s; } }
/* 曲名: 1行で入らない長さなら2行に分ける。y は1行のときの下端 */
function title(t, x, y, w) {
  if (fit(g, t, w, 68, 28) > 28 || g.measureText(t).width <= w) { g.fillText(t, x, y); return; }
  g.font = `400 34px ${FF}`; const l = wrap(t, w); let z = 34; while (z > 14 && Math.max(...l.map(q => g.measureText(q).width)) > w) g.font = `400 ${--z}px ${FF}`;
  l.forEach((q, i) => g.fillText(q, x, y - 33 + i * 40));
}
function disc(s, x, y, R, a) {
  g.save(); g.translate(x, y); g.fillStyle = 'rgba(120,6,62,.25)'; g.beginPath(); g.arc(8, 14, R + 2, 0, TAU); g.fill();
  g.save(); g.rotate(a); g.drawImage(s.face, -R, -R, R * 2, R * 2); g.restore();
  g.save(); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip(); g.globalCompositeOperation = 'screen'; const k = g.createConicGradient(-.7, 0, 0);
  [[0, '255,255,255,0'], [.05, '120,220,255,.3'], [.09, '255,255,255,.55'], [.13, '255,170,240,.28'], [.2, '255,255,255,0'], [.5, '255,255,255,0'], [.55, '255,230,120,.24'], [.59, '255,255,255,.45'], [.63, '130,255,200,.24'], [.7, '255,255,255,0'], [1, '255,255,255,0']].forEach(p => k.addColorStop(p[0], `rgba(${p[1]})`)); g.fillStyle = k; g.fillRect(-R, -R, R * 2, R * 2); g.restore();
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(0, 0, R - 1.5, 0, TAU); g.stroke();
  const h = R * .29; g.fillStyle = 'rgba(225,232,245,.92)'; g.beginPath(); g.arc(0, 0, h, 0, TAU); g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(90,100,130,.55)'; [.97, .72, .5].forEach(r => { g.beginPath(); g.arc(0, 0, h * r, 0, TAU); g.stroke(); }); g.fillStyle = '#0A0F22'; g.beginPath(); g.arc(0, 0, h * .36, 0, TAU); g.fill(); g.restore();
}
function wrap(t, max) { if (g.measureText(t).width <= max) return [t]; let best = null; const cut = []; for (let i = 1; i < t.length; i++) if (/[\s　]/.test(t[i])) cut.push(i); const all = cut.length ? cut : [...Array(t.length - 1).keys()].map(i => i + 1); for (const i of all) { const a = t.slice(0, i).trim(), b = t.slice(i).trim(), m = Math.max(g.measureText(a).width, g.measureText(b).width); if (!best || m < best.m) best = { m, l: [a, b] }; } return best.l; }
function drawLyric(ly) {
  let s = TH.lyricSize, ls; for (; ; s -= 2) { g.font = `800 ${s}px ${LF}`; ls = wrap(ly.text, 960); if (s <= 22 || Math.max(...ls.map(x => g.measureText(x).width)) <= 960) break; }
  const q = eo((ly.in + .03) / .18); g.save(); g.globalAlpha = q; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = s * .16; g.strokeStyle = 'rgba(120,6,62,.9)'; g.fillStyle = '#fff'; g.shadowColor = 'rgba(80,0,40,.7)';
  ls.forEach((x, i) => { const y = VH - 34 - (ls.length - 1 - i) * s * 1.35 + (1 - q) * 8; g.shadowBlur = 16 * E.K; g.strokeText(x, W / 2, y); g.shadowBlur = 0; g.fillText(x, W / 2, y); }); g.restore();
}
/* ---------- 下の動き ---------- */
/* どれも t と音の強さ b だけで決まる（乱数なし）。描く範囲は y=1110〜1350、このあと上に文字とロゴが乗る */
const PA = ['#FF8FB4', '#FFD664', '#86CFFB', '#D6B4FF', '#9FE3BE'], OUT = '#fff', fr = x => x - Math.floor(x), h1 = i => fr(Math.sin(i * 91.7 + 3.1) * 4375.85);
const heartP = r => { const p = new Path2D(); p.moveTo(0, r * .92); p.bezierCurveTo(-r * 1.55, -r * .15, -r * .8, -r * 1.2, 0, -r * .42); p.bezierCurveTo(r * .8, -r * 1.2, r * 1.55, -r * .15, 0, r * .92); return p; };
const starP = r => { const p = new Path2D(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .55 : r; p[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } p.closePath(); return p; };
const circ = (x, y, r) => { const p = new Path2D(); p.arc(x, y, r, 0, TAU); return p; };
/* 白いふちの付いたシール風に塗る */
const seal = (p, c, w = 9) => { g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = OUT; g.lineWidth = w; g.stroke(p); g.fillStyle = c; g.fill(p); };
const shine = (x, y, r) => { g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(x, y, r, r * .6, -.7, 0, TAU); g.fill(); };
const face2 = (y, s) => { g.fillStyle = '#7A2A50'; [-1, 1].forEach(d => { g.beginPath(); g.arc(d * s * .32, y, s * .075, 0, TAU); g.fill(); }); g.strokeStyle = '#7A2A50'; g.lineWidth = s * .07; g.lineCap = 'round'; g.beginPath(); g.arc(0, y + s * .06, s * .13, .25, Math.PI - .25); g.stroke(); g.fillStyle = 'rgba(255,110,150,.45)'; [-1, 1].forEach(d => { g.beginPath(); g.ellipse(d * s * .5, y + s * .14, s * .11, s * .07, 0, 0, TAU); g.fill(); }); };
const SWEET = [
  (r, c) => { /* ペロペロキャンディー */ const st = new Path2D(); st.moveTo(0, 0); st.lineTo(0, r * 1.55); g.strokeStyle = OUT; g.lineCap = 'round'; g.lineWidth = r * .42; g.stroke(st); g.strokeStyle = '#FFB3CC'; g.lineWidth = r * .18; g.stroke(st); g.save(); g.translate(0, -r * .1); seal(circ(0, 0, r), c); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = r * .15; g.beginPath(); for (let a = 0; a < 15; a += .3) { const q = a / 15 * r * .82; g[a ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.stroke(); g.restore(); },
  (r, c) => { /* 包みキャンディー */ [-1, 1].forEach(d => { const p = new Path2D(); p.moveTo(d * r * .6, 0); p.lineTo(d * r * 1.5, -r * .6); p.lineTo(d * r * 1.32, 0); p.lineTo(d * r * 1.5, r * .6); p.closePath(); seal(p, c); }); seal(circ(0, 0, r * .84), c); g.save(); g.clip(circ(0, 0, r * .84)); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = r * .24; [-.6, 0, .6].forEach(q => { g.beginPath(); g.moveTo(r * (q - .4), r); g.lineTo(r * (q + .4), -r); g.stroke(); }); g.restore(); },
  (r, c) => { /* マカロン */ const p = new Path2D(); p.roundRect(-r, -r * .82, r * 2, r * 1.64, r * .7); seal(p, c); g.fillStyle = '#FFF6E3'; g.beginPath(); g.roundRect(-r * 1.02, -r * .16, r * 2.04, r * .36, r * .16); g.fill(); face2(-r * .5, r * .95); },
  (r, c) => { seal(starP(r * 1.12), c, 12); face2(-r * .02, r * .95); },
  (r, c) => { seal(heartP(r), c); shine(-r * .48, -r * .38, r * .2); face2(-r * .08, r * .95); }
];
function motion(kind, t, lo, mi, hi, b) {
  g.save();
  if (kind === 'wave') { [[lo, 96, .0052, 2.1, 0], [mi, 74, .0083, -2.9, 1.7], [hi, 58, .0126, 3.8, 3.1], [(lo + mi) / 2, 84, .0068, -1.6, 4.4]].forEach((q, i) => { const amp = 10 + q[0] * q[1] * .62; const k = g.createLinearGradient(0, 0, W, 0); for (let c = 0; c <= 6; c++) k.addColorStop(c / 6, `rgb(${hue(c / 6 + i * .17 + t * .03)})`); g.strokeStyle = k; const P = new Path2D(); for (let x = -10; x <= W + 10; x += 9) { const e = .35 + .65 * Math.pow(Math.sin(Math.PI * cl(x / W)), .8), y = 1176 + e * amp * (Math.sin(x * q[2] + t * q[3] + q[4]) + .45 * Math.sin(x * q[2] * 2.3 - t * q[3] * 1.4 + i)); x < 0 ? P.moveTo(x, y) : P.lineTo(x, y); } [[22, .10], [10, .20], [3.5, .95]].forEach(z => { g.lineWidth = z[0]; g.globalAlpha = z[1]; g.stroke(P); }); }); }
  else if (kind === 'hearts') { /* 音量に合わせて伸びる棒の上で、ハートが跳ねる */
    const n = 24, w = W / n; for (let i = 0; i < n; i++) { const v = (b[(i * 7 + 3) % 24] * .55 + b[i * 2] * .45), x = w * (i + .5), h = 14 + v * 78, y = 1216 - h, c = PA[i % 3]; g.globalAlpha = .55; g.fillStyle = c; g.beginPath(); g.roundRect(x - 11, y, 22, h + 6, 11); g.fill(); g.globalAlpha = 1; g.save(); g.translate(x, y - 15 - v * 9 * Math.abs(Math.sin(t * 7 + i))); g.rotate(Math.sin(t * 3 + i) * .16); seal(heartP(15 + v * 7), c, 6); g.restore(); } }
  else if (kind === 'cloud') { /* 雲が2層で流れ、星が乗って揺れる */
    [[1190, 62, 17, '#FFC9DD', .8, 0], [1222, 74, 30, '#FFFFFF', .92, 37]].forEach(([y0, r, sp, c, al, o], L) => { const s = r * 1.45, off = (t * sp + o) % (s * 4), P = new Path2D(); P.rect(0, y0 + 8, W, H - y0); for (let i = -5; i * s - off < W + r * 2 + s * 4; i++) { const k = ((i % 4) + 4) % 4, q = r * [.82, 1.05, .7, .94][k] * (1 + lo * .1 * (k % 2 ? 1 : -.4)); const c2 = new Path2D(); c2.arc(i * s - off + s * 4, y0 + 14, q, 0, TAU); P.addPath(c2); } g.globalAlpha = al; g.fillStyle = c; g.fill(P);
      if (!L) for (let i = 0; i < 7; i++) { const x = ((i * 176 + 60 - t * 26) % (W + 180) + W + 180) % (W + 180) - 90; g.globalAlpha = 1; g.save(); g.translate(x, 1120 + 14 * Math.sin(t * 2.2 + i * 1.9) - mi * 16); g.rotate(Math.sin(t * 1.7 + i) * .25); const z = 21 + 7 * h1(i); i % 3 === 2 ? seal(heartP(z), PA[0], 7) : (seal(starP(z), PA[1 + i % 2], 8), i % 3 || face2(0, z * .9)); g.restore(); } }); }
  else if (kind === 'bubble') { /* シャボン玉とハートが下から上へ */
    for (let i = 0; i < 34; i++) { const z = h1(i), T0 = 4.2 + 3 * h1(i + 50), p = fr(t / T0 + h1(i + 90)), x = W * h1(i + 20) + Math.sin(t * 1.3 + i) * 20, y = 1222 - p * 130, r = (9 + 18 * z) * (1 + lo * .22), a = Math.min(1, p * 5, (1 - p) * 3), c = PA[i % 5]; if (a <= 0) continue; g.globalAlpha = a; g.save(); g.translate(x, y); if (i % 3 === 0) { g.rotate(Math.sin(t * 2 + i) * .3); seal(heartP(r * .8), c, 6); shine(-r * .36, -r * .3, r * .14); } else { const k = g.createRadialGradient(0, 0, r * .2, 0, 0, r); k.addColorStop(0, 'rgba(255,255,255,.15)'); k.addColorStop(.75, `rgba(${rgb(c)},.35)`); k.addColorStop(1, `rgba(${rgb(c)},.95)`); g.fillStyle = k; g.fill(circ(0, 0, r)); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2.5; g.stroke(circ(0, 0, r)); shine(-r * .42, -r * .42, r * .2); } g.restore(); } }
  else { /* お菓子が、音に合わせて跳ねながら行進する */
    const n = 11, sp = 122, L = n * sp; for (let i = 0; i < n; i++) { const x = ((i * sp + t * 58) % L + L) % L - 100, ph = fr(t * 1.05 + i * .5), hop = Math.sin(Math.PI * ph), v = b[(i * 5 + 2) % 30], y = 1172 - hop * (12 + v * 32), sq = 1 + .13 * Math.max(0, 1 - ph * 7) + .13 * Math.max(0, ph * 7 - 6); g.globalAlpha = .16 * (1.2 - hop * .7); g.fillStyle = '#A0103F'; g.beginPath(); g.ellipse(x, 1213, 34 - hop * 9, 7 - hop * 2, 0, 0, TAU); g.fill(); g.globalAlpha = 1; g.save(); g.translate(x, y + 38); g.scale(sq, 2 - sq); g.translate(0, -38); g.rotate(Math.sin(t * 3.3 + i * 1.4) * .17); const k = i % 5; if (!k) g.translate(0, -13); SWEET[k](k ? 31 : 27, PA[[2, 1, 4, 1, 0, 3, 0, 3, 2, 3, 2][i]]); g.restore(); }
    for (let i = 0; i < 9; i++) { const q = Math.pow(Math.max(0, Math.sin(t * 2.4 + i * 2.1)), 3), x = W * (i + .5) / 9 + 30 * h1(i), y = 1108 + 40 * h1(i + 9); if (q < .03) continue; g.globalAlpha = q; g.save(); g.translate(x, y); g.fillStyle = i % 2 ? '#fff' : '#FFD664'; const p = new Path2D(), r = 8 + 9 * h1(i + 4) + hi * 8; p.moveTo(0, -r); p.quadraticCurveTo(0, 0, r, 0); p.quadraticCurveTo(0, 0, 0, r); p.quadraticCurveTo(0, 0, -r, 0); p.quadraticCurveTo(0, 0, 0, -r); g.fill(p); g.restore(); } }
  g.restore();
}
/* v: {put(ctx,dx,dy,dw,dh)} 映像を描く関数、b: 48本の音の強さ */
function draw(t, END, put, b, st) {
  const av = (i, j) => { let s = 0; for (let k = i; k < j; k++) s += b[k]; return s / (j - i); }, lo = av(0, 8), mi = av(12, 30), hi = av(32, 48), R0 = st.runs; let n = 0; while (n + 1 < R0.length && t >= R0[n + 1].t) n++;
  const S = R0.map(r => { const o = byId(r.id) || blank; return { ...o, title: r.title || o.title, note: r.note ? /^[（(]/.test(r.note) ? r.note : `（${r.note}）` : '', nc: r.nc }; }), no = R0.map((r, i) => r.nc ? 0 : R0.slice(0, i + 1).filter(x => !x.nc).length), s = S[n], u = t - (n ? R0[n].t : -9), p = S[n - 1]; let k;
  g.globalAlpha = 1; g.fillStyle = TH.base; g.fillRect(0, 0, W, H); g.save(); g.beginPath(); g.rect(0, 0, W, VH); g.clip(); put(g, 0, 0, W, VH); if (st.fx) FL.paint(g, t, st.fx, st.power); g.restore();
  tg.drawImage(cv, 0, 0, W * E.K, VH * E.K, 0, 0, 20, 12); g.imageSmoothingQuality = 'high'; g.save(); g.beginPath(); g.rect(0, VH, W, H - VH); g.clip(); g.globalAlpha = .75; g.drawImage(tiny, -160, VH - 120, W + 320, H - VH + 260); g.globalAlpha = 1; k = g.createLinearGradient(0, VH, 0, H); k.addColorStop(0, `rgba(${rgb(TH.base)},.88)`); k.addColorStop(1, `rgba(${rgb(TH.base)},.95)`); g.fillStyle = k; g.fillRect(0, VH, W, H - VH);
  const mk = st.mot || 'candy'; if (mk === 'wave') motion(mk, t, lo, mi, hi, b); g.restore();
  const cx = 286, cy = 905, R = 214 * (1 + lo * .022), q = eo(u / .75), sw = n > 0 && u < .75, rot = t * TAU * .42;
  g.save(); g.translate(cx, cy); g.lineCap = 'round'; g.lineWidth = 7; for (let i = 0; i < 96; i++) { const v = b[i < 48 ? i : 95 - i] * (sw ? q : 1), a = i / 96 * TAU + Math.PI / 2, r = R + 16; g.strokeStyle = `rgba(${hue(i / 96 + t * .04)},${.45 + v * .55})`; g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a) * (r + 2 + v * 46), Math.sin(a) * (r + 2 + v * 46)); g.stroke(); } g.restore();
  if (sw) disc(p, cx - q * 640, cy, R, rot - q * 7); disc(s, sw ? cx - (1 - q) * 640 : cx, cy, R, rot - (sw ? (1 - q) * 7 : 0));
  if (mk !== 'wave') motion(mk, t, lo, mi, hi, b);
  const X = 588, XW = W - X - 44; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; [3, 14, 24, 36].forEach((j, i) => { const h = 8 + b[j] * 26; g.fillStyle = Y; g.fillRect(X + i * 11, 700 - h, 7, h); }); g.fillStyle = TH.text; g.font = `30px ${FF}`; { const h = s.nc ? 'NOW ON STAGE' : 'NOW PLAYING'; g.fillText(h, X + 56, 699); if (s.note) { /* 備考の札 */ const l = X + 56 + g.measureText(h).width + 16, m = W - 44 - l, q = s.note.replace(/^[（(]|[）)]$/g, ''), z = fit(g, q, m - 28, 24, 12), w = Math.min(m, g.measureText(q).width + 28); g.save(); g.globalAlpha = n ? eo(u / .45) : 1; g.fillStyle = Y; g.beginPath(); g.roundRect(l, 669, w, 38, 19); g.fill(); g.fillStyle = TH.onAccent; g.textAlign = 'center'; g.fillText(q, l + w / 2, 688 + z * .36, w - 16); g.restore(); } }
  g.save(); g.beginPath(); g.rect(X - 10, 706, W - X + 10, 96); g.clip(); const e = n ? eo(u / .45) : 1; g.fillStyle = TH.text; title(s.title, X, 780 + (1 - e) * 90, XW); if (e < 1) { title(p.title, X, 780 - e * 90, XW); } g.restore();
  g.fillStyle = `rgba(${rgb(TH.text)},.28)`; g.fillRect(X, 808, XW, 2);
  /* 12曲を超えたら、いまの曲が見えるように一覧を送る */
  const vis = Math.min(S.length, 12), rh = Math.min(62, 290 / vis), of = i => Math.max(0, Math.min(S.length - vis, i - 6)), sc = n ? of(n - 1) + (of(n) - of(n - 1)) * e : 0, fs = rh < 44 ? .7 : .5, ty = i => 818 + rh * (i - sc + .5), hy = n ? ty(n - 1) + (ty(n) - ty(n - 1)) * e : ty(0), row = (i, col, al) => { g.globalAlpha = al; g.fillStyle = col; g.font = `${rh * (fs - .06)}px ${FF}`; if (no[i]) g.fillText(String(no[i]).padStart(2, '0'), X + 16, ty(i) + rh * fs * .35); else { /* 曲数に数えない所は、番号の代わりに小さなハート */ g.save(); g.translate(X + 31, ty(i)); g.fill(heartP(rh * fs * .27)); g.restore(); } let q = S[i].title, m = XW - 74, nz = Math.max(12, rh * fs * .74), nw = 0; const nt = S[i].note; if (nt) { nz = fit(g, nt, m * .42, Math.round(nz), 11); nw = g.measureText(nt).width + 4; m -= nw; } const z = fit(g, q, m, Math.round(rh * fs), 14); if (g.measureText(q).width > m) { while (q.length > 1 && g.measureText(q + '…').width > m) q = q.slice(0, -1); q += '…'; } g.fillText(q, X + 66, ty(i) + rh * fs * .36); if (nt) { const w = g.measureText(q).width; g.font = `400 ${Math.min(nz, z)}px ${FF}`; g.fillText(nt, X + 70 + w, ty(i) + rh * fs * .33); } g.globalAlpha = 1; };
  g.save(); g.beginPath(); g.rect(X - 10, 816, W - X + 10, 292); g.clip(); S.forEach((o, i) => row(i, i < n ? TH.done : TH.text, 1)); g.restore(); g.fillStyle = Y; g.fillRect(X, hy - rh * .42, XW, rh * .84); g.save(); g.beginPath(); g.rect(X, hy - rh * .42, XW, rh * .84); g.clip(); S.forEach((o, i) => row(i, TH.onAccent, 1)); g.restore();
  const lw = 310 * (1 + lo * .03), lh = lw * E.logo.height / E.logo.width; g.drawImage(E.logo, W - 190 - lw / 2, 1254 - lh / 2, lw, lh);
  g.fillStyle = Y; g.font = `50px ${FF}`; const dt = st.date.replace(/-/g, '.'); let ex = 46; if (dt) { g.fillText(dt, 46, 1268); ex += g.measureText(dt).width + 22; } g.fillStyle = TH.text; if (st.venue) { let z = 30; do g.font = `900 ${z}px ${JF}`; while (g.measureText(st.venue).width > 690 - ex && --z > 16); g.fillText(st.venue, ex, 1265); } if (st.event) { fit(g, st.event, 690, 34, 18); g.fillText(st.event, 46, 1315); }
  g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(0, VH - 4, W, 12); const pw = W * cl((t + 1 / FPS) / END); C.forEach((c, i) => { const a = W * i / CN, z = Math.min(W * (i + 1) / CN, pw); if (z > a) { g.fillStyle = c; g.fillRect(a, VH - 4, z - a, 12); } }); g.fillStyle = TH.text; R0.forEach((o, i) => { if (i) g.fillRect(W * o.t / END - 2, VH - 4, 4, 12); });
  if (st.lyr) { const ly = st.sample ? { text: st.sample, in: 1 } : lyricAt(R0[n], t); if (ly) drawLyric(ly); }
}
return { face, draw };
}
