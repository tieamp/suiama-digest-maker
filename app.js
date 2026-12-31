import * as MB from './mediabunny.js';
import { FLARES, makeFlare } from './flare.js';
import { GROUP } from './group.js';
import { createDesign } from './design.js';
/* ツールの版。直して公開するたびに番号と日付を変える（曲を足したときの group.js の version とは別）。
   同じ番号を version.json と、index.html の app.js?v= にも入れる */
const VER = '1.5', VDAY = '2026/12/31';
const $ = s => document.getElementById(s), W = GROUP.size.width, H = GROUP.size.height, VH = GROUP.size.video, FPS = 30, NB = 48, C = GROUP.colors, CN = C.length, TH = GROUP.theme, Y = TH.accent, TAU = Math.PI * 2, MR = 11025 / 512;
const cl = x => Math.max(0, Math.min(1, x)), eo = x => 1 - Math.pow(1 - cl(x), 3), mmss = t => { t = Math.max(0, t); return Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0'); };
const parseT = s => { const m = String(s).trim().match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); return m ? (+m[1] || 0) * 60 + +m[2] : NaN; };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hue = p => { p = ((p % 1) + 1) % 1 * CN; const a = rgb(C[Math.floor(p) % CN]), b = rgb(C[(Math.floor(p) + 1) % CN]), k = p % 1; return a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(); };
const loadImg = src => new Promise((r, j) => { const m = new Image(); m.onload = () => r(m); m.onerror = () => j(Error('画像を読み込めませんでした')); m.src = src; });
const loadBlob = async b => { const u = URL.createObjectURL(b); try { return await loadImg(u); } finally { URL.revokeObjectURL(u); } };

/* ---------- 曲の保管（このブラウザの中） ---------- */
let dbh = null, songs = [];
const open = () => new Promise((r, j) => { const q = indexedDB.open(GROUP.key + '-digest', 1); q.onupgradeneeded = () => { q.result.createObjectStore('songs', { keyPath: 'id' }); q.result.createObjectStore('meta'); }; q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
const tx = (st, mode, fn) => new Promise((r, j) => { if (!dbh) return r(); const t = dbh.transaction(st, mode), q = fn(t.objectStore(st)); t.oncomplete = () => r(q && q.result); t.onerror = t.onabort = () => j(t.error); });
const store = ({ id, title, jacket, feat, dur, pcm, lyrics, text }) => tx('songs', 'readwrite', s => s.put({ id, title, jacket, feat, dur, pcm, lyrics, text }));
const byId = id => songs.find(s => s.id === id), uid = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/* 曲の一覧 [アルバム名, [[曲名, ジャケット], …]] */
const ALB = GROUP.albums;
const PRE = ALB.flatMap(([al, l]) => l.map(x => [...x, al]));
const key = s => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), OTHER = 'そのほか';
const rank = s => { const i = PRE.findIndex(x => key(x[0]) === key(s.title)); return i < 0 ? 999 : i; }, albumOf = s => PRE[rank(s)]?.[2] || OTHER, sortSongs = () => songs.sort((a, b) => rank(a) - rank(b));
/* ファイル名 → 登録済みの曲。後ろに「ショート」「ohohlong」などが付いていても見つける */
const ALIAS = GROUP.alias || {};
function findSong(nm) { let k = key(nm); for (const a in ALIAS) if (k.startsWith(a)) k = key(ALIAS[a]); return songs.find(s => key(s.title) === k) || songs.filter(s => key(s.title).length > 3 && k.startsWith(key(s.title))).sort((a, b) => key(b.title).length - key(a.title).length)[0]; }
let logo;
/* 文字の書体と、ツール画面の色・名前を設定から入れる */
{ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?' + [TH.titleFont, TH.textFont + ':wght@500;700;900', TH.lyricFont + ':wght@400;700;800'].map(f => 'family=' + f.replace(/ /g, '+')).join('&') + '&display=swap'; document.head.append(l); for (const k in GROUP.screen) document.documentElement.style.setProperty('--' + k, GROUP.screen[k]); $('gname').textContent = GROUP.name + ' ダイジェスト動画メーカー'; { const v = document.createElement('small'); v.id = 'ver0'; v.textContent = `v${VER}（${VDAY}）`; $('gname').append(' ', v); } [...$('q').options].forEach(o => { const m = o.value === 'max' ? 2 : 1; o.textContent += `（${W * m}×${H * m}）`; }); cvSize(); }
function cvSize() { $('cv').width = W; $('cv').height = H; }

/* ---------- 盤面 ---------- */
const blank = { title: '曲名を選んでください' };

/* ---------- 描画 ---------- */
const FL = makeFlare(W, VH, C);
const cv = $('cv'), g = cv.getContext('2d');
/* 描く細かさ。4Kで書き出すときだけ2倍にする（座標は1080×1350のまま） */
let K = 1;
async function scale(k) { if (k !== K) { K = k; cv.width = W * k; cv.height = H * k; g.setTransform(k, 0, 0, k, 0, 0); await Promise.all([...songs, blank].filter(s => k === 1 || runs.some(r => byId(r.id) === s)).map(face)); } g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; }
/* 見た目は design.js が描く */
const { face, draw } = createDesign({ g, cv, W, H, VH, FPS, NB, TAU, C, CN, TH, cl, eo, rgb, hue, loadBlob, byId, blank, lyricAt, FL, get K() { return K; }, get logo() { return logo; } });
/* 切り出し範囲。元の動画のロゴ(左上)と曲名(右上)を外す */
function cropOf(w, h, on) { let x = 0, y = 0, cw = w, ch = h; if (on && w > h) { x = w * .075; y = h * .139; cw = w * .85; ch = h * .85; } const A = W / VH; if (cw / ch > A) { const n = ch * A; x += (cw - n) / 2; cw = n; } else { const n = cw / A; y += (ch - n) * (h > w ? .35 : .5); ch = n; } return [x, y, cw, ch]; }

/* ---------- 音の処理 ---------- */
const late = (pr, ms, msg) => { let h; return Promise.race([pr, new Promise((_, j) => h = setTimeout(() => j(Error(msg)), ms))]).finally(() => clearTimeout(h)); };
/* 1つ進むのに ms より長くかかったら、待ち続けずにやめる */
async function* guard(it, ms, msg) { try { for (;;) { const n = await late(it.next(), ms, msg); if (n.done) return; yield n.value; } } finally { it.return?.().catch?.(() => {}); } }
/* 判別は別の枠で動かす。起動の返事がなければ、読み込み方を変えて試す */
const jobs = new Map(); let jn = 0, wk = null;
const start = mk => new Promise((ok, no) => { let w; try { w = mk(); } catch (e) { return no(e); } const h = setTimeout(() => { w.terminate(); no(Error('x')); }, 6000); w.onerror = () => { clearTimeout(h); no(Error('x')); }; w.onmessage = () => { clearTimeout(h); w.onmessage = e => { const { job, p, done, error } = e.data, j = jobs.get(job); if (!j) return; if (p != null) return j.p && j.p(p); jobs.delete(job); error ? j.no(Error(error)) : j.ok(done); }; w.onerror = () => { wk = null; for (const j of jobs.values()) j.no(Error('曲の判別が途中で止まりました')); jobs.clear(); }; ok(w); }; w.postMessage({ kind: 'ping' }); });
const engine = () => wk ??= start(() => new Worker('match.js')).catch(async () => { const t = await (await fetch('match.js')).text(); return start(() => new Worker(URL.createObjectURL(new Blob([t], { type: 'text/javascript' })))); }).catch(() => { wk = null; throw Error('このブラウザでは曲の判別を動かせませんでした'); });
const ask = async (msg, p, tr = []) => { const w = await engine(); return late(new Promise((ok, no) => { jobs.set(++jn, { ok, no, p }); w.postMessage({ job: jn, ...msg }, tr); }), 240000, '曲の判別に時間がかかりすぎたので止めました'); };
const mono = b => { const a = b.getChannelData(0).slice(); for (let c = 1; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < a.length; i++) a[i] += d[i]; } if (b.numberOfChannels > 1) for (let i = 0; i < a.length; i++) a[i] /= b.numberOfChannels; return a; };
async function resample(pcm, from, to) { const c = new OfflineAudioContext(1, Math.max(1, Math.ceil(pcm.length * to / from)), to), b = c.createBuffer(1, pcm.length, from); b.copyToChannel(pcm, 0); const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(); return (await c.startRendering()).getChannelData(0); }
async function addAudio(s, file) {
  let buf; try { buf = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await file.arrayBuffer()); } catch { throw Error(/\.(mp4|mov|m4v)$/i.test(file.name) ? `「${file.name}」は動画です。音源（wav、mp3、m4a）を選んでください` : `「${file.name}」を音声として読めませんでした`); }
  const m = mono(buf), pcm = new Int16Array(m.length); for (let i = 0; i < m.length; i++) pcm[i] = Math.max(-1, Math.min(1, m[i])) * 32767;
  const lo = await resample(m, 16000, 11025), feat = await ask({ kind: 'feat', pcm: lo }, null, [lo.buffer]); if (s.feat) await shift(s, feat); s.feat = feat; s.pcm = pcm; s.dur = buf.duration;
}
/* 別の版の音源（ライブ用など）に替えたとき、歌詞の時間を新しい音源に合わせ直す */
async function shift(s, feat) {
  if (!s.lyrics?.some(l => l.text)) return; const seg = (await ask({ kind: 'match', live: feat, songs: [{ id: 'o', feat: s.feat }] })).filter(x => x.id), len = feat.length / 72 / MR; if (!seg.length) return;
  /* ほぼ同じ長さで合う版なら、いちばん長く合ったずれを全体に使う（くり返しのサビへの取り違えを防ぐ） */
  const sum = new Map(); seg.forEach((g, i) => { const k = [...sum.keys()].find(k => Math.abs(k - g.off) < .15) ?? g.off; sum.set(k, (sum.get(k) || 0) + (seg[i + 1]?.t ?? len) - g.t); }); const [top, tl] = [...sum].sort((a, b) => b[1] - a[1])[0]; if (tl > len * .55) seg.splice(0, seg.length, { t: 0, off: top });
  s.lyrics = s.lyrics.map(l => { let best = seg[0], bd = 1e9; seg.forEach((g, i) => { const t = l.t - g.off, a = g.t, b = seg[i + 1]?.t ?? len, d = t < a ? a - t : t > b ? t - b : 0; if (d < bd) { bd = d; best = g; } }); return { text: l.text, t: Math.max(0, l.t - best.off) }; }).sort((a, b) => a.t - b.t);
}
/* 48本の音の強さ × 30コマ/秒 */
async function bars(pcm, rate, n) {
  const N = 2048, cos = [], ed = Array.from({ length: NB + 1 }, (_, i) => 45 * Math.pow(10500 / 45, i / NB)), w = Float32Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(TAU * i / N)), re = new Float32Array(N), im = new Float32Array(N), out = new Float32Array(n * NB), rv = new Uint16Array(N); for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < 11; b++) r |= (i >> b & 1) << (10 - b); rv[i] = r; } for (let i = 0; i < N / 2; i++) cos.push([Math.cos(TAU * i / N), -Math.sin(TAU * i / N)]);
  for (let f = 0; f < n; f++) {
    const c = Math.round(f / FPS * rate) - N / 2; for (let i = 0; i < N; i++) { re[rv[i]] = (pcm[c + i] || 0) * w[i]; im[i] = 0; }
    for (let s = 2; s <= N; s *= 2) { const h = s / 2, st = N / s; for (let i = 0; i < N; i += s) for (let k = 0; k < h; k++) { const [a, b] = cos[k * st], p = i + k, q = p + h, x = re[q] * a - im[q] * b, y = re[q] * b + im[q] * a; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; } }
    for (let b = 0; b < NB; b++) { const a = Math.floor(ed[b] * N / rate), z = Math.max(a + 1, Math.floor(ed[b + 1] * N / rate)); let s = 0; for (let k = a; k < z; k++) s += Math.hypot(re[k], im[k]); out[f * NB + b] = 20 * Math.log10(s / (z - a) + 1e-3); }
    if (f % 300 === 299) await new Promise(r => setTimeout(r));
  }
  for (let b = 0; b < NB; b++) { const v = new Float32Array(n); for (let f = 0; f < n; f++) v[f] = out[f * NB + b]; const s = v.slice().sort(), l = s[Math.floor(n * .25)], h = s[Math.floor(n * .99)]; let o = 0; for (let f = 0; f < n; f++) { const x = Math.pow(cl((v[f] - l) / (h - l + 1e-6)), 1.4); o = x > o ? o * .25 + x * .75 : Math.max(x, o * .8); out[f * NB + b] = o; } }
  return out;
}

