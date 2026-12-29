/* 曲の自動判別。音源とライブ音声を「半音ごとの音の強さの変化」に直し、8秒ずつ照らし合わせる */
const RATE = 11025, N = 2048, HOP = 512, BANDS = 72, FPS = RATE / HOP;

function makeFFT(n) {
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), rev = new Uint32Array(n), bits = Math.log2(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  return (re, im) => {
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let s = 2; s <= n; s <<= 1) {
      const h = s >> 1, step = n / s;
      for (let i = 0; i < n; i += s) for (let k = 0, w = 0; k < h; k++, w += step) {
        const a = i + k, b = a + h, c = cos[w], d = -sin[w], x = re[b] * c - im[b] * d, y = re[b] * d + im[b] * c;
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
    }
  };
}
const fftN = makeFFT(N), hann = Float32Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (N - 1)));

/* 音声(11025Hz モノラル) → 特徴 Int8Array(コマ数×72) */
function features(pcm) {
  const n = Math.max(0, Math.floor((pcm.length - N) / HOP)), c = new Float32Array(n * BANDS), re = new Float32Array(N), im = new Float32Array(N);
  const cnt = new Uint16Array(BANDS), band = new Int16Array(N / 2).fill(-1);
  for (let k = 1; k < N / 2; k++) { const b = Math.round(12 * Math.log2(k * RATE / N / 82.4)); if (b >= 0 && b < BANDS) { band[k] = b; cnt[b]++; } }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < N; j++) { re[j] = pcm[i * HOP + j] * hann[j]; im[j] = 0; }
    fftN(re, im);
    const o = i * BANDS;
    for (let k = 1; k < N / 2; k++) if (band[k] >= 0) c[o + band[k]] += Math.hypot(re[k], im[k]);
    for (let b = 0; b < BANDS; b++) c[o + b] = cnt[b] ? Math.log(c[o + b] / cnt[b] + 1e-3) : 0;
  }
  const out = new Int8Array(n * BANDS), H = 21, tmp = new Float32Array(n * BANDS);
  for (let b = 0; b < BANDS; b++) {
    const s = new Float64Array(n + 1); for (let i = 0; i < n; i++) s[i + 1] = s[i] + c[i * BANDS + b];
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - H), z = Math.min(n, i + H + 1); tmp[i * BANDS + b] = c[i * BANDS + b] - (s[z] - s[a]) / (z - a); }
  }
  for (let i = 0; i < n; i++) {
    let m = 0; for (let b = 0; b < BANDS; b++) m += tmp[i * BANDS + b]; m /= BANDS;
    for (let b = 0; b < BANDS; b++) out[i * BANDS + b] = Math.max(-127, Math.min(127, Math.round((tmp[i * BANDS + b] - m) * 32)));
  }
  return out;
}