/* ---------- 動画（複数）とカット ---------- */
/* srcs: 読み込んだ動画。cuts: 使う部分 {s:動画の番号, in, out, song:手で選んだ曲}。runs: できあがりの時間での曲の並び */
let pvOn = false, only = false;
let srcs = [], cuts = [], runs = [], busy = false, demo = null, solo = false, sel = 0, T = 0, playing = false, past = [], nud = {}, fx = [], fxs = [], ttl = {};
/* 動画に出す曲名: 手で入れた名前があればそれ、なければ登録した曲名。ttl は曲ごと、曲が決まっていない所はカットに付ける */
const titleOf = r => r && ((r.id ? ttl[r.id] : r.ttl) || byId(r.id)?.title || (r.nc ? 'MC' : undefined));
/* 備考（新曲・カバーなど）と、曲数に数えない印（MCなど）。曲が決まっている所は ttl に「#note:曲」「#nc:曲」として、ほかは曲の並びかカットに付ける */
const noteOf = r => (r.id ? ttl['#note:' + r.id] : r.note) || '', ncOf = r => !!(r.id ? ttl['#nc:' + r.id] : r.nc);
const look = () => ({ runs: runs.map(r => ({ ...r, title: titleOf(r), note: noteOf(r), nc: ncOf(r) })), mot: $('mot').value, date: $('date').value, venue: $('venue').value.trim(), event: $('event').value.trim(), lyr: $('lyr').checked, fx: fxs, power: +$('fxp').value });
const starts = () => { let t = 0; return cuts.map(c => { const s = t; t += c.out - c.in; return s; }); }, total = () => cuts.reduce((a, c) => a + c.out - c.in, 0);
const cutAt = t => { const st = starts(); let i = 0; while (i + 1 < cuts.length && t >= st[i + 1] - 1e-4) i++; return [i, st[i] || 0]; };
/* いまの歌詞。手で付けた行があればそれを、なければ曲の歌詞の時間を使う */
function lyricAt(run, t) {
  const s = byId(run.id); if (!s || !cuts.length) return null; const [i, st] = cutAt(t), c = cuts[i], S = srcs[c.s], man = S.ly[run.id];
  const pick = (L, p, lo) => { let k = -1; while (k + 1 < L.length && L[k + 1].t <= p) k++; if (k < 0) return null; const l = L[k], n = L[k + 1], end = Math.min(n ? n.t : l.t + 6, l.t + 12); return !l.text || p >= end ? null : { text: l.text, in: p - Math.max(l.t, lo) }; };
  if (man && man.length) return pick(man, t - st + c.in, -1e9);
  if (!s.lyrics || !s.lyrics.length) return null; let sg = null; for (const x of run.segs) if (x.t <= t + 1e-3) sg = x; if (!sg || sg.off == null) return null; return pick(s.lyrics, t + sg.off + (run.nudge || 0), -1e9);
}
function paint() {
  if (cuts.length && !busy) { const [i, st] = cutAt(T), c = cuts[i], S = srcs[c.s], D = total(), p = Math.min(S.n - 1, Math.max(0, Math.floor((T - st + c.in) * FPS))), k = cropOf(S.w, S.h, $('crop').checked); if (S.el.readyState >= 2) draw(T, D, (x, a, b, w, h) => x.drawImage(S.el, ...k, a, b, w, h), S.bars.subarray(p * NB, p * NB + NB), look()); if (document.activeElement !== $('seek') || playing) $('seek').value = T; $('now').textContent = mmss(T) + ' / ' + mmss(D); if (sel === i) strip(); pad?.tick(); }
  else if (!cuts.length && demo) { const b = Float32Array.from({ length: NB }, (_, i) => .25 + .6 * Math.abs(Math.sin(i * 1.7)) * (1 - i / 80)); draw(3.2, 24, (x, a, c, w, h) => x.drawImage(demo, a, c, w, h), b, { runs: PRE.slice(0, 4).map((p, i) => ({ t: i * 6, id: songs.find(s => s.title === p[0])?.id })), date: $('date').value, venue: $('venue').value || '会場名', event: $('event').value || 'イベント名', lyr: $('lyr').checked, mot: $('mot').value, sample: '歌詞はここに出ます' }); }
  if (!busy) pvDraw();
}
/* 再生。カットの終わりで次の動画に移る */
let live = -1, wait = false;
function pause() { playing = only = false; srcs.forEach(s => s.el.pause()); $('play').textContent = '再生'; pvDraw(); }
function go(t, keep) { if (!cuts.length) return; T = Math.max(0, Math.min(total() - .01, t)); const [i, st] = cutAt(T), c = cuts[i], el = srcs[c.s].el; if (!keep) pause(); srcs.forEach(s => { if (s.el !== el) s.el.pause(); }); live = i; el.volume = Math.min(1, srcs[c.s].gain); const at = c.in + T - st; if (Math.abs(el.currentTime - at) > .02) { wait = true; el.onseeked = () => { wait = false; paint(); }; el.currentTime = at; } else { wait = false; paint(); } if (keep) el.play().catch(() => pause()); }
$('play').onclick = () => { if (playing) return pause(); playing = true; $('play').textContent = '止める'; go(T >= total() - .1 ? 0 : T, true); };
$('seek').oninput = e => go(+e.target.value);
/* カット1つだけのプレビュー。pvOn: カットの欄に小さな画面を出しておく  only: いまのカットの終わりで止める */
const pvDraw = () => { const p = $('pv'); if (p) { const x = p.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, p.width, p.height); } const b = $('pvb'); if (b) b.textContent = playing && only ? '止める' : 'このカットを再生'; };
(function loop() { if (playing && cuts[live] && !wait) { const c = cuts[live], st = starts()[live], el = srcs[c.s].el; T = Math.max(st, st + el.currentTime - c.in); if (el.currentTime >= c.out - .012 || el.ended) { if (only) { pause(); T = st + c.out - c.in - .02; } else if (live + 1 < cuts.length) go(st + c.out - c.in + 1e-3, true); else { pause(); T = total() - .02; } } else { const n = cuts[live + 1]; if (n && n.s !== c.s && c.out - el.currentTime < 1.2) { const e2 = srcs[n.s].el; if (Math.abs(e2.currentTime - n.in) > .05 && !e2.seeking) e2.currentTime = n.in; } } paint(); } requestAnimationFrame(loop); })();
const lock = on => { busy = on; for (const i of ['play', 'seek', 'b5', 'f5', 'add', 'addmc', 'again', 'exp', 'auto', 'more', 'addf', 'q', 'fxb', 'fxc']) $(i).disabled = on || !cuts.length; $('undo').disabled = on || !past.length; $('fv').disabled = on; $('fxc').disabled = on || !fx.length; document.querySelectorAll('#fxg button').forEach(b => b.disabled = on || !cuts.length); };
const an = (m, p) => { $('an').hidden = false; $('anm').textContent = m; $('anp').value = p || 0; $('anp').hidden = p == null; };