/* live: 特徴, songs: [{id, feat}] → [{t, id, off}]  off = 曲の中の位置 − 動画の位置(秒)。idがnullは該当なし */
function match(live, songs, progress = () => {}) {
  const nl = live.length / BANDS, W = Math.min(Math.round(8 * FPS), nl), stepW = Math.round(2.5 * FPS);
  songs = songs.filter(s => s.feat && s.feat.length > BANDS * 40);
  if (!songs.length || nl < 40) return [];
  let size = 8192; const longest = Math.max(...songs.map(s => s.feat.length / BANDS)); while (size < longest + W) size *= 2;
  const fft = makeFFT(size), re = new Float32Array(size), im = new Float32Array(size);
  const energy = (f, n) => { const e = new Float64Array(n + 1); for (let i = 0; i < n; i++) { let s = 0; for (let b = 0; b < BANDS; b++) { const v = f[i * BANDS + b]; s += v * v; } e[i + 1] = e[i] + s; } return e; };
  const el = energy(live, nl);
  /* 2つの音域を実部と虚部に入れて、FFTの回数を半分にする */
  const spec = (f, from, len) => { const out = []; for (let b = 0; b < BANDS; b += 2) { re.fill(0); im.fill(0); for (let i = 0; i < len; i++) { re[i] = f[(from + i) * BANDS + b]; im[i] = f[(from + i) * BANDS + b + 1]; } fft(re, im); out.push([re.slice(), im.slice()]); } return out; };
  const starts = []; for (let s = 0; s + W <= nl; s += stepW) starts.push(s); if (starts[starts.length - 1] + W < nl) starts.push(nl - W);
  const Q = starts.map(s => spec(live, s, W)), hits = [], total = songs.length;
  songs.forEach((song, si) => {
    const nr = song.feat.length / BANDS, R = spec(song.feat, 0, nr), er = energy(song.feat, nr); song.nr = nr; song.er = er;
    starts.forEach((s, wi) => {
      const ar = new Float32Array(size), ai = new Float32Array(size), q = Q[wi];
      /* (a+ib)·conj(c+id) の実部 = a⋆c + b⋆d になるので、そのまま足せる */
      for (let p = 0; p < q.length; p++) { const [a, b] = R[p], [c, d] = q[p]; for (let k = 0; k < size; k++) { ar[k] += a[k] * c[k] + b[k] * d[k]; ai[k] += a[k] * d[k] - b[k] * c[k]; } }
      fft(ar, ai); /* 共役を入れて順変換 = 逆変換 */
      const eq = el[s + W] - el[s], score = j => ar[j] / size / Math.sqrt(eq * (er[Math.min(nr, j + W)] - er[j]) + 1e-6);
      for (let r = 0; r < 2; r++) { let bj = -1, bv = 0; for (let j = 0; j < nr - 60; j++) { const v = score(j); if (v > bv) { bv = v; bj = j; } } if (bj < 0) break; hits.push({ si, off: bj - s, v: bv, wi }); for (let j = Math.max(0, bj - 8); j < Math.min(nr, bj + 9); j++) ar[j] = -1e12; }
    });
    progress((si + 1) / total * .9);
  });
  /* 同じ曲・同じずれの当たりをまとめて候補にする */
  hits.sort((a, b) => b.v - a.v); const hyp = [];
  for (const h of hits) { const e = hyp.find(x => x.si === h.si && Math.abs(x.off - h.off) <= 1); if (e) { e.sum += h.v; e.n++; } else hyp.push({ si: h.si, off: h.off, sum: h.v, n: 1, top: h.v }); }
  const H = hyp.filter(h => h.top > .15 || h.n > 3).sort((a, b) => b.sum - a.sum).slice(0, 80);
  if (!H.length) return [];
  /* 候補ごとに、コマ単位の一致度を出して、いちばん自然なつながりを選ぶ */
  const BL = 11, nb = Math.floor(nl / BL), NEED = .055, SW = 1.1;
  const sim = H.map(h => { const f = songs[h.si].feat, nr = songs[h.si].nr, s = new Float32Array(nl); for (let i = 0; i < nl; i++) { const j = i + h.off; if (j < 0 || j >= nr) { s[i] = NaN; continue; } let d = 0; for (let b = 0; b < BANDS; b++) d += live[i * BANDS + b] * f[j * BANDS + b]; s[i] = d; } return s; });
  const block = H.map((h, k) => { const er = songs[h.si].er, nr = songs[h.si].nr, o = new Float32Array(nb); for (let b = 0; b < nb; b++) { let d = 0, bad = 0; const a = b * BL; for (let i = a; i < a + BL; i++) { if (isNaN(sim[k][i])) bad++; else d += sim[k][i]; } const j = Math.max(0, Math.min(nr - BL, a + h.off)); o[b] = bad ? -1 : d / Math.sqrt((el[a + BL] - el[a]) * (er[j + BL] - er[j]) + 1e-6) - NEED; } return o; });
  const S = H.length + 1; let cur = new Float64Array(S); const back = [];
  for (let b = 0; b < nb; b++) { let bi = 0; for (let k = 1; k < S; k++) if (cur[k] > cur[bi]) bi = k; const nx = new Float64Array(S), bk = new Int16Array(S); for (let k = 0; k < S; k++) { const stay = cur[k], move = cur[bi] - (k === 0 || bi === 0 ? SW / 2 : SW); bk[k] = stay >= move ? k : bi; nx[k] = Math.max(stay, move) + (k ? block[k - 1][b] : 0); } back.push(bk); cur = nx; }
  let k = cur.indexOf(Math.max(...cur)); const path = new Int16Array(nb); for (let b = nb - 1; b >= 0; b--) { path[b] = k; k = back[b][k]; }
  const seg = []; for (let b = 0; b < nb; b++) if (!seg.length || seg[seg.length - 1].k !== path[b]) seg.push({ f: b * BL, k: path[b] });
  /* つなぎ目を、前後の候補の一致度が入れ替わるコマまで詰める */
  const norm = (k, i) => { if (!k) return NEED; const v = sim[k - 1][i]; if (isNaN(v)) return -1; const h = H[k - 1], er = songs[h.si].er; return v / Math.sqrt((el[i + 1] - el[i]) * (er[i + h.off + 1] - er[i + h.off]) + 1e-6); };
  for (let i = 1; i < seg.length; i++) { const A = seg[i - 1].k, B = seg[i].k, a = Math.max(seg[i - 1].f + 1, seg[i].f - 45), z = Math.min(nl - 1, seg[i].f + 45); let acc = 0, best = -1e9, at = seg[i].f; for (let j = a; j < z; j++) { if (acc > best) { best = acc; at = j; } acc += norm(A, j) - norm(B, j); } if (acc > best) at = z; seg[i].f = at; }
  progress(1);
  return seg.map(s => ({ t: s.f / FPS, id: s.k ? songs[H[s.k - 1].si].id : null, off: s.k ? H[s.k - 1].off / FPS : null, n: s.k ? H[s.k - 1].n : 0, top: s.k ? H[s.k - 1].top : 0 }));
}

if (typeof module !== 'undefined') module.exports = { features, match, FPS, BANDS };
else self.onmessage = e => {
  const { job, kind, pcm, live, songs } = e.data;
  if (kind === 'ping') return self.postMessage({ ready: 1 });
  try {
    if (kind === 'feat') { const f = features(pcm); self.postMessage({ job, done: f }, [f.buffer]); }
    else self.postMessage({ job, done: match(live, songs, p => self.postMessage({ job, p })) });
  } catch (x) { self.postMessage({ job, error: String(x && x.message || x) }); }
};