async function loadSrc(file, prog, old) {
  const bad = m => Error(`「${file.name}」：${m}`), inp = new MB.Input({ source: new MB.BlobSource(file), formats: MB.ALL_FORMATS }); let v, a; try { v = await inp.getPrimaryVideoTrack(); a = await inp.getPrimaryAudioTrack(); } catch { throw bad('動画として読めませんでした'); }
  if (!v) throw bad('映像が入っていません'); if (!await v.canDecode()) throw bad('このパソコンでは開けない形式です。mp4（H.264）で書き出し直すと使えます'); if (a && !await a.canDecode()) a = null;
  const dur = Math.min(await v.computeDuration(), 1800), n = Math.max(1, Math.floor(dur * FPS)), S = { file, name: file.name.replace(/\.[^.]+$/, ''), inp, v, a, dur, n, w: v.displayWidth, h: v.displayHeight, segs: [], man: {}, ly: {}, guess: null, gain: 1, feat: null, bars: new Float32Array(n * NB), loud: new Float32Array(Math.ceil(dur * 10) + 1).fill(-60), on: new Float32Array(Math.ceil(dur * 43) + 2) };
  if (old && old.dur === dur) { for (const k of ['bars', 'loud', 'on', 'feat']) S[k] = old[k]; } else old = null;
  if (a && !old) {
    const rate = a.sampleRate, pcm = new Float32Array(Math.ceil(dur * rate)); for await (const { buffer, timestamp } of guard(new MB.AudioBufferSink(a).buffers(0, dur), 20000, '音の読み込みが止まりました')) { const m = mono(buffer), o = Math.round(timestamp * rate); for (let i = Math.max(0, -o); i < m.length && o + i < pcm.length; i++) pcm[o + i] = m[i]; prog(timestamp / dur * .35); }
    const lo = await resample(pcm, rate, 11025); S.bars = await bars(await resample(pcm, rate, 22050), 22050, n); let pe = 0;
    for (let i = 0; i < S.loud.length; i++) { let e = 0, k = 0; for (let j = Math.floor(i * 1102.5); j < (i + 1) * 1102.5 && j < lo.length; j++, k++) e += lo[j] * lo[j]; S.loud[i] = 10 * Math.log10(e / Math.max(1, k) + 1e-7); }
    for (let i = 0; i < S.on.length; i++) { let e = 0; for (let j = i * 256; j < i * 256 + 256 && j < lo.length; j++) { const d = lo[j] - (lo[j - 1] || 0) * .6; e += d * d; } e = Math.log(e + 1e-4); S.on[i] = Math.max(0, e - pe); pe = e; }
    try { S.feat = await ask({ kind: 'feat', pcm: lo }, null, [lo.buffer]); } catch (e) { S.note = e.message; }
  }
  /* 1秒ごとの小さな画。選ぶときの目印と、真っ暗・大きな手ぶれを避けるために使う */
  S.step = dur > 600 ? 2 : 1; const cnt = Math.max(1, Math.floor(dur / S.step)); S.cols = 40; S.th = document.createElement('canvas'); S.th.width = 96 * Math.min(cnt, 40); S.th.height = 54 * Math.ceil(cnt / 40); const tc = S.th.getContext('2d'), sm = document.createElement('canvas'); sm.width = 16; sm.height = 9; const sc = sm.getContext('2d', { willReadFrequently: true }); S.lum = new Array(cnt).fill(60); S.mot = new Array(cnt).fill(0); let prev = null;
  const c = cropOf(S.w, S.h, false), one = (put, i) => { const x = i % 40 * 96, y = Math.floor(i / 40) * 54; put(tc, x, y); sc.drawImage(S.th, x, y, 96, 54, 0, 0, 16, 9); const d = sc.getImageData(0, 0, 16, 9).data; let l = 0, m = 0; for (let k = 0; k < d.length; k += 4) { const y = (d[k] + d[k + 1] + d[k + 2]) / 3; l += y; if (prev) m += Math.abs(y - (prev[k] + prev[k + 1] + prev[k + 2]) / 3); } S.lum[i] = l / 144; S.mot[i] = m / 144; prev = d; prog(.45 + i / cnt * .35); };
  /* 再生用。画面の外に置き、読み込みの合図が来ない端末では少し流して起こす */
  const el = S.el = document.createElement('video'); el.playsInline = true; el.muted = true; el.preload = 'auto'; el.setAttribute('playsinline', ''); el.className = 'off'; document.body.append(el); S.url = URL.createObjectURL(file);
  await late(new Promise((r, j) => { el.onloadeddata = r; el.onerror = () => j(bad('このブラウザでは再生できない形式です。mp4（H.264）で書き出し直すと使えます')); el.src = S.url; el.load(); setTimeout(() => { if (el.readyState < 2) el.play().then(() => el.pause()).catch(() => {}); }, 1500); }), 25000, bad('動画の読み込みが止まりました。ページを開き直してもう一度お試しください').message); el.onerror = null; el.muted = false;
  if (old) { S.lum = old.lum; S.mot = old.mot; S.slow = old.slow; const b = await createImageBitmap(old.th); tc.drawImage(b, 0, 0); b.close(); } else try { /* 区切りのコマだけを読むので速い */
    const ps = new MB.EncodedPacketSink(v), at = []; for (let k = 0; k < cnt; k++) { const q = await late(ps.getKeyPacket(Math.min(dur - .05, k * S.step + .5)), 15000, 'x'); at.push(q ? Math.max(0, q.timestamp) : 0); } const u = [...new Set(at)]; let k = 0, n = 0;
    for await (const f of guard(new MB.VideoSampleSink(v).samplesAtTimestamps(u), 12000, 'x')) { const t = u[k++]; while (n < cnt && at[n] === t) { if (f) one((x, a, b) => f.draw(x, ...c, a, b, 96, 54), n); n++; } f?.close(); }
  } catch (e) { S.slow = true; prev = null; for (let k = 0; k < cnt; k++) { const t = Math.min(dur - .05, k * S.step + .2); await late(new Promise(r => { el.onseeked = r; el.currentTime = t; }), 12000, bad('映像の読み込みが止まりました').message); one((x, a, b) => x.drawImage(el, ...c, a, b, 96, 54), k); } el.onseeked = null; }
  return S;
}
const recog = (S, p) => { const lib = songs.filter(s => s.feat); return S.feat && lib.length ? ask({ kind: 'match', live: S.feat, songs: lib.map(s => ({ id: s.id, feat: s.feat })) }, p) : Promise.resolve([]); };
const ends = (g, d) => g.map((s, i) => ({ ...s, end: i + 1 < g.length ? g[i + 1].t : d }));
/* 1本のときに手で直した曲の並びを、動画の側へ書き戻す（カットを直し始めても消えないように） */
const bake = () => { if (runs.some(r => r.id || r.nc || r.ttl)) srcs[0].segs = ends(runs.flatMap(r => r.segs.map(s => ({ t: s.t, id: r.id, off: s.off, ...(r.id ? {} : { nc: r.nc, ttl: r.ttl, note: r.note }) }))), srcs[0].dur); };
async function openVideos(files, more = false, back = null) {
  if (busy) return; if (!more && work && files.length) { const F = await alike(files, back || work); if (F) { back ||= work; files = F; } else if (back) back = null; }
  files = files.filter(f => /^video\//.test(f.type) || /\.(mov|mp4|m4v|webm|mkv)$/i.test(f.name)); if (busy || !files.length) return; pause(); $('ver').textContent = ''; $('save').hidden = $('ex').hidden = true;
  more = more && srcs.length > 0; if (more && solo) bake(); if (!more) { srcs.forEach(s => { s.el.pause(); s.el.removeAttribute('src'); s.el.remove(); URL.revokeObjectURL(s.url); }); srcs = []; cuts = []; fx = []; past = []; nud = {}; ttl = {}; T = 0; solo = false; runs = []; } lock(true); const err = [], had = srcs.length;
  if (!back) files.sort((a, b) => a.lastModified - b.lastModified || a.name.localeCompare(b.name, 'ja', { numeric: true }));
  try { for (const [i, f] of files.entries()) { const say = p => an(`${files.length > 1 ? `${i + 1} / ${files.length}本目　` : ''}${f.name} を調べています　${Math.round(p * 100)}%`, (i + p) / files.length); say(0); try { const w = back?.files[i], old = back && await tx('meta', 'readonly', s => s.get('an|' + w.key)).catch(() => null), S = await loadSrc(f, say, old); try { if (w) Object.assign(S, { segs: w.segs, man: w.man, guess: w.guess }); else S.segs = ends(await recog(S, p => say(.8 + p * .2)), S.dur); } catch (e) { S.note = e.message; } if (S.note) err.push(`「${f.name}」：${S.note}。曲名は「セットリスト」で選んでください`); S.ly = lyAll()[fkey(f)] || w && lyAll()[w.key] || {}; srcs.push(S); } catch (e) { document.querySelectorAll('video.off').forEach(v => { if (!srcs.some(s => s.el === v)) v.remove(); }); err.push(e.message.startsWith('「') ? e.message : `「${f.name}」：${e.message || e}`); } } } catch (e) { err.push(String(e.message || e)); }
  const mid = srcs.map(s => { const a = [...s.loud].sort((x, y) => x - y); return a[Math.floor(a.length * .7)]; }), av = mid.reduce((a, b) => a + b, 0) / (mid.length || 1); srcs.forEach((s, i) => { s.gain = Math.max(.5, Math.min(2, Math.pow(10, (av - mid[i]) / 20))); });
  $('fvn').textContent = srcs.length ? `${srcs.length}本の動画を読み込みました` : '動画を選ぶ、またはここに置く'; $('ver').textContent = err.join('　'); $('cutS').hidden = !srcs.length; $('addf').hidden = !srcs.length;
  $('more').textContent = ''; $('more').append(new Option('カットを足す', '')); srcs.forEach((s, i) => $('more').append(new Option(s.name + ' から', i)));
  if (back && srcs.length === back.files.length) { restore(back); lock(false); go(Math.min(back.T || 0, Math.max(0, total() - .02))); an('前回の続きを開きました。', null); if (result) showDone(); keepAn(); return; }
  if (back) { srcs.forEach(s => { s.el.remove(); URL.revokeObjectURL(s.url); }); srcs = []; $('cutS').hidden = $('addf').hidden = $('an').hidden = true; $('fvn').textContent = '動画を選ぶ、またはここに置く'; lock(false); paint(); return; }
  if (srcs.length) { hideWork(); keepAn(); }
  if (more) { let at = T; if (srcs.length === had) $('an').hidden = true; else if (solo && !past.length && !Object.keys(ttl).length && !runs.some(r => r.nc || r.ttl || r.note)) { auto(); at = 0; } else { append(had); at = starts()[sel]; } lock(false); go(at); return; }
  if (srcs.length) { if (srcs.length === 1) { cuts = [{ s: 0, in: 0, out: srcs[0].dur }]; solo = true; sel = 0; sync(); told(); } else if (srcs.length > had) { auto(); } } else $('an').hidden = true;
  lock(false); if (cuts.length) go(0); else paint();
}
function told() { const ok = runs.filter(r => r.id).length, ng = runs.length - ok; an(ok ? `${ok}曲を判別しました。${ng ? `わからない所が${ng}つあります。「セットリスト」で曲を選んでください。` : '違っていたら、下で直せます。'}` : '登録した音源と合う曲が見つかりませんでした。「セットリスト」で曲を選んでください。', null); }

/* ---------- 作業の自動保存 ---------- */
/* カット、曲名、光などを、変わるたびにこのブラウザへ残す。ページが落ちても、同じ動画を開けば続きから始められる。
   work: 前回の作業（まだ再開していないもの）。動画そのものは残さず、Chrome では場所だけを覚える */
let work = null, wasWork = '', saving = false; const hands = new WeakMap();
const pack = () => ({ cuts, solo, sel, fx: fx.map(({ s, q, type }) => ({ s, q, type })), ttl, nud, runs: solo ? runs : null, date: dateSet ? $('date').value : '', files: srcs.map(S => ({ key: fkey(S.file), name: S.file.name, dur: S.dur, segs: S.segs, man: S.man, guess: S.guess })) });
async function keepWork() {
  if (!srcs.length || !cuts.length || saving || work) return; const p = pack(), j = JSON.stringify(p); if (j === wasWork) return; saving = true;
  try { const d = { ...JSON.parse(j), T, len: total(), at: Date.now() }, h = srcs.map(S => hands.get(S.file) || null); try { await tx('meta', 'readwrite', s => s.put({ ...d, hands: h }, 'work')); } catch { await tx('meta', 'readwrite', s => s.put(d, 'work')); } wasWork = j; } catch {} saving = false;
}
/* ブラウザに古い版が残っていたら、新しい版に入れ替える。動画を開いているときは勝手に切り替えず、押してもらう */
async function renew(go) {
  if (!/^http/.test(location.protocol) || busy) return; try {
    const v = (await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json()).version; if (!v || v === VER) return;
    if (!go && (srcs.length || sessionStorage.getItem(GROUP.key + '-renew') === v)) { if (!$('renew')) { const b = document.createElement('button'); b.id = 'renew'; b.textContent = `新しい版（v${v}）に更新する`; b.onclick = () => renew(true); $('gname').append(' ', b); } return; }
    if (srcs.length) await keepWork(); sessionStorage.setItem(GROUP.key + '-renew', v); await Promise.all([location.href.split('#')[0], './', 'app.js?v=' + v, 'design.js', 'flare.js', 'group.js', 'match.js', 'songs.json', 'logo.png', 'demo.jpg'].map(u => fetch(u, { cache: 'reload' }).then(q => q.blob()).catch(() => {}))); location.reload();
  } catch {}
}
setTimeout(() => renew(), 0); document.addEventListener('visibilitychange', () => { if (!document.hidden) renew(); });
setInterval(() => { if (!busy) keepWork(); }, 1200); addEventListener('pagehide', keepWork); document.addEventListener('visibilitychange', () => { if (document.hidden) keepWork(); });
/* 動画を調べた結果。次に開くときに待たなくて済む。いま使っている動画の分だけ残す */
async function keepAn() {
  try { const on = new Set(srcs.map(S => 'an|' + fkey(S.file))), all = await tx('meta', 'readonly', s => s.getAllKeys()) || []; for (const k of all) if (String(k).startsWith('an|') && !on.has(k)) await tx('meta', 'readwrite', s => s.delete(k));
    for (const S of srcs) { const k = 'an|' + fkey(S.file); if (all.includes(k)) continue; const th = await new Promise(r => S.th.toBlob(r, 'image/jpeg', .85)); await tx('meta', 'readwrite', s => s.put({ dur: S.dur, bars: S.bars, loud: S.loud, on: S.on, feat: S.feat, lum: S.lum, mot: S.mot, slow: S.slow, th }, k)); } } catch {}
}
/* 前回と同じ動画かを確かめ、前回の順に並べる。iPhone は選ぶたびに名前や大きさが変わることがあるので、合わなければ長さで見分ける */
async function alike(files, w) {
  files = files.filter(f => /^video\//.test(f.type) || /\.(mov|mp4|m4v|webm|mkv)$/i.test(f.name)); if (files.length !== w.files.length) return null; const left = [...files], out = w.files.map(x => { const i = left.findIndex(f => fkey(f) === x.key); return i < 0 ? null : left.splice(i, 1)[0]; }); if (!left.length) return out;
  const len = await Promise.all(left.map(async f => { try { const p = new MB.Input({ source: new MB.BlobSource(f), formats: MB.ALL_FORMATS }); return Math.min(1800, await (await p.getPrimaryVideoTrack()).computeDuration()); } catch { return -9; } }));
  for (const [k, x] of w.files.entries()) if (!out[k]) { const i = len.findIndex(d => Math.abs(d - x.dur) < .08); if (i < 0) return null; out[k] = left.splice(i, 1)[0]; len.splice(i, 1); } return out;
}
function restore(w) {
  ({ cuts, solo, sel, fx, ttl, nud } = structuredClone({ cuts: w.cuts, solo: w.solo, sel: w.sel, fx: w.fx, ttl: w.ttl, nud: w.nud })); if (w.date) { $('date').value = w.date; dateSet = true; } hideWork(); wasWork = ''; sync(); if (solo && w.runs) { runs = structuredClone(w.runs); list(); cutList(); fxList(); } fonts();
}
let doneInfo = null, outWas = '', fell = false; const FELL = GROUP.key + '-digest-out', shape = () => JSON.stringify([look(), cuts, ttl]);
const showDone = () => { $('ex').hidden = false; $('exp2').value = 1; $('exm').textContent = doneInfo; $('save').hidden = false; };
/* 書き出したあとに直したら、保存できるのは直す前の動画だと知らせる */
setInterval(() => { if (busy || !outWas || $('save').hidden || shape() === outWas) return; outWas = ''; $('exm').textContent = '書き出したあとに変更がありました。反映するには、もう一度「動画を書き出す」を押してください。いま「保存する」を押すと、変更前の動画が保存されます。'; }, 700);
const hideWork = () => { work = null; $('work').hidden = true; };
function showWork() {
  if (!work) return; const d = new Date(work.at); $('workm').textContent = `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} の作業（動画${work.files.length}本、できあがり ${mmss(work.len)}）が残っています。${fell ? '前回は、書き出しの途中でページが閉じたようです。続くときは、画質を「軽め」にしてみてください。' : ''}`; $('workout').hidden = !result; $('work').hidden = false;
}
$('workgo').onclick = async () => {
  if (busy || !work) return; const w = work, ask1 = () => { $('worke').textContent = `前と同じ動画を選んでください：${w.files.map(f => f.name).join('、')}`; pick(false); };
  $('worke').textContent = ''; if (!w.hands?.length || w.hands.some(h => !h)) return ask1();
  try { const F = []; for (const h of w.hands) { if (h.queryPermission && await h.queryPermission({ mode: 'read' }) !== 'granted' && await h.requestPermission({ mode: 'read' }) !== 'granted') throw 0; const f = await h.getFile(); hands.set(f, h); F.push(f); } if (!await alike(F, w)) throw 0; $('worke').textContent = ''; await openVideos(F, false, w); } catch { $('worke').textContent = `動画を開けませんでした。もう一度「動画を選ぶ」から、前と同じ動画を選んでください：${w.files.map(f => f.name).join('、')}`; }
};
$('workout').onclick = () => $('save').onclick();
$('workno').onclick = async () => { hideWork(); result = null; clearOut(); try { await tx('meta', 'readwrite', s => s.delete('work')); } catch {} };
/* 動画を選ぶ。Chrome では場所を覚えられる選び方を使い、使えない所ではふつうの選び方にする */
const canPick = () => { try { return !!window.showOpenFilePicker && self === top; } catch { return false; } };
async function pick(more) {
  if (busy) return; if (!canPick()) return void $(more ? 'fv2' : 'fv').click();
  let H; try { H = await showOpenFilePicker({ multiple: true, types: [{ description: '動画', accept: { 'video/*': ['.mp4', '.mov', '.m4v', '.webm', '.mkv'] } }] }); } catch (e) { if (e.name !== 'AbortError') { plain = true; $(more ? 'fv2' : 'fv').click(); plain = false; } return; }
  const F = []; for (const h of H) { try { const f = await h.getFile(); hands.set(f, h); F.push(f); } catch {} } openVideos(F, more);
}
let plain = false; $('fv').addEventListener('click', e => { if (e.isTrusted && !plain && canPick()) { e.preventDefault(); pick(false); } });

/* ---------- 自動カット ---------- */
const curves = new Map();
/* 曲の中で、何度もくり返される所（サビ）ほど高い値になる曲線。0.5秒きざみ */
function chorus(s) {
  if (curves.has(s.feat)) return curves.get(s.feat); const B = 72, G = 11, n = Math.floor(s.feat.length / B / G), v = []; for (let i = 0; i < n; i++) { const x = new Float32Array(B); for (let k = 0; k < G; k++) for (let b = 0; b < B; b++) x[b] += s.feat[(i * G + k) * B + b]; let e = 0; for (const y of x) e += y * y; e = Math.sqrt(e) + 1e-6; for (let b = 0; b < B; b++) x[b] /= e; v.push(x); }
  const w = 20, best = new Float32Array(n), sec = new Float32Array(n); for (let d = w + 6; d < n - w; d++) { const r = new Float32Array(n - d + 1); for (let i = 0; i + d < n; i++) { let q = 0; for (let b = 0; b < B; b++) q += v[i][b] * v[i + d][b]; r[i + 1] = r[i] + q; } for (let i = 0; i + d + w <= n; i++) { const q = (r[i + w] - r[i]) / w; for (const p of [i, i + d]) if (q > best[p]) { sec[p] = best[p]; best[p] = q; } else if (q > sec[p]) sec[p] = q; } }
  const o = Float32Array.from({ length: n }, (_, i) => .4 * best[i] + .6 * sec[i]), m = Math.max(...o), out = new Float32Array(n); for (let i = 0; i < n; i++) for (let k = 0; k < w && i + k < n; k++) out[i + k] = Math.max(out[i + k], o[i] / (m || 1)); const l = Math.min(...out); for (let i = 0; i < n; i++) out[i] = (out[i] - l) / (1 - l + 1e-6); curves.set(s.feat, out); return out;
}
/* 見どころの点数（0.1秒きざみ）: 音の盛り上がり＋サビ。暗い所と激しい手ぶれは下げる */
function score(S, id, off) {
  const n = S.loud.length, a = new Float32Array(n), cs = new Float64Array(n + 1); for (let i = 0; i < n; i++) cs[i + 1] = cs[i] + S.loud[i]; for (let i = 0; i < n; i++) { const x = Math.max(0, i - 8), y = Math.min(n, i + 9); a[i] = (cs[y] - cs[x]) / (y - x); } const o = [...a].sort((x, y) => x - y), lo = o[Math.floor(n * .1)], hi = o[Math.floor(n * .95)]; const s = id && byId(id), ch = s && s.feat && off != null ? chorus(s) : null, mo = [...S.mot].sort((x, y) => x - y), mh = Math.max(30, mo[Math.floor(mo.length * .95)] || 0);
  for (let i = 0; i < n; i++) { const k = Math.min(S.lum.length - 1, Math.floor(i / 10 / S.step)); a[i] = cl((a[i] - lo) / (hi - lo + 1)); if (ch) a[i] += 1.4 * (ch[Math.max(0, Math.min(ch.length - 1, Math.floor((i / 10 + off) * MR / 11)))] || 0); if (S.lum[k] < 14) a[i] -= 1.5; if (S.mot[k] > mh) a[i] -= .6; } return a;
}
const snap = (S, t, r) => { let b = t, v = -1; for (let i = Math.max(1, Math.floor((t - r) * 43)); i <= (t + r) * 43 && i < S.on.length; i++) { const q = S.on[i] - Math.abs(i / 43.066 - t) * .8; if (q > v) { v = q; b = i / 43.066; } } return Math.max(0, b - .03); };
/* 範囲 a〜b から、長さ L の見どころを点数順に最大 k 個 */
function windows(S, g, L, k = 1) {
  const a = Math.max(g.t, S.dur > 12 ? .5 : 0), b = Math.min(g.end, S.dur - (S.dur > 12 ? .5 : 0)); L = Math.min(L, b - a); if (L <= .5) return []; const sc = score(S, g.id, g.off), cs = new Float64Array(sc.length + 1); for (let i = 0; i < sc.length; i++) cs[i + 1] = cs[i] + sc[i]; const c = []; for (let t = a; t <= b - L + 1e-6; t += .25) { const i = Math.floor(t * 10), j = Math.min(sc.length, Math.floor((t + L) * 10)); c.push([(cs[j] - cs[i]) / Math.max(1, j - i), t]); } c.sort((x, y) => y[0] - x[0]);
  const out = []; for (const [v, t] of c) { if (out.some(o => Math.abs(o.raw - t) < L * .7)) continue; let s = t; const ly = byId(g.id)?.lyrics, ln = g.off != null && ly ? ly.filter(l => l.text).map(l => l.t - g.off - .25).filter(x => Math.abs(x - t) < 1.6 && x >= a).sort((x, y) => Math.abs(x - t) - Math.abs(y - t))[0] : null; s = ln != null ? ln : snap(S, t, .35); let e = snap(S, Math.min(b, s + L), .3); if (e - s < L * .7 || e > b) e = Math.min(b, s + L); out.push({ raw: t, in: Math.max(a, s), out: e, v }); if (out.length >= k) break; } return out;
}
/* from: この番号より後の動画だけ。「別の動画の同じ曲も入れる」のときは、同じ曲でも動画ごとに分ける */
function items(from = 0) {
  const all = $('dup').checked, L = []; srcs.forEach((S, s) => { if (s < from) return; const known = S.segs.filter(g => g.id && g.end - g.t >= 6); if (known.length && !S.guess) known.forEach(g => { const it = L.find(x => x.id === g.id && (!all || x.s === s)); it ? it.c.push([s, g]) : L.push({ id: g.id, s, c: [[s, g]] }); }); else { const k = Math.max(1, Math.round(S.dur / 210)); for (let i = 0; i < k; i++) { const g = { t: S.dur * i / k, end: S.dur * (i + 1) / k, id: S.guess, off: null }, m = S.guess && S.man[S.guess]?.find(q => q.off != null && q.end > g.t && q.t < g.end); if (m) g.off = m.off; const it = S.guess && L.find(x => x.id === S.guess && (!all || x.s === s)); it ? it.c.push([s, g]) : L.push({ id: S.guess, s, c: [[s, g]] }); } } }); return L;
}
/* あとから足した動画（had 番目から）を、いまのカットの後ろに足す。直したカットはそのまま残す */
function append(had) {
  save0(); if (solo) bake(); const n0 = cuts.length, len = solo ? Math.max(5, Math.min(15, +$('len').value / 8)) : Math.max(4, Math.min(20, total() / n0)), add = [];
  items(had).forEach(x => { let b = null; for (const [s, g] of x.c) { const w = windows(srcs[s], g, len)[0]; if (w && (!b || w.v > b.v)) b = { v: w.v, s, in: w.in, out: w.out }; } if (b) add.push({ s: b.s, in: b.in, out: b.out }); });
  srcs.forEach((S, s) => { if (s >= had && !add.some(c => c.s === s)) add.push({ s, in: 0, out: Math.min(S.dur, len) }); });
  solo = false; cuts.push(...add); sel = n0; sync(); an(`追加した動画から${add.length}か所を、最後に足しました（全部で${mmss(total())}）。順番は「カット」の「上へ」「下へ」で変えられます。`, null);
}
function auto() {
  const want = +$('len').value; let L = items(); const max = Math.max(1, Math.floor(want / 5)); let cutN = 0; if (L.length > max) { cutN = L.length - max; const k = L.length; L = L.filter((_, i) => Math.floor(i * max / k) !== Math.floor((i - 1) * max / k) || i === 0).slice(0, max); }
  /* 曲ごとの秒数を配る。短い動画で余った分は、ほかの曲へ回す */
  const cap = L.map(x => Math.max(...x.c.map(([s, g]) => Math.min(g.end, srcs[s].dur) - g.t))), len = L.map(() => 0); let rest = want; for (let r = 0; r < 6 && rest > .2; r++) { const op = L.map((_, i) => i).filter(i => len[i] < cap[i] - .1); if (!op.length) break; const add = rest / op.length; op.forEach(i => { const d = Math.min(add, cap[i] - len[i]); len[i] += d; rest -= d; }); }
  save0(); if (solo) bake(); cuts = L.map((x, i) => { let b = null; for (const [s, g] of x.c) { const w = windows(srcs[s], g, len[i])[0]; if (w) { const v = w.v + Math.min(0, (w.out - w.in - len[i]) / len[i]); if (!b || v > b.v) b = { v, s, in: w.in, out: w.out }; } } return b && { s: b.s, in: b.in, out: b.out }; }).filter(Boolean); solo = false; sel = 0; sync(); told(); $('anm').textContent = `${cuts.length}か所を選んで、${mmss(total())}につなぎました。` + (cutN ? `長さに入りきらない${cutN}か所は外しています。` : '') + $('anm').textContent;
}
/* カット → 曲の並び */
function derive() {
  const st = starts(), out = []; cuts.forEach((c, i) => { const S = srcs[c.s], forced = c.song !== undefined ? c.song : S.guess && !S.segs.some(g => g.id === S.guess) ? S.guess : undefined, src = forced === null ? [] : forced !== undefined ? (S.man[forced] || S.segs.filter(g => g.id === forced)) : S.segs;
    let P = src.map(g => ({ a: Math.max(g.t, c.in), b: Math.min(g.end, c.out), id: g.id, off: g.off, nc: g.nc, ttl: g.ttl, note: g.note })).filter(g => (g.id || g.nc || g.ttl) && g.b - g.a > .05).map(g => ({ nc: g.nc, ttl: g.ttl, note: g.note, t: st[i] + g.a - c.in, id: g.id, off: g.off == null ? null : g.off + c.in - st[i], len: g.b - g.a })); const by = {}; P.forEach(p => by[p.id] = (by[p.id] || 0) + p.len); if (Object.keys(by).length > 1) { const m = Math.max(...Object.values(by)); P = P.filter(p => by[p.id] >= 2.5 || by[p.id] === m); }
    if (!P.length) P = [{ t: st[i], id: forced !== undefined ? forced : null, off: null, nc: c.nc, ttl: c.ttl, note: c.note }]; else if (P[0].t > st[i] + .05) P.unshift({ ...P[0], t: st[i], off: P[0].t - st[i] < 1.5 ? P[0].off : null });
    P.forEach(p => { const l = out[out.length - 1]; if (l && l.id === p.id && (p.id || l.src === c.s && l.ttl === p.ttl && !l.nc === !p.nc && (l.note || '') === (p.note || ''))) l.segs.push({ t: p.t, off: p.off }); else out.push({ t: p.t, id: p.id, ...(p.id ? {} : { ttl: p.ttl, nc: p.nc, note: p.note }), src: c.s, cut: i, segs: [{ t: p.t, off: p.off }], nudge: nud[p.id] || 0 }); }); }); if (out.length) out[0].t = 0; return out;
}
function sync() { runs = solo ? toRuns(srcs[0].segs, srcs[0].dur) : derive(); $('seek').max = Math.max(.1, total()); T = Math.min(T, Math.max(0, total() - .02)); list(); cutList(); fxList(); }
/* 判別結果 → 曲の並び（1本をそのまま使うとき）。短い「該当なし」（煽りや歓声）は前の曲に含める */
function toRuns(seg, dur) {
  const out = []; if (!seg.length) seg = [{ t: 0, end: dur, id: null, off: null }];
  seg.forEach((s, i) => { const L = out[out.length - 1]; if (s.id == null && (s.nc || s.ttl)) { out.push({ t: s.t, id: null, nc: s.nc, ttl: s.ttl, note: s.note, segs: [{ t: s.t, off: null }], nudge: 0 }); return; } if (s.id == null) { const len = s.end - s.t; if (L && (len < 15 || i === seg.length - 1 && len < 30)) { const nx = seg[i + 1], bridge = len < 4 || nx && nx.id === L.id && Math.abs(nx.off - L.segs[L.segs.length - 1].off) < .15; if (!bridge) L.segs.push({ t: s.t, off: null }); return; } if (!L && len < 15 && seg[i + 1]) return; out.push({ t: s.t, id: null, segs: [{ t: s.t, off: null }], nudge: 0 }); return; }
    if (L && L.id === s.id) L.segs.push({ t: s.t, off: s.off }); else out.push({ t: s.t, id: s.id, segs: [{ t: s.t, off: s.off }], nudge: 0 }); });
  if (out.length) out[0].t = 0; out.forEach(r => { if (!r.id) r.ttl ??= cuts[0]?.ttls?.[r.t.toFixed(1)]; }); return out;
}

/* ---------- 手での調整 ---------- */
const save0 = () => { if (cuts.length) past.push(JSON.stringify({ cuts, solo, sel, fx, ttl, runs: solo ? runs : null })); if (past.length > 60) past.shift(); $('undo').disabled = false; };
$('undo').onclick = () => { const p = past.pop(); if (!p) return; const q = JSON.parse(p); ({ cuts, solo, sel, fx, ttl } = q); sync(); if (solo && q.runs) { runs = q.runs; list(); cutList(); fxList(); } lock(false); go(T); };
const change = (fn, at) => { save0(); if (solo) bake(); fn(); solo = false; sync(); lock(false); go(at ?? starts()[sel] ?? 0); };
function thumb(S, t, x, dx, dy, dw, dh) { const k = Math.max(0, Math.min(S.lum.length - 1, Math.floor(t / S.step))); x.drawImage(S.th, k % 40 * 96, Math.floor(k / 40) * 54, 96, 54, dx, dy, dw, dh); }
const btn = (t, fn, o = {}) => { const b = document.createElement('button'); b.textContent = t; b.onclick = e => { e.stopPropagation(); fn(); }; Object.assign(b, o); return b; };
function cutList() {
  const B = $('cuts'); B.textContent = ''; $('tot').textContent = `全部で ${mmss(total())}`; if (sel >= cuts.length) sel = cuts.length - 1; const st = starts();
  cuts.forEach((c, i) => {
    const S = srcs[c.s], d = document.createElement('div'); d.className = 'cut' + (i === sel ? ' on' : ''); const h = document.createElement('div'); h.className = 'ch'; const cv2 = document.createElement('canvas'); cv2.width = 96; cv2.height = 54; thumb(S, (c.in + c.out) / 2, cv2.getContext('2d'), 0, 0, 96, 54);
    const m = document.createElement('div'), b = document.createElement('b'), p = document.createElement('small'), r = [...runs].reverse().find(r => r.t <= st[i] + .05); b.textContent = `${i + 1}. ${titleOf(r) || '曲名なし'}`; p.textContent = `${S.name}　${(c.out - c.in).toFixed(1)}秒`; m.append(b, p);
    const o = document.createElement('div'); o.className = 'ops'; o.append(btn('上へ', () => change(() => { [cuts[i - 1], cuts[i]] = [cuts[i], cuts[i - 1]]; sel = i - 1; }), { disabled: !i }), btn('下へ', () => change(() => { [cuts[i + 1], cuts[i]] = [cuts[i], cuts[i + 1]]; sel = i + 1; }), { disabled: i === cuts.length - 1 }), btn('消す', () => change(() => { cuts.splice(i, 1); sel = Math.max(0, i - 1); }), { disabled: cuts.length < 2 })); h.append(cv2, m, o); h.onclick = () => { sel = i; cutList(); go(starts()[i]); }; d.append(h);
    if (i === sel) {
      const s = document.createElement('canvas'); s.id = 'strip'; s.tabIndex = 0; s.setAttribute('aria-label', '使う範囲。端をドラッグして長さを、中をドラッグして場所を変えられます'); d.append(s); grab(s, i); const w = document.createElement('div'); w.className = 'row tr'; const num = (lb, k) => { const l = document.createElement('label'), n = document.createElement('input'); l.textContent = lb; n.value = mmss(c[k]); n.id = 'c-' + k; n.onchange = () => { const v = parseT(n.value), q = { ...c, [k]: v }; if (isNaN(v) || q.in < 0 || q.out > S.dur + .01 || q.out - q.in < .5) return void (n.value = mmss(c[k])); change(() => { c[k] = v; }, k === 'out' ? starts()[i] + c.out - c.in - 1 : undefined); }; l.append(n); return l; };
      { const pb = btn('このカットを再生', () => { if (playing && only) return pause(); pause(); const on = pvOn; pvOn = true; if (!on) cutList(); only = playing = true; $('play').textContent = '止める'; go(starts()[i], true); $('pv')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, { id: 'pvb', className: 'go' }), ln = document.createElement('div'); ln.className = 'row tr'; ln.append(pb); if (pvOn) ln.append(btn('小さな画面を閉じる', () => { pause(); pvOn = false; cutList(); })); d.append(ln); if (pvOn) { const p = document.createElement('canvas'); p.id = 'pv'; p.width = W / 2; p.height = H / 2; p.setAttribute('aria-label', 'このカットのプレビュー'); d.append(p); } }
      w.append(num('始まり', 'in'), num('終わり', 'out'), btn('ほかの見どころ', () => alt(i)), btn('再生位置で分ける', () => { const q = T - starts()[i] + c.in; if (T < starts()[i] || q - c.in < .5 || c.out - q < .5) return void ($('cm').textContent = '分けたい位置まで動画を進めてから押してください。'); $('cm').textContent = ''; change(() => { cuts.splice(i + 1, 0, { ...c, in: q }); c.out = q; sel = i + 1; }); })); d.append(w);
    } B.append(d);
  }); strip();
}
/* 同じ動画（同じ曲）の中で、次に点数の高い所へ移す */
function alt(i) { const c = cuts[i], S = srcs[c.s], L = c.out - c.in, id = c.song !== undefined ? c.song : runs.find(r => r.cut === i)?.id, g = S.segs.find(g => g.id && g.t < c.out && g.end > c.in) || { t: 0, end: S.dur, id: id || null, off: null }, w = windows(S, g, L, 6); if (w.length < 2) return void ($('cm').textContent = 'この動画には、同じ長さで使えるほかの所がありません。'); $('cm').textContent = ''; const k = w.findIndex(x => Math.abs(x.in - c.in) < L * .5), n = w[(k + 1) % w.length]; change(() => { c.in = n.in; c.out = n.out; }); }
let view = null;
function strip() {
  const s = $('strip'), c = cuts[sel]; if (!s || !c) return; const S = srcs[c.s], W0 = s.clientWidth || 400, H0 = 62, dp = Math.min(2, devicePixelRatio || 1); if (s.width !== Math.round(W0 * dp)) { s.width = Math.round(W0 * dp); s.height = H0 * dp; } if (!view || view.c !== c && !view.hold) { const span = Math.min(S.dur, Math.max(24, (c.out - c.in) * 2)), a = Math.max(0, Math.min(S.dur - span, (c.in + c.out - span) / 2)); view = { c, a, b: a + span }; }
  const x = s.getContext('2d'), X = t => (t - view.a) / (view.b - view.a) * W0; x.setTransform(dp, 0, 0, dp, 0, 0); x.fillStyle = '#0b1430'; x.fillRect(0, 0, W0, H0); const tw = H0 * 16 / 9; for (let q = 0; q < W0; q += tw) thumb(S, view.a + (q + tw / 2) / W0 * (view.b - view.a), x, q, 0, tw, H0); const a = X(c.in), b = X(c.out); x.fillStyle = 'rgba(8,13,34,.72)'; x.fillRect(0, 0, a, H0); x.fillRect(b, 0, W0 - b, H0); x.strokeStyle = Y; x.lineWidth = 3; x.strokeRect(a + 1.5, 1.5, Math.max(3, b - a - 3), H0 - 3); x.fillStyle = Y; x.fillRect(a, 0, 11, H0); x.fillRect(b - 11, 0, 11, H0); x.fillStyle = '#0b1430'; x.fillRect(a + 4.5, 20, 2, 22); x.fillRect(b - 6.5, 20, 2, 22);
  const st = starts()[sel], p = T - st + c.in; if (p >= c.in - .05 && p <= c.out + .05) { x.fillStyle = '#fff'; x.fillRect(X(p) - 1, 0, 2, H0); }
}
function grab(s, i) {
  s.onpointerdown = e => { e.preventDefault(); s.focus(); pause(); const c = cuts[i], S = srcs[c.s], R = s.getBoundingClientRect(), W0 = R.width, k = (view.b - view.a) / W0, x = e.clientX - R.left, a = (c.in - view.a) / k, b = (c.out - view.a) / k, m = Math.abs(x - a) < 20 && Math.abs(x - a) <= Math.abs(x - b) ? 'in' : Math.abs(x - b) < 20 ? 'out' : x > a && x < b ? 'mid' : 'out0', o = { ...c }; let moved = false; view.hold = true; s.setPointerCapture(e.pointerId); const len = o.out - o.in, before = JSON.stringify({ cuts, solo, sel, fx, ttl, runs: solo ? runs : null });
    s.onpointermove = v => { const d = (v.clientX - e.clientX) * k; if (!moved && Math.abs(v.clientX - e.clientX) < 3) return; moved = true; if (solo) bake(); if (m === 'in') c.in = Math.max(0, Math.min(o.out - .5, o.in + d)); else if (m === 'out') c.out = Math.min(S.dur, Math.max(o.in + .5, o.out + d)); else { c.in = Math.max(0, Math.min(S.dur - len, o.in + d)); c.out = c.in + len; } solo = false; const q = m === 'out' ? c.out - .05 : c.in; if (!S.el.seeking) S.el.currentTime = q; T = starts()[i] + (m === 'out' ? c.out - c.in - .05 : 0); S.el.onseeked = paint; strip(); $('tot').textContent = `全部で ${mmss(total())}`; };
    s.onpointerup = s.onpointercancel = v => { s.onpointermove = s.onpointerup = null; if (moved) { past.push(before); view = null; const t = m === 'out' ? starts()[i] + c.out - c.in - .05 : starts()[i]; sync(); lock(false); go(t); } else { view.hold = false; const q = view.a + x * k; if (q >= c.in && q <= c.out) go(starts()[i] + q - c.in); } }; };
  s.onkeydown = e => { const d = { ArrowLeft: -.1, ArrowRight: .1 }[e.key]; if (!d) return; e.preventDefault(); const c = cuts[i], S = srcs[c.s], q = e.shiftKey ? 'out' : 'in', v = c[q] + d; if (v < 0 || v > S.dur || (q === 'in' ? c.out - v : v - c.in) < .5) return; change(() => { c[q] = v; }); $('strip')?.focus(); };
}
$('auto').onclick = () => { pause(); auto(); lock(false); go(0); };
$('more').onchange = e => { const s = e.target.value; e.target.value = ''; if (s === '') return; const S = srcs[+s], w = windows(S, { t: 0, end: S.dur, id: null, off: null }, Math.min(8, S.dur), 8), n = w.find(x => !cuts.some(c => c.s === +s && x.in < c.out && x.out > c.in)) || w[0]; if (n) change(() => { cuts.push({ s: +s, in: n.in, out: n.out }); sel = cuts.length - 1; }); };
addEventListener('resize', () => { view = null; strip(); });

/* ---------- 光の演出 ---------- */
/* fx: 手で入れた光 {s:動画, q:その動画の中の時間, type}。カットを動かしても、同じ場面に付いたままになる。fxs: できあがりの時間に直したもの */
const KIND = FLARES.map(f => f[0]), nameFx = Object.fromEntries(FLARES);
function fxCalc() {
  const st = starts(), out = [], j = $('fxj').value; if (j !== 'none') runs.slice(1).forEach((r, i) => out.push({ t: r.t, type: j === 'auto' ? KIND[[0, 3, 1, 8, 7, 2][i % 6]] : j, join: true, seed: 31 + i * 17 }));
  fx.forEach((e, k) => { e.at = null; cuts.forEach((c, i) => { if (c.s === e.s && e.q >= c.in - .01 && e.q < c.out && e.at == null) { e.at = st[i] + e.q - c.in; out.push({ t: e.at, type: e.type, seed: Math.round(e.q * 100) + KIND.indexOf(e.type) * 53 }); } }); }); fxs = out.sort((a, b) => a.t - b.t);
}
const fxAdd = (t, type) => { const [i, st] = cutAt(t), c = cuts[i]; fx.push({ s: c.s, q: Math.min(c.out - .02, Math.max(c.in, t - st + c.in)), type }); };
function fxList() {
  fxCalc(); const B = $('fxl'); B.textContent = ''; const on = fx.filter(e => e.at != null).sort((a, b) => a.at - b.at); $('fxn').textContent = on.length ? `${on.length}か所に入っています。` : cuts.length ? 'まだ入っていません。下の種類を押すと、いまの再生位置に入ります。' : '動画を選ぶと使えます。';
  on.forEach(e => {
    const d = document.createElement('div'); d.className = 'fxr'; const t = document.createElement('input'); t.value = mmss(e.at); t.setAttribute('aria-label', '光を入れる時間'); t.onchange = () => { const v = parseT(t.value); if (isNaN(v) || v < 0 || v >= total()) return void (t.value = mmss(e.at)); save0(); fx = fx.filter(x => x !== e); fxAdd(v, e.type); fxList(); lock(false); go(v); };
    const s = document.createElement('select'); s.setAttribute('aria-label', '光の種類'); FLARES.forEach(([k, n]) => s.append(new Option(n, k))); s.value = e.type; s.onchange = () => { save0(); e.type = s.value; fxList(); lock(false); fxShow(e.at); };
    d.append(t, s, btn('見る', () => fxShow(e.at)), btn('消す', () => { save0(); fx = fx.filter(x => x !== e); fxList(); lock(false); paint(); })); B.append(d);
  }); $('fxc').disabled = busy || !fx.length; document.querySelectorAll('#fxg button').forEach(b => b.disabled = busy || !cuts.length);
}
/* 入れた光の少し手前から流して見せる */
function fxShow(t) { playing = true; $('play').textContent = '止める'; go(Math.max(0, t - .9), true); }
/* 音の立ち上がりが強い所を、間を空けて選ぶ。曲のつなぎ目のすぐ近くは避ける */
function fxAuto() {
  const gap = +$('fxd').value, D = total(), st = starts(), cand = []; cuts.forEach((c, i) => { const S = srcs[c.s], id = runs.find(r => r.cut === i)?.id, g = S.segs.find(g => g.id && g.t < c.out && g.end > c.in), sc = score(S, g?.id ?? id, g?.off); for (let q = c.in + .4; q < c.out - .5; q += .1) { const k = Math.round(q * 43.066); let o = 0, at = q; for (let j = k - 3; j <= k + 3; j++) if (S.on[j] > o) { o = S.on[j]; at = j / 43.066; } const l = Math.floor(q * 10), rise = ((S.loud[l + 2] ?? 0) + (S.loud[l + 4] ?? 0) - (S.loud[l - 3] ?? 0) - (S.loud[l - 6] ?? 0)) / 2; cand.push({ t: st[i] + at - c.in, v: o + cl(rise / 10) * 2 + (sc[l] || 0) * .8 }); } });
  cand.sort((a, b) => b.v - a.v); const pick = [], far = $('fxj').value === 'none' ? 0 : 1.6; for (const x of cand) { if (pick.length >= Math.max(1, Math.round(D / gap))) break; if (x.t > .3 && x.t < D - .6 && !pick.some(p => Math.abs(p.t - x.t) < gap * .55) && !runs.slice(1).some(r => Math.abs(r.t - x.t) < far)) pick.push(x); }
  save0(); fx = []; const deck = ['anamo', 'dust', 'sun', 'star', 'leak', 'member', 'ring', 'bokeh', 'rush', 'beam']; pick.sort((a, b) => a.t - b.t).forEach((x, i) => fxAdd(x.t, deck[(i + srcs.length * 3) % deck.length])); fxList(); lock(false); paint();
}
FLARES.forEach(([k, n]) => { const b = document.createElement('button'), c = document.createElement('canvas'), s = document.createElement('span'); c.width = 216; c.height = 122; b.dataset.k = k; s.textContent = n; b.append(c, s); b.onclick = () => { const t = T; save0(); fxAdd(t, k); fxList(); lock(false); fxShow(t); }; $('fxg').append(b); $('fxj').append(new Option(n, k)); });
const fxTiles = () => document.querySelectorAll('#fxg canvas').forEach(c => { const x = c.getContext('2d'); x.drawImage(demo, 0, 0, 216, 122); x.fillStyle = 'rgba(8,13,34,.45)'; x.fillRect(0, 0, 216, 122); FL.sample(x, c.parentNode.dataset.k, 216, 122); });
$('fxb').onclick = fxAuto; $('fxc').onclick = () => { save0(); fx = []; fxList(); lock(false); paint(); }; $('fxj').addEventListener('change', () => { fxList(); paint(); if (cuts.length && $('fxj').value !== 'none' && runs[1]) fxShow(runs[1].t); });

/* ---------- セットリスト ---------- */
/* 曲を選んだら、その曲の音源と動画を照らし合わせて、歌詞の位置まで合わせる */
async function choose(r, id) {
  const mc = id === '#mc'; if (mc) id = null; save0();
  const [ci] = cutAt(r.t + .01), S = srcs[cuts[ci].s], s = byId(id); if (s && s.feat && S.feat && !S.man[id] && !S.segs.some(g => g.id === id)) { $('rn').hidden = false; $('rn').textContent = `「${s.title}」の歌詞の位置を探しています`; try { S.man[id] = ends(await ask({ kind: 'match', live: S.feat, songs: [{ id, feat: s.feat }] }), S.dur).filter(g => g.id); } catch {} if (!S.man[id]?.length) delete S.man[id]; }
  if (solo) { const nx = runs[runs.indexOf(r) + 1]?.t ?? srcs[0].dur, g = (S.man[id] || S.segs.filter(g => g.id === id)).filter(g => g.end > r.t && g.t < nx); r.id = id; r.segs = g.length ? g.map(g => ({ t: Math.max(r.t, g.t), off: g.off })) : [{ t: r.t, off: null }]; if (r.segs[0].t > r.t) r.segs.unshift({ t: r.t, off: r.segs[0].t - r.t < 1.5 ? r.segs[0].off : null }); r.nc = mc; list(); cutList(); fxList(); }
  else { own(r).forEach(c => { c.song = id; c.nc = mc; if (id) delete c.ttl, delete c.note; }); if (!S.segs.some(g => g.id)) S.guess = id; sync(); lock(false); } paint(); fonts();
}
function rename(r, v) {
  const o = byId(r.id); v = v.trim(); save0(); if (o) { if (!v || v === o.title) delete ttl[o.id]; else ttl[o.id] = v; } else put0(r, { ttl: v || undefined });
  after();
}
function setNote(r, v) { v = v.trim(); save0(); if (r.id) { if (v) ttl['#note:' + r.id] = v; else delete ttl['#note:' + r.id]; } else put0(r, { note: v || undefined }); after(); }
function setNc(r, on) { save0(); if (r.id) { if (on) ttl['#nc:' + r.id] = 1; else delete ttl['#nc:' + r.id]; } else put0(r, { nc: on }); after(); }
/* 曲が決まっていない所に、曲名・備考・数えない印を付ける */
function put0(r, p) { if (solo) { Object.assign(r, p); if ('ttl' in p) (cuts[0].ttls ??= {})[r.t.toFixed(1)] = r.ttl; } else own(r).forEach(c => Object.assign(c, { song: null, nc: r.nc, ttl: r.ttl, note: r.note }, p)); }
/* その曲の所だけを受け持つカットを返す。カットの途中で曲が変わるときは、そこで分ける */
function own(r) {
  const e = runs[runs.indexOf(r) + 1]?.t ?? 1e9; for (const at of [r.t, e]) { const st = starts(), i = cuts.findIndex((c, k) => at > st[k] + .3 && at < st[k] + c.out - c.in - .3); if (i < 0) continue; const c = cuts[i], q = c.in + at - st[i]; cuts.splice(i + 1, 0, { ...c, in: q }); c.out = q; if (sel > i) sel++; }
  const st = starts(); return cuts.filter((c, i) => st[i] >= r.t - .31 && st[i] < e - .31);
}
function after() {
  if (solo) { list(); cutList(); } else sync(); lock(false); paint(); fonts();
}
function list() {
  const B = $('runs'); B.textContent = ''; pad = null; document.body.classList.remove('lyon'); $('rn').hidden = runs.length > 0; if (!runs.length) $('rn').textContent = '動画を選ぶと、ここに曲が並びます。';
  runs.forEach((r, i) => {
    const d = document.createElement('div'); d.className = 'run'; const t = document.createElement('input'); t.value = mmss(r.t); t.disabled = !i || !solo; t.setAttribute('aria-label', `${i + 1}曲目の始まり`); t.onchange = () => { const v = parseT(t.value); if (isNaN(v) || v <= runs[i - 1].t || runs[i + 1] && v >= runs[i + 1].t || v >= total()) return void (t.value = mmss(r.t)); r.t = v; r.segs = r.segs.filter((s, k) => k === r.segs.length - 1 || r.segs[k + 1].t > v); if (r.segs[0].t > v || r.segs.length === 1) r.segs[0].t = v; list(); go(v); };
    const s = document.createElement('select'); s.setAttribute('aria-label', `${i + 1}曲目`); s.append(new Option('曲名を選んでください', ''), new Option('MC・曲以外（曲数に数えない）', '#mc')); let gp = null; songs.forEach(o => { if (!gp || gp.label !== albumOf(o)) { gp = document.createElement('optgroup'); gp.label = albumOf(o); s.append(gp); } gp.append(new Option(o.title, o.id)); }); s.value = r.id || (r.nc ? '#mc' : ''); s.onchange = () => choose(r, s.value || null);
    const x = document.createElement('button'); x.textContent = '消す'; x.disabled = runs.length < 2; x.hidden = !solo; x.onclick = () => { save0(); runs.splice(i, 1); runs[0].t = 0; list(); cutList(); fxList(); lock(false); paint(); }; d.append(t, s, x);
    const tl = document.createElement('label'), ti = document.createElement('input'); tl.className = 'ttl'; tl.textContent = '動画に出す曲名'; ti.value = titleOf(r) || ''; ti.placeholder = '自由に入力できます'; ti.maxLength = 60; ti.onchange = () => rename(r, ti.value); tl.append(ti); if (r.id && ttl[r.id]) tl.append(btn('元の曲名に戻す', () => rename(r, ''))); d.append(tl);
    const nl = document.createElement('div'), la = document.createElement('label'), ni = document.createElement('input'), ck = document.createElement('label'), cb = document.createElement('input'), tk = noteOf(r).split('・').filter(Boolean); nl.className = 'ttl memo'; la.textContent = '備考'; ni.value = noteOf(r); ni.maxLength = 20; ni.placeholder = '例：新曲、カバー'; ni.onchange = () => setNote(r, ni.value); la.append(ni); nl.append(la);
    for (const w of ['新曲', 'カバー']) { const on = tk.includes(w), b = btn(w, () => setNote(r, (on ? tk.filter(x => x !== w) : [...tk, w]).join('・'))); b.setAttribute('aria-pressed', on); nl.append(b); }
    cb.type = 'checkbox'; cb.checked = ncOf(r); cb.onchange = () => setNc(r, cb.checked); ck.className = 'ck0'; ck.append(cb, '曲数に数えない'); nl.append(ck); d.append(nl);
    const o = byId(r.id), a = document.createElement('div'); a.className = 'adj'; const S = cuts.length ? srcs[cuts[cutAt(r.t + .01)[0]].s] : null, man = o && S?.ly[o.id]?.length;
    if (!o && r.nc) a.textContent = 'MCなど、曲ではない所です。番号は付きません'; else if (!o) a.textContent = '曲を選ぶと、歌詞も入ります。一覧にない曲は、曲名だけ入力しても書き出せます'; else if (man) a.textContent = '歌詞は手で付けたものを使っています'; else if (o.lyrics?.some(l => l.text) && r.segs.some(q => q.off != null)) { const m = document.createElement('span'), upd = () => m.textContent = r.nudge ? `歌詞を${Math.abs(r.nudge).toFixed(1)}秒${r.nudge > 0 ? '早く' : '遅く'}` : '歌詞は自動で合わせています', mv = k => () => { r.nudge = nud[r.id] = Math.round((r.nudge + k) * 10) / 10; upd(); paint(); }; upd(); a.append(m, btn('早く', mv(.1)), btn('遅く', mv(-.1))); }
    else a.textContent = o.text ? o.lyrics?.some(l => l.text) ? '歌っている位置が見つからないので、手で付けます' : '歌詞の時間がまだないので、手で付けます' : '歌詞は未登録です'; d.append(a);
    if (o && o.text && S) d.append(lyPanel(o, r, a));
    B.append(d);
  });
}
let opened = null, pad = null;
/* 手で付けた歌詞は、動画のファイルごとにこのブラウザへ残す */
const LK = GROUP.key + '-digest-ly', fkey = f => `${f.name}|${f.size}`, lyAll = () => { try { return JSON.parse(localStorage.getItem(LK)) || {}; } catch { return {}; } };
const keepLy = S => { try { const a = lyAll(), k = fkey(S.file); delete a[k]; if (Object.values(S.ly).some(l => l.length)) a[k] = S.ly; const ks = Object.keys(a); ks.slice(0, Math.max(0, ks.length - 60)).forEach(x => delete a[x]); localStorage.setItem(LK, JSON.stringify(a)); } catch {} };
function lyPanel(o, r, note) {
  const mk = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; }, q = mk('details', 'lp'), u = mk('summary'), box = mk('div', 'lpb'), p = mk('p', 'sub'), L = o.text.split('\n').map(l => l.trim()).filter(Boolean), v = mk('div', 'lns'), undo = [];
  const at = () => { const [ci, st] = cutAt(T), c = cuts[ci], Z = srcs[c.s]; const z = Math.max(0, T - st + c.in); return { Z, z, A: Z.ly[o.id] || auto0(Z, z, c.in - st) }; };
  const auto0 = (Z, z, d) => { let sg = null; for (const x of r.segs) if (x.t <= T + 1e-3) sg = x; if (!o.lyrics?.length || sg?.off == null) return []; const off = sg.off + (r.nudge || 0) - d; let k = 0; return o.lyrics.map(l => { let i = -1; if (l.text) { const q = L.indexOf(l.text.trim(), k); if (q >= 0) { i = q; k = q + 1; } } return { t: l.t - off, text: l.text, i }; }).filter(l => l.t > -8 && l.t < Z.dur).map(l => ({ ...l, t: Math.max(0, l.t) })); };
  /* 次に歌う行: いまの位置より前で、最後に付けた行の次 */
  const next = () => { const { z, A } = at(); let k = -1; for (const l of A) if (l.t <= z + .01 && l.i >= 0) k = l.i; return Math.min(L.length, k + 1); };
  const put = i => { const { Z, z, A } = at(), t = Math.max(0, z - (playing ? .12 : 0)); undo.push([Z, A, T]); Z.ly[o.id] = [...A.filter(l => Math.abs(l.t - t) > .15 && (i < 0 || l.i < 0 || (l.i !== i && !(l.t > t && l.i < i) && !(l.t < t && l.i > i)))), { t, text: i < 0 ? '' : L[i], i }].sort((m, n) => m.t - n.t); done(Z); };
  const done = Z => { keepLy(Z); note.textContent = Z.ly[o.id]?.length ? '歌詞は手で付けたものを使っています' : '付けた歌詞はありません'; draw2(true); paint(); };
  const big = btn('', () => put(next())), tr = mk('div', 'row'), pl = btn('再生', () => $('play').click()), gap = btn('歌詞を消す（間奏）', () => put(-1)), back = btn('1つ取り消す', () => { const x = undo.pop(); if (!x) return; x[0].ly[o.id] = x[1]; done(x[0]); go(x[2] - 2, playing); });
  const fix = mk('div', 'row fx'), ft2 = mk('span', 'sub'), cur = () => { const { A, z } = at(); let k = -1; A.forEach((l, i) => { if (l.t <= z + .01) k = i; }); return k; }, mv = d => () => { const { Z, A } = at(), k = cur(); if (k < 0) return; const t = Math.max(0, A[k].t + d); if (A[k - 1] && t <= A[k - 1].t || A[k + 1] && t >= A[k + 1].t) return; Z.ly[o.id] = A.map((l, i) => i === k ? { ...l, t } : l); done(Z); if (!playing && d > 0) go(T + d); };
  big.className = 'go big'; tr.append(btn('5秒戻す', () => skip(-5)), pl, btn('5秒送る', () => skip(5)), btn('曲の頭から', () => { playing = true; $('play').textContent = '止める'; go(r.t, true); })); const tr2 = mk('div', 'row'); tr2.append(gap, back); fix.append(ft2, btn('0.1秒早く', mv(-.1)), btn('0.1秒遅く', mv(.1)));
  p.textContent = o.lyrics?.some(l => l.text) && r.segs.some(q => q.off != null) ? '自動で付いた歌詞を直せます。ずれた行は、歌い始めに合わせて一覧のその行を押すか、0.1秒ずつ動かします。' : '歌い始めに合わせて、黄色いボタンかスペースキーを押すと、次の行に進みます。途中から始まるときは、一覧で最初に歌う行を押します。'; L.forEach((l, i) => { const e = btn('', () => put(i)), s = mk('span'), m = mk('small'); s.textContent = l; e.append(s, m); v.append(e); });
  const all = btn('手で付けた分を消す', () => { srcs.forEach(z => { if (z.ly[o.id]) { delete z.ly[o.id]; keepLy(z); } }); list(); paint(); });
  let was = ''; const draw2 = f => { const n = next(), k = cur(), { A } = at(), h = [n, k, playing, A.length].join(); if (!f && h === was) return; was = h; big.textContent = n < L.length ? L[n] : '最後の行まで付けました'; big.disabled = n >= L.length; pl.textContent = playing ? '止める' : '再生'; back.disabled = !undo.length; fix.style.visibility = k < 0 || !A[k].text ? 'hidden' : ''; ft2.textContent = k >= 0 ? `いまの行「${A[k].text.length > 14 ? A[k].text.slice(0, 14) + '…' : A[k].text}」を` : ''; [...v.children].forEach((e, i) => { const l = A.find(x => x.i === i); e.className = (k >= 0 && A[k].i === i ? 'on' : '') + (i === n ? ' nx' : ''); e.lastChild.textContent = l ? mmss(l.t) : ''; }); const e = v.children[Math.min(n, L.length - 1)]; if (e) v.scrollTop = e.offsetTop - v.offsetTop - 90; };
  const on = () => { opened = o.id; pad = { tap: () => { if (!big.disabled) put(next()); }, tick: draw2, el: q }; document.body.classList.add('lyon'); draw2(true); };
  u.textContent = o.lyrics?.some(l => l.text) && r.segs.some(q => q.off != null) ? '歌詞を手で直す' : '歌詞を手で付ける'; q.ontoggle = () => { if (q.open) { document.querySelectorAll('.lp[open]').forEach(x => { if (x !== q) x.open = false; }); on(); } else if (pad?.el === q) { opened = null; pad = null; document.body.classList.remove('lyon'); } }; if (opened === o.id) q.open = true;
  box.append(p, tr, big, tr2, fix, v, all); q.append(u, box); return q;
}
const skip = d => { if (cuts.length && !busy) go(T + d, playing); };
$('b5').onclick = () => skip(-5); $('f5').onclick = () => skip(5);
/* スペース=次の行（歌詞の欄を開いているとき）または再生、左右キー=5秒 */
addEventListener('keydown', e => { if ($('make').hidden || $('dl').open || !cuts.length || busy || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.id === 'strip') return; if (e.code === 'Space') { if (!pad && e.target.tagName !== 'BODY') return; e.preventDefault(); if (e.repeat) return; if (e.target.tagName !== 'BODY') e.target.blur(); if (pad && playing) pad.tap(); else $('play').click(); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); skip(e.key === 'ArrowLeft' ? -5 : 5); } });
const addAt = nc => { const t = T; if (!solo) { const [i, st] = cutAt(t), c = cuts[i], q = t - st + c.in; if (q - c.in < .5 || c.out - q < .5) return void ($('rn').hidden = false, $('rn').textContent = '曲の境目にしたい位置まで動画を進めてから押してください。'); change(() => { cuts.splice(i + 1, 0, { ...c, in: q, song: null, ttl: undefined, note: undefined, nc }); c.out = q; sel = i + 1; }); return; } if (t < .5 || runs.some(r => Math.abs(r.t - t) < .5)) return void ($('rn').hidden = false, $('rn').textContent = '曲の境目にしたい位置まで動画を進めてから押してください。'); const i = runs.filter(r => r.t < t).length; save0(); runs.splice(i, 0, { t, id: null, nc, segs: [{ t, off: null }], nudge: 0 }); list(); cutList(); fxList(); lock(false); paint(); };
$('add').onclick = () => addAt(false); $('addmc').onclick = () => addAt(true);
$('again').onclick = async () => { pause(); lock(true); try { for (const [i, S] of srcs.entries()) { S.segs = ends(await recog(S, p => an('曲を判別しています', (i + p) / srcs.length)), S.dur); S.man = {}; S.guess = null; } cuts.forEach(c => { if (!c.nc) delete c.song; }); sync(); told(); } catch (e) { $('ver').textContent = e.message; } lock(false); paint(); };
$('fv').onchange = e => { const f = [...e.target.files]; e.target.value = ''; openVideos(f); }; $('addf').onclick = () => pick(true); $('fv2').onchange = e => { const f = [...e.target.files]; e.target.value = ''; openVideos(f, true); };
const drop = (el, fn) => { el.ondragover = e => { e.preventDefault(); el.classList.add('on'); }; el.ondragleave = () => el.classList.remove('on'); el.ondrop = e => { e.preventDefault(); el.classList.remove('on'); fn([...e.dataTransfer.files]); }; };
drop($('dv'), f => openVideos(f)); { const el = $('dv'); el.ondrop = async e => { e.preventDefault(); el.classList.remove('on'); const F = [...e.dataTransfer.files], H = [...e.dataTransfer.items].filter(i => i.kind === 'file').map(i => i.getAsFileSystemHandle?.()); try { for (const h of await Promise.all(H)) if (h?.kind === 'file') { const g = await h.getFile(), f = F.find(x => fkey(x) === fkey(g)); if (f) hands.set(f, h); } } catch {} openVideos(F); }; }

/* ---------- 書き出し ---------- */
let stop = false, result = null;
$('stop').onclick = () => stop = true;
/* つないだ音。境目は0.04秒重ねてなめらかにし、動画ごとの音量差もそろえる */
async function mix(D) {
  const R = 48000, X = .02, c = new OfflineAudioContext(2, Math.ceil(D * R), R), st = starts();
  for (const [i, k] of cuts.entries()) { const S = srcs[k.s]; if (!S.a) continue; const a = Math.max(0, k.in - X), b = Math.min(S.dur, k.out + X), r = S.a.sampleRate, n = Math.ceil((b - a) * r), buf = c.createBuffer(2, n, r), ch = [buf.getChannelData(0), buf.getChannelData(1)]; for await (const { buffer, timestamp } of new MB.AudioBufferSink(S.a).buffers(a, b)) { const o = Math.round((timestamp - a) * r); for (let q = 0; q < 2; q++) { const d = buffer.getChannelData(Math.min(q, buffer.numberOfChannels - 1)); for (let j = Math.max(0, -o); j < d.length && o + j < n; j++) ch[q][o + j] = d[j]; } }
    const s = c.createBufferSource(), g = c.createGain(), t = st[i] - (k.in - a), e = st[i] + k.out - k.in, G = srcs.length > 1 ? S.gain : 1; s.buffer = buf; s.connect(g); g.connect(c.destination); const f = i ? st[i] - X : 0; g.gain.setValueAtTime(0, 0); g.gain.setValueAtTime(0, Math.max(0, f)); g.gain.linearRampToValueAtTime(G, f + 2 * X); const last = i === cuts.length - 1, w = last ? .5 : 2 * X, z = last ? e : e + X; g.gain.setValueAtTime(G, Math.max(f + 2 * X, z - w)); g.gain.linearRampToValueAtTime(0, z); s.start(Math.max(0, t), Math.max(0, -t)); if (stop) throw Error('stop'); }
  const o = await c.startRendering(); let p = 0; for (let q = 0; q < 2; q++) for (const v of o.getChannelData(q)) p = Math.max(p, Math.abs(v)); if (p > .97) for (let q = 0; q < 2; q++) { const d = o.getChannelData(q); for (let i = 0; i < d.length; i++) d[i] *= .97 / p; } return o;
}
/* スマホは使えるメモリが少ない。書き出しのあいだは、再生用に開いている動画を閉じておく */
const phone = /iPhone|iPad|Android/.test(navigator.userAgent) || /Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1; let dozing = false;
const doze = () => { if (!phone) return; dozing = true; srcs.forEach(({ el }) => { el.pause(); el.onseeked = null; el.removeAttribute('src'); el.load(); }); };
const rouse = async () => { if (!dozing) return; dozing = false; await Promise.all(srcs.map(({ el, url }) => late(new Promise(r => { el.onloadeddata = r; el.src = url; el.load(); setTimeout(() => { if (el.readyState < 2) { el.muted = true; el.play().then(() => el.pause()).catch(() => {}).finally(() => { el.muted = false; }); } }, 1200); }), 12000, 'x').catch(() => {}))); };
/* 書き出し先。できた分から順にパソコンの一時置き場へ書き、メモリにためない（長い動画や4Kで、タブごと落ちるのを防ぐ）。使えない所ではメモリに置く */
const OUT = GROUP.key + '-digest-out-'; let outNow = null;
async function clearOut(keepName) { try { const d = await navigator.storage.getDirectory(), old = []; for await (const n of d.keys()) if (n.startsWith(OUT) && n !== keepName) old.push(n); for (const n of old) await d.removeEntry(n).catch(() => {}); } catch {} }
async function target(need) {
/* 一時置き場が使えないとき: 小さなかたまり（Blob）に分けて持つ。大きくなると Chrome が自動でディスクへ逃がす */
  const mem = () => { let P = []; const w = new WritableStream({ write({ data, position: a }) { const e = a + data.byteLength, b = new Blob([data]), N = []; for (const p of P) { const pe = p.a + p.b.size; if (pe <= a || p.a >= e) { N.push(p); continue; } if (p.a < a) N.push({ a: p.a, b: p.b.slice(0, a - p.a) }); if (pe > e) N.push({ a: e, b: p.b.slice(e - p.a) }); } N.push({ a, b }); P = N; } }); return { t: new MB.StreamTarget(w, { chunked: true, chunkSize: 4 * 2 ** 20 }), done: () => { P.sort((x, y) => x.a - y.a); const o = []; let at = 0; for (const p of P) { if (p.a > at) o.push(new Uint8Array(p.a - at)); o.push(p.b); at = p.a + p.b.size; } return new Blob(o, { type: 'video/mp4' }); } }; };
  try { result = null; await clearOut(); const e = await navigator.storage.estimate(); if (e.quota - e.usage < need * 1.15) throw Error('quota'); const d = await navigator.storage.getDirectory(), n = OUT + Date.now() + '.mp4', h = await d.getFileHandle(n, { create: true }), w = await h.createWritable(); outNow = n;
    return { t: new MB.StreamTarget(w, { chunked: true, chunkSize: 4 * 2 ** 20 }), done: async () => { const f = await h.getFile(); return new File([f], n, { type: 'video/mp4' }); } }; }
  catch (e) { if (e.message === 'quota') throw Error(`保存に使う場所の空きが足りません（約${(need / 1e9).toFixed(1)}GB必要です）。パソコンの空きを増やすか、画質を下げてください`); return mem(); }
}
/* 映像を先頭から順に読む。seek のときは、再生用の画面を1コマずつ送って読む（遅いが、読めない動画に強い） */
async function* frames(S, times, seek) {
  if (!seek) { try { yield* guard(new MB.VideoSampleSink(S.v).samplesAtTimestamps(times), 30000, 'x'); } catch (e) { throw Object.assign(Error(`「${S.name}」の映像を途中で読めなくなりました`), { read: true, by: e }); } return; }
  await rouse(); const el = S.el, f = { draw: (x, ...k) => x.drawImage(el, ...k), close() {} }; el.pause(); for (const t of times) { if (Math.abs(el.currentTime - t) > .004) await late(new Promise((r, j) => { el.onseeked = r; el.onerror = () => j(Error(`「${S.name}」の映像を読めませんでした`)); el.currentTime = t; }), 20000, `「${S.name}」の映像を読めませんでした。mp4（H.264）で書き出し直すと使えます`); yield f; } el.onseeked = el.onerror = null;
}
async function render({ k, rate, hw, seek }, st, note) {
  const t0 = performance.now(); let out; const say = m => { $('exm').textContent = note + m; };
  try {
    await scale(k); say('音をつないでいます'); const enc = hw ? { hardwareAcceleration: hw } : {};
    const D = total(), N = Math.floor(D * FPS + 1e-6), crop = $('crop').checked, S0 = srcs[cuts[0].s], whole = cuts.length === 1 && cuts[0].in === 0 && cuts[0].out >= S0.dur - .001, tg = await target((rate + 256e3) / 8 * D); out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'reserve' }), target: tg.t });
    const vs = new MB.CanvasSource(cv, { codec: 'avc', bitrate: rate, keyFrameInterval: 2, latencyMode: 'quality', ...enc }), am = { maximumPacketCount: Math.ceil(D * 420) + 400 }; out.addVideoTrack(vs, { frameRate: FPS, maximumPacketCount: N + 60 }); let sound = async () => {};
    if (whole && S0.a?.codec === 'aac') { /* 1本をそのまま使うときは、音も元のまま写す */ const as = new MB.EncodedAudioPacketSource('aac'); out.addAudioTrack(as, am); const cfg = await S0.a.getDecoderConfig(), it = new MB.EncodedPacketSink(S0.a).packets(); let pk = await it.next(), first = true; sound = async u => { while (!pk.done) { const x = pk.value; if (x.timestamp > u) return; if (x.timestamp >= 0 && x.timestamp < D) { await as.add(x, first ? { decoderConfig: cfg } : undefined); first = false; } pk = await it.next(); } }; }
    else if (cuts.some(c => srcs[c.s].a)) { const m = await mix(D), codec = await MB.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 256000 }) ? 'aac' : 'opus', as = new MB.AudioBufferSource({ codec, bitrate: 256000 }); out.addAudioTrack(as, am); let p = 0; sound = async u => { while (p < m.length && p / 48000 <= u) { const n = Math.min(24000, m.length - p), b = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: 48000 }); for (let q = 0; q < 2; q++) b.copyToChannel(m.getChannelData(q).subarray(p, p + n), q); await as.add(b); p += n; } }; }
    await out.start(); let i = 0; const ss = starts();
    for (const [ci, c] of cuts.entries()) {
      const S = srcs[c.s], e = ci === cuts.length - 1 ? N : Math.min(N, Math.ceil((ss[ci] + c.out - c.in) * FPS - 1e-6)), times = []; for (let k = i; k < e; k++) times.push(Math.min(S.dur - .001, Math.max(0, c.in + k / FPS - ss[ci]))); const K = cropOf(S.w, S.h, crop); let last = null, j = 0;
      try { for await (const f of frames(S, times, seek)) {
        if (stop) throw Error('stop'); if (f && f !== last) { last?.close(); last = f; } const t = i / FPS, p = Math.min(S.n - 1, Math.floor(times[j++] * FPS)); T = t; draw(t, D, (x, a, b, w, h) => { if (last) last.draw(x, ...K, a, b, w, h); }, S.bars.subarray(p * NB, p * NB + NB), st); await late(vs.add(t, 1 / FPS), 60000, '動画への変換が止まりました'); await sound(t + .5);
        if (++i % 15 === 0) { const p = i / N, left = (performance.now() - t0) / p * (1 - p) / 1000; $('exp2').value = p; say(`書き出し中 ${Math.round(p * 100)}%（残り およそ${left > 90 ? Math.round(left / 60) + '分' : Math.max(1, Math.round(left)) + '秒'}）`); await new Promise(r => setTimeout(r)); }
      } } finally { last?.close(); }
    }
    await sound(1e9); say('仕上げています'); await out.finalize(); result = await tg.done(); return D;
  } catch (e) { try { await late(out?.cancel() ?? Promise.resolve(), 5000, 'x'); } catch {} await clearOut(); throw e; }
}
addEventListener('beforeunload', e => { if (outing) e.preventDefault(); }); let outing = false;
$('exp').onclick = async () => {
  if (runs.some(r => !titleOf(r))) return void ($('eer').textContent = '曲名が決まっていない所があります。「セットリスト」で曲を選ぶか、曲名を入力してください。');
  pause(); await keepWork(); lock(true); stop = false; result = null; outing = true; try { localStorage.setItem(FELL, '1'); } catch {} doneInfo = null; outWas = ''; $('eer').textContent = ''; $('save').hidden = true; $('exp').hidden = true; $('stop').hidden = false; $('ex').hidden = false; $('exp2').value = 0; $('exm').textContent = '準備しています'; const st = look(), at0 = T; let wake = null; try { wake = await navigator.wakeLock.request('screen'); } catch {}
  doze(); const why = []; try {
    let [k, rate] = { max: [2, 45e6], high: [1, 20e6], std: [1, 8e6] }[$('q').value] || [1, 20e6], msg = ''; const ok = o => MB.canEncodeVideo('avc', { width: W * o.k, height: H * o.k, bitrate: o.rate, ...(o.hw ? { hardwareAcceleration: o.hw } : {}) }).catch(() => false);
    /* 失敗したら、変換のしかたと画質を変えて試し直す */
    const plan = [{ k, rate }, { k: 1, rate: Math.min(rate, 20e6), hw: 'prefer-software' }, { k: 1, rate: 8e6 }], can = []; for (const o of plan) can.push(await ok(o)); let seek = false, done = false;
    for (const [i, o] of plan.entries()) { if (!can[i] && !(i === 2 && !why.length)) continue; if (k > o.k) msg = 'このパソコンでは4Kで書き出せなかったため、高画質（1080×1350）にしました。'; if (o.rate < Math.min(rate, 20e6)) msg = '元の画質では書き出せなかったため、軽めの画質にしました。';
      try { $('exp2').value = 0; const D = await render({ ...o, seek }, st, why.length ? `設定を変えて、もう一度試しています（${why.length + 1}回目）　` : ''); doneInfo = `できました（${W * o.k}×${H * o.k}、${mmss(D)}、${Math.round(result.size / 1e6)}MB）。「保存する」を押してください。このあとも編集を続けて、何度でも書き出し直せます。`; $('eer').textContent = msg; done = true; showDone(); try { await tx('meta', 'readwrite', s => s.put({ name: result.name, size: result.size, info: doneInfo }, 'done')); } catch {} break; }
      catch (e) { if (stop || e.message === 'stop') throw Error('stop'); why.push(e.message || String(e)); if (e.read) seek = true; if (/空きが足りません/.test(e.message)) break; } }
    if (!done) throw Error([...new Set(why)].join(' / ') || 'このブラウザでは動画に変換できません');
  } catch (e) { $('ex').hidden = true; $('eer').textContent = e.message === 'stop' ? '書き出しを中止しました。' : `書き出せませんでした。編集した内容はそのまま残っています。画質を「軽め」にするか、ページを開き直して「続きから再開する」を押してください。（理由：${e.message}）`; }
  try { await wake?.release(); } catch {} outing = false; try { localStorage.removeItem(FELL); } catch {} await scale(1); await rouse(); $('stop').hidden = true; $('exp').hidden = false; lock(false); go(at0); if (!$('save').hidden) outWas = shape();
};
const saver = window.claude?.use ? window.claude.use('downloads') : Promise.resolve(null);
async function save(filename, data) { const d = await saver; if (d) return d.save({ filename, data }); if (window.claude) throw Error('この画面では保存できません。ブラウザで開き直してください');
  /* スマホでは共有の画面を出す。「ビデオを保存」で写真アプリに入る */
  if (phone && /mp4$/.test(filename)) try { const f = new File([data], filename, { type: 'video/mp4' }); if (navigator.canShare?.({ files: [f] })) return void await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); }
const said = e => e?.code === 'declined' ? '保存をやめました。もう一度押すと保存できます。' : '保存できませんでした：' + (e?.message || e);
$('save').onclick = async () => { if (!result) return; try { $('eer').textContent = ''; await save(`digest_${($('date').value || 'live').replace(/-/g, '')}.mp4`, result); } catch (e) { $('eer').textContent = said(e); } };

/* ---------- 曲の登録 ---------- */
const nameOf = f => f.normalize('NFC').replace(/\.[^.]+$/, '').replace(/^\d{1,3}[_\-. ]+|^\d{6}[_\- ]+/, '').replace(/[_ \-]*(fi?na?l ?mix|for ?live|live[-_ ]?(off)?[-_ ]?\d*$|master|mao0|minus\d|m1$|inst$|base$|\d+khz|\[).*$/i, '').replace(/[_ ]+$/, '').replace(/_/g, ' ') || f;
$('fa').onchange = e => { bulk([...e.target.files]); e.target.value = ''; }; drop($('da'), bulk);
async function bulk(files) {
  if (!files.length || $('fa').disabled) return; $('fa').disabled = true; $('ime').textContent = ''; $('im').hidden = false; let ok = 0; const bad = [];
  for (const [i, f] of files.entries()) { $('imm').textContent = `${i + 1} / ${files.length}　${f.name}`; $('imp').value = i / files.length; const nm = nameOf(f.name); let s = findSong(nm); const isNew = !s; s ??= { id: uid(), title: nm, jacket: null, lyrics: [], text: '' };
    try { await addAudio(s, f); if (isNew) { await face(s); songs.push(s); sortSongs(); } await store(s); ok++; grid(); } catch (x) { bad.push(x?.name === 'QuotaExceededError' ? `「${f.name}」はブラウザの空き容量が足りず保存できませんでした` : x.message); } }
  $('imp').value = 1; $('imm').textContent = `${ok}曲の音源を登録しました。曲名とジャケットは、下の「編集」で直せます。`; $('ime').textContent = bad.join('　'); $('fa').disabled = false; navigator.storage?.persist?.(); list();
}
function grid() {
  const G = $('songs'); G.textContent = ''; let al = null; for (const s of songs) { if (albumOf(s) !== al) { const h = document.createElement('h3'); h.textContent = al = albumOf(s); G.append(h); } const d = document.createElement('div'); d.className = 'sg'; const c = document.createElement('canvas'); c.width = c.height = 152; const x = c.getContext('2d'); x.drawImage(s.face, 0, 0, 152, 152); x.fillStyle = '#15214a'; x.beginPath(); x.arc(76, 76, 14, 0, TAU); x.fill();
    const r = document.createElement('div'), b = document.createElement('b'), p = document.createElement('p'), e = document.createElement('button'); b.textContent = s.title; const it = (ok, a, n) => { const q = document.createElement(ok ? 'span' : 'i'); q.textContent = (ok ? a : n) + '　'; p.append(q); }, n = (s.lyrics || []).some(l => l.text); it(s.feat, '音源あり', '音源なし'); it(n, '歌詞の時間あり', s.text ? '歌詞あり・時間なし' : '歌詞なし'); e.textContent = '編集'; e.style.minHeight = '36px'; e.onclick = () => edit(s); r.append(b, p, e); d.append(c, r); G.append(d); }
}
$('new').onclick = async () => { const s = { id: uid(), title: '新しい曲', jacket: null, lyrics: [], text: '' }; await face(s); songs.push(s); await store(s); grid(); edit(s); $('st').select(); };
let ed = null, url = null, cur = 0, delArm = false;
const ad = $('ad'), lines = () => ed.lines;
function wav(p, r) { const h = new DataView(new ArrayBuffer(44)), w = (o, s) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); h.setUint32(4, 36 + p.byteLength, true); w(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, r, true); h.setUint32(28, r * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, p.byteLength, true); return new Blob([h, p], { type: 'audio/wav' }); }
function audioOf() { if (url) URL.revokeObjectURL(url); url = ed.pcm ? URL.createObjectURL(wav(ed.pcm, 16000)) : null; ad.hidden = !url; if (url) ad.src = url; else ad.removeAttribute('src'); $('sp').disabled = !url; $('sa').textContent = ed.pcm ? `音源あり（${mmss(ed.dur)}）` : ed.feat ? '判別用のデータのみ。歌詞を合わせるには音源を選んでください' : '音源なし'; }
/* 曲データの lyrics は時間のある行だけ。編集中は lines（時間なしも含む） */
function edit(s) { ed = s; delArm = false; $('del').textContent = 'この曲を削除'; $('dm').textContent = ''; $('st').value = s.title; $('lt').value = s.text || ''; build(); audioOf(); $('dl').showModal(); }
function build() {
  const tx = $('lt').value, old = (ed.lyrics || []).slice(), lrc = /^\s*\[\d+:\d+/m.test(tx);
  if (lrc) { ed.lines = []; for (const l of tx.split(/\r?\n/)) { const ts = [...l.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)], w = l.replace(/\[[^\]]*\]/g, '').trim(); ts.forEach(m => ed.lines.push({ text: w, t: +m[1] * 60 + +m[2] })); } ed.lines.sort((a, b) => a.t - b.t); }
  else { ed.lines = tx.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(text => ({ text, t: null })); let k = 0; const w = []; for (const o of old) { if (!o.text) { w.push(o); continue; } const j = ed.lines.findIndex((l, i) => i >= k && l.text === o.text); if (j >= 0) { ed.lines[j].t = o.t; k = j + 1; } } for (const o of w) { const j = ed.lines.findIndex(l => l.t != null && l.t > o.t); ed.lines.splice(j < 0 ? ed.lines.findLastIndex(l => l.t != null) + 1 : j, 0, { text: '', t: o.t }); } }
  cur = ed.lines.findIndex(l => l.t == null); if (cur < 0) cur = ed.lines.length; showLines(); return commit();
}
function commit() { if (!ed) return; ed.text = $('lt').value; ed.lyrics = ed.lines.filter(l => l.t != null).map(({ t, text }) => ({ t, text })).sort((a, b) => a.t - b.t); return store(ed).catch(e => { $('dm').textContent = '保存できませんでした：' + e.message; }); }
function showLines() {
  const U = $('ls'); U.textContent = ''; ed.lines.forEach((l, i) => { const e = document.createElement('li'), t = document.createElement('time'), s = document.createElement('span'), m = document.createElement('span'); if (i === cur) e.className = 'on'; t.textContent = l.t == null ? '－' : mmss(l.t); s.textContent = l.text || '（歌詞を消す）'; e.onclick = () => { cur = i; if (l.t != null && url) ad.currentTime = Math.max(0, l.t - 2); showLines(); };
    if (l.t != null) for (const [w, d] of [['−', -.1], ['＋', .1]]) { const b = document.createElement('button'); b.textContent = w; b.setAttribute('aria-label', d < 0 ? '0.1秒早く' : '0.1秒遅く'); b.onclick = v => { v.stopPropagation(); l.t = Math.max(0, l.t + d); commit(); showLines(); }; m.append(b, ' '); } e.append(t, s, m); U.append(e); });
  U.hidden = !ed.lines.length; const on = U.querySelector('.on'); if (on) U.scrollTop = on.offsetTop - U.offsetTop - 90; $('tap').disabled = !url || cur >= ed.lines.length; $('gap').disabled = !url;
}
const LAG = .12; /* 押すまでの遅れ */
function stamp() { if (ad.paused || cur >= ed.lines.length) return; ed.lines[cur].t = Math.max(0, ad.currentTime - LAG); cur++; while (ed.lines[cur] && !ed.lines[cur].text) ed.lines.splice(cur, 1); commit(); showLines(); }
$('tap').onclick = stamp; $('gap').onclick = () => { ed.lines.splice(cur, 0, { text: '', t: Math.max(0, ad.currentTime - LAG) }); cur++; commit(); showLines(); };
$('ab5').onclick = () => { if (url) ad.currentTime = Math.max(0, ad.currentTime - 5); }; $('af5').onclick = () => { if (url) ad.currentTime += 5; };
$('un').onclick = () => { if (!cur) return; cur--; if (!ed.lines[cur].text) ed.lines.splice(cur, 1); else ed.lines[cur].t = null; const p = ed.lines[cur - 1]; if (url) ad.currentTime = Math.max(0, (p?.t ?? 2) - 2); commit(); showLines(); };
$('sp').onclick = () => { if (ad.paused) { ad.play(); $('tap').focus(); } else ad.pause(); }; ad.onplay = () => $('sp').textContent = '止める'; ad.onpause = () => $('sp').textContent = '曲を流す';
$('dl').addEventListener('keydown', e => { if (e.code === 'Space' && !/INPUT|TEXTAREA/.test(e.target.tagName) && !ad.paused) { e.preventDefault(); if (!e.repeat) stamp(); } }); $('dl').addEventListener('keyup', e => { if (e.code === 'Space' && e.target.tagName === 'BUTTON' && !ad.paused) e.preventDefault(); });
$('lt').onchange = build; $('st').onchange = () => { ed.title = $('st').value.trim() || ed.title; commit(); }; $('dc').onclick = () => $('dl').close(); $('dl').onclose = () => { ad.pause(); commit(); ed = null; sortSongs(); grid(); list(); paint(); };
$('ja').onclick = () => $('fj').click(); $('au').onclick = () => $('fs').click();
$('fj').onchange = async e => { const f = e.target.files[0], s = ed; e.target.value = ''; if (!f) return; try { const m = await loadBlob(f), c = document.createElement('canvas'), k = Math.min(m.width, m.height); c.width = c.height = 720; c.getContext('2d').drawImage(m, (m.width - k) / 2, (m.height - k) / 2, k, k, 0, 0, 720, 720); s.jacket = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); await face(s); await store(s); $('dm').textContent = 'ジャケットを入れました'; } catch (x) { $('dm').textContent = x.message; } };
$('fs').onchange = async e => { const f = e.target.files[0], s = ed; e.target.value = ''; if (!f) return; $('sa').textContent = '音源を読んでいます'; try { await addAudio(s, f); await store(s); if (ed === s) { audioOf(); showLines(); } } catch (x) { $('sa').textContent = x.message; } };
$('del').onclick = async () => { if (!delArm) { delArm = true; $('del').textContent = 'もう一度押すと削除します'; return; } const s = ed; $('dl').close(); songs = songs.filter(x => x !== s); await tx('songs', 'readwrite', q => q.delete(s.id)); runs.forEach(r => { if (r.id === s.id) { r.id = null; r.segs = [{ t: r.t, off: null }]; } }); cuts.forEach(c => { if (c.song === s.id) c.song = null; }); srcs.forEach(z => { if (z.guess === s.id) z.guess = null; z.segs.forEach(g => { if (g.id === s.id) { g.id = null; g.off = null; } }); }); grid(); list(); paint(); };
/* 控え */
const unpack = async t => { const q = new Uint8Array(await new Response(new Blob([un64(',' + t)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), o = new Int8Array(q.length * 2); for (let i = 0; i < q.length; i++) { o[2 * i] = ((q[i] >> 4) - 2) * 22; o[2 * i + 1] = ((q[i] & 15) - 2) * 22; } return o; };
const b64 = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }), un64 = u => { const s = atob(u.split(',')[1]), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
$('bk').onclick = async () => { try { const a = []; for (const s of songs) a.push({ id: s.id, title: s.title, text: s.text, lyrics: s.lyrics, dur: s.dur, jacket: s.jacket ? await b64(s.jacket) : null, feat: s.feat ? await b64(new Blob([s.feat])) : null }); await save('digest_songs.json', new Blob([JSON.stringify({ gcDigest: 1, songs: a })], { type: 'application/json' })); $('bkm').textContent = '控えを保存しました。'; } catch (e) { $('bkm').textContent = said(e); } };
$('rs').onclick = () => $('fr').click(); $('fr').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) book(f, 'bkm'); };
$('lf').onclick = () => $('fl').click(); $('fl').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) book(f, 'lfm'); };
/* 控えや歌詞ファイルを読み込む。歌詞だけのファイルなら、判別用のデータとジャケットはいまのものを残す */
async function book(f, out) {
  let j; try { j = JSON.parse(await f.text()); if (j.gcDigest !== 1 || !Array.isArray(j.songs)) throw 0; } catch { return void ($(out).textContent = 'このツール用のファイルとして読めませんでした。'); }
  try {
    const pub = j.songs.some(o => !o.feat) ? await (await fetch('songs.json')).json().catch(() => ({})) : {};
    for (const o of j.songs) {
      const h = byId(o.id) || songs.find(x => key(x.title) === key(o.title)), s = h || { id: o.id ? String(o.id) : uid(), jacket: null }; Object.assign(s, { title: h && !o.feat ? h.title : String(o.title), text: String(o.text || ''), lyrics: (o.lyrics || []).map(l => ({ t: +l.t, text: String(l.text) })), dur: o.dur ?? s.dur, jacket: o.jacket ? new Blob([un64(o.jacket)], { type: 'image/jpeg' }) : s.jacket || null, feat: o.feat ? new Int8Array(un64(o.feat).buffer) : s.feat });
      /* 自分で登録した音源があるときは、歌詞の時間をその音源に合わせ直す */
      const own = s.feat, pf = !o.feat && s.pcm && Object.entries(pub).find(([t]) => key(t) === key(s.title))?.[1].feat; if (pf) { s.feat = await unpack(pf); await shift(s, own); s.feat = own; }
      await face(s); if (!h) songs.push(s); await store(s);
    }
    sortSongs(); await fonts(); grid(); list(); paint(); needLy(); $(out).textContent = `${j.songs.length}曲を読み込みました。`;
  } catch (e) { $(out).textContent = '途中で読み込めなくなりました：' + (e.message || e); }
}
const needLy = () => { $('nly').hidden = songs.some(s => s.text); };

/* ---------- 画面の切り替えと初期化 ---------- */
const tab = m => { $('make').hidden = !m; $('lib').hidden = m; $('t1').setAttribute('aria-selected', m); $('t2').setAttribute('aria-selected', !m); pause(); paint(); }; $('t1').onclick = () => tab(true); $('t2').onclick = () => tab(false);
const keep = ['date', 'venue', 'event', 'lyr', 'crop', 'len', 'dup', 'q', 'fxj', 'fxd', 'fxp', 'mot']; try { const o = JSON.parse(localStorage.getItem(GROUP.key + '-digest-info') || '{}'); keep.forEach(k => { if (k in o && k !== 'date') $(k)[$(k).type === 'checkbox' ? 'checked' : 'value'] = o[k]; }); } catch {}
/* 日付は、開くたびに今日にする（前に入れた日付は引き継がない）。開いたまま日をまたいだときも、手で変えていなければ今日に直す */
let dateSet = false; const today = () => { const d = new Date(); $('date').value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
today(); $('date').addEventListener('input', () => { dateSet = true; }); document.addEventListener('visibilitychange', () => { if (!document.hidden && !dateSet && !busy) { today(); paint(); } });
let ft; keep.forEach(k => $(k).addEventListener('input', () => { try { localStorage.setItem(GROUP.key + '-digest-info', JSON.stringify(Object.fromEntries(keep.map(i => [i, $(i).type === 'checkbox' ? $(i).checked : $(i).value])))); } catch {} fonts(); paint(); }));
/* キャンバスで使う前に、使う文字のフォントを読む */
async function fonts() { const s = songs.map(x => x.title + (x.text || '')).join('') + runs.map(r => (titleOf(r) || '') + noteOf(r)).join('') + 'MC（）' + $('venue').value + $('event').value + blank.title + '会場名イベント名歌詞はここに出ます', k = [...new Set(s)].join(''); if (k === ft) return; ft = k; try { await Promise.all([document.fonts.load(`40px "${TH.titleFont}"`, k), document.fonts.load(`900 40px "${TH.textFont}"`, k), document.fonts.load(`800 38px "${TH.lyricFont}"`, k)]); } catch {} paint(); }
$('dl').addEventListener('close', fonts);
try {
  [logo, demo] = await Promise.all([loadImg('logo.png'), loadImg('demo.jpg')]);
  try { dbh = await open(); songs = await tx('songs', 'readonly', s => s.getAll()) || []; } catch { $('ime').textContent = 'このブラウザでは登録を残せません。閉じると消えます。'; }
  /* 曲の一覧を入れる。前の版で曲として入れていたアルバム名は、手つかずなら外す */
  let seeded; try { seeded = await tx('meta', 'readonly', s => s.get('seed')); } catch {}
  if (seeded !== GROUP.version) {
    const img = {}; await Promise.all([...new Set(PRE.map(x => x[1]))].map(async j => { try { img[j] = await (await fetch(`jk/${j}.jpg`)).blob(); } catch {} }));
    for (const [title, j] of PRE) { let s = songs.find(x => key(x.title) === key(title)); if (s) { s.title = title; s.jacket ||= img[j] || null; } else songs.push(s = { id: 'tc-' + key(title), title, jacket: img[j] || null, lyrics: [], text: '' }); try { await store(s); } catch {} }
  }
  /* 歌詞と、時間合わせ済みの曲を入れる。自分で入れた歌詞や音源は変えない */
  if (seeded !== GROUP.version) try {
    const D = await (await fetch('songs.json')).json(), same = (x, y) => key(x || '') === key(y || '');
    for (const t in D) {
      const d = D[t], s = songs.find(x => key(x.title) === key(t)); if (!s) continue; const timed = s.lyrics?.some(l => l.text), own = s.feat; if (!s.text) s.text = d.text || '';
      if (d.feat && (!own || !timed && same(s.text, d.text))) { const pf = await unpack(d.feat); if (!timed && same(s.text, d.text)) { s.lyrics = d.lyrics || []; s.feat = pf; s.dur ||= d.dur; if (own) { await shift(s, own); s.feat = own; } } else s.feat = pf; } try { await store(s); } catch {}
    }
    await tx('meta', 'readwrite', s => s.put(GROUP.version, 'seed'));
  } catch {}
  try { work = await tx('meta', 'readonly', s => s.get('work')) || null; if (!work?.files?.length || !work.cuts?.length) work = null; } catch {}
  try { fell = !!localStorage.getItem(FELL); localStorage.removeItem(FELL); const o = await tx('meta', 'readonly', s => s.get('done')); if (o && work) { const d = await navigator.storage.getDirectory(), f = await (await d.getFileHandle(o.name)).getFile(); if (f.size === o.size) { result = new File([f], o.name, { type: 'video/mp4' }); doneInfo = o.info; } } } catch {} clearOut(result?.name);
  sortSongs();
  await Promise.all([...songs, blank].map(face)); showWork(); fxTiles(); fxList(); await fonts(); grid(); paint(); needLy();
} catch (e) { $('ver').textContent = '準備に失敗しました：' + e.message; }
window.__t = { get runs() { return runs; }, get songs() { return songs; }, get result() { return result; }, get cuts() { return cuts; }, get srcs() { return srcs; }, get T() { return T; }, get fx() { return fxs; }, go, chorus };
