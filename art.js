/* E2 World 2D: all world art, drawn in code as pixel art. Terrain tiles, trees, buildings, cars, props. No image downloads. */
window.E2Art = (() => {
  const T = 16, OUT = '#231a2e';
  const tone = E2Chars.tone;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; };
  const hash = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function outline(g, w, h, col = OUT) {
    const im = g.getImageData(0, 0, w, h), d = im.data, src = new Uint8ClampedArray(d), a = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 0 : src[(y * w + x) * 4 + 3];
    const n = parseInt(col.slice(1), 16);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!a(x, y) && (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1))) { const i = (y * w + x) * 4; d[i] = n >> 16; d[i + 1] = (n >> 8) & 255; d[i + 2] = n & 255; d[i + 3] = 255; }
    g.putImageData(im, 0, 0);
  }

  /* ---------- tiny 3x5 pixel font for signs ---------- */
  const GL = { A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111', '2': '110001010100111', "'": '010010000000000', ' ': '000000000000000', '.': '000000000000010' };
  const textW = s => s.length * 4 - 1;
  function text(g, s, x, y, col) { g.fillStyle = col; for (const ch of s.toUpperCase()) { const b = GL[ch] || GL[' ']; for (let i = 0; i < 15; i++) if (b[i] === '1') g.fillRect(x + i % 3, y + ((i / 3) | 0), 1, 1); x += 4; } }

  /* ---------- terrain ---------- */
  const OCEAN = 0, SHALLOW = 1, LAKE = 2, SAND = 3, GRASS = 4, FOREST = 5, PATH = 6, ROCK = 7, SNOW = 8;
  const PRI = [0, 1, 1, 2, 4, 5, 3, 6, 7];
  const BASE = ['#2b6cc4', '#46a0e4', '#4fb2ec', '#efdca6', '#6fc24e', '#4d9f42', '#dfc58c', '#8f8c98', '#f3f6fc'];
  const isWater = c => c <= LAKE;
  let M = null; // {w,h,tiles,band,decals,rail}
  const tileAt = (x, y) => x < 0 || y < 0 || x >= M.w || y >= M.h ? OCEAN : M.tiles[y * M.w + x];
  const bandAt = (x, y) => x < 0 || y < 0 || x >= M.w || y >= M.h ? 0 : M.band[y * M.w + x];

  function drawTile(g, tx, ty, fr) {
    const c = tileAt(tx, ty), px = tx * T, py = ty * T, R = (i) => hash(tx, ty, i);
    const P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(px + x, py + y, w, h); };
    P(0, 0, T, T, BASE[c]);
    const n = tileAt(tx, ty - 1), s = tileAt(tx, ty + 1), w = tileAt(tx - 1, ty), e = tileAt(tx + 1, ty);
    if (c === GRASS || c === FOREST) {
      const d = c === GRASS ? '#55a83e' : '#3c8636', l = c === GRASS ? '#8bd662' : '#5fb24e';
      for (let i = 0; i < 3; i++) { const x = (R(i) * 13) | 0, y = 2 + ((R(i + 9) * 12) | 0); P(x, y, 1, 2, d); P(x + 2, y, 1, 2, d); P(x + 1, y + 1, 1, 1, d); }
      if (R(20) < .5) { const x = (R(21) * 14) | 0, y = (R(22) * 14) | 0; P(x, y, 2, 1, l); }
      if (c === GRASS && R(30) < .07) { const x = 2 + ((R(31) * 10) | 0), y = 2 + ((R(32) * 10) | 0), col = ['#ffffff', '#ffe066', '#ff9ec4', '#c8b6ff'][(R(33) * 4) | 0]; P(x, y, 3, 1, col); P(x + 1, y - 1, 1, 3, col); P(x + 1, y, 1, 1, '#f2a93b'); }
      if (c === FOREST && R(34) < .04) { const x = 3 + ((R(35) * 9) | 0), y = 4 + ((R(36) * 8) | 0); P(x, y, 3, 2, '#d8503c'); P(x + 1, y + 2, 1, 2, '#f2e6d0'); P(x, y, 1, 1, '#fff'); }
    } else if (c === SAND) {
      for (let i = 0; i < 4; i++) P((R(i) * 15) | 0, (R(i + 5) * 15) | 0, 1, 1, i % 2 ? '#d9c487' : '#fbf0c8');
      if (R(40) < .035) { const x = 3 + ((R(41) * 9) | 0), y = 3 + ((R(42) * 9) | 0); P(x, y, 3, 2, '#ffd3dc'); P(x + 1, y, 1, 1, '#f79ab0'); }
      if (R(43) < .02) { const x = 3 + ((R(44) * 8) | 0), y = 3 + ((R(45) * 8) | 0); P(x + 1, y, 1, 3, '#f2a04a'); P(x, y + 1, 3, 1, '#f2a04a'); }
    } else if (c === PATH) {
      for (let i = 0; i < 3; i++) P((R(i) * 14) | 0, (R(i + 5) * 14) | 0, 2, 1, i % 2 ? '#c9ad72' : '#ecd8a6');
      if (R(50) < .2) P(2 + ((R(51) * 11) | 0), 2 + ((R(52) * 11) | 0), 2, 2, '#bca46c');
    } else if (c === ROCK) {
      const b = bandAt(tx, ty), base = ['#8f8c98', '#989599', '#a09da6', '#a8a5ae', '#b0adb6', '#b8b5be'][b]; P(0, 0, T, T, base);
      P((R(1) * 10) | 0, (R(2) * 12) | 0, 4, 1, '#77747f'); P((R(3) * 12) | 0, (R(4) * 12) | 0, 1, 3, '#77747f'); P((R(5) * 12) | 0, (R(6) * 13) | 0, 3, 1, '#c5c2cc');
      if (s === ROCK && bandAt(tx, ty + 1) < b) { P(0, 12, T, 4, '#5f5c68'); P(0, 11, T, 1, '#cfccd6'); }
      if (e === ROCK && bandAt(tx + 1, ty) < b) P(14, 0, 2, T, '#6b6874');
      if (w === ROCK && bandAt(tx - 1, ty) < b) P(0, 0, 1, T, '#c5c2cc');
    } else if (c === SNOW) {
      P((R(1) * 12) | 0, (R(2) * 13) | 0, 3, 1, '#d6e0f0'); P((R(3) * 13) | 0, (R(4) * 13) | 0, 1, 1, '#ffffff'); if (R(5) < .3) P((R(6) * 11) | 0, (R(7) * 11) | 0, 4, 2, '#e2e9f5');
      if (s === ROCK) P(0, 13, T, 3, '#cfd9ec');
      const b = bandAt(tx, ty); if (s === SNOW && bandAt(tx, ty + 1) < b) { P(0, 12, T, 4, '#b9c6e0'); P(0, 11, T, 1, '#ffffff'); }
    } else { // water
      const lt = c === OCEAN ? '#4a8ad8' : '#8fd0f6', o = fr ? 3 : 0;
      for (let i = 0; i < 2; i++) { const x = ((R(i) * 10) | 0), y = 2 + ((R(i + 5) * 11) | 0); if (R(i + 10) < .6) { P((x + o) % 13, y, 3, 1, lt); P((x + o + 3) % 13, y + 1, 2, 1, lt); } }
    }
    /* edges against lower terrain */
    const sides = [[n, 0, 0, T, 1, 0, -1], [s, 0, T - 1, T, 1, 0, 1], [w, 0, 0, 1, T, -1, 0], [e, T - 1, 0, 1, T, 1, 0]];
    const p = PRI[c];
    if (isWater(c)) {
      // foam where the sea or lake meets land; a soft step between deep and shallow
      for (const [nb, x, y, ww, hh, dx, dy] of sides) {
        if (!isWater(nb)) { const k = fr ? 2 : 1; if (ww > hh) { P(0, y === 0 ? 0 : T - 1 - k, T, k + 1, '#e9f7ff'); P(fr ? 2 : 6, y === 0 ? k + 2 : T - k - 4, 6, 1, '#c8ecff'); } else { P(x === 0 ? 0 : T - 1 - k, 0, k + 1, T, '#e9f7ff'); P(x === 0 ? k + 2 : T - k - 4, fr ? 3 : 8, 1, 5, '#c8ecff'); } }
        else if (c === OCEAN && nb === SHALLOW) { for (let i = 0; i < T; i += 4) { if (ww > hh) P(i + (fr ? 2 : 0), y === 0 ? 0 : T - 2, 2, 2, BASE[SHALLOW]); else P(x === 0 ? 0 : T - 2, i + (fr ? 2 : 0), 2, 2, BASE[SHALLOW]); } }
      }
      return;
    }
    for (const [nb, x, y, ww, hh, dx, dy] of sides) {
      if (PRI[nb] >= p || nb === c) continue;
      if (c === GRASS || c === FOREST) { // grass lip over sand, path, water
        const d = c === GRASS ? '#3f8f33' : '#2f7230';
        if (dy === 1) { P(0, T - 3, T, 3, d); for (let i = 0; i < T; i += 4) P(i + ((tx + i) % 3), T - 4, 2, 1, d); }
        else if (dy === -1) { for (let i = 0; i < T; i += 3) P(i, 0, 2, 1 + ((i + tx) % 2), BASE[nb]); }
        else { for (let i = 0; i < T; i += 3) P(dx < 0 ? 0 : T - 1 - ((i + ty) % 2), i, 1 + ((i + ty) % 2), 2, isWater(nb) ? d : BASE[nb]); }
      } else if (c === PATH && nb === SAND) { /* path fades into sand */ for (let i = 0; i < T; i += 4) { if (ww > hh) P(i + 1, y, 2, 1, BASE[SAND]); else P(x, i + 1, 1, 2, BASE[SAND]); } }
      else if (c === SAND && isWater(nb)) { if (ww > hh) P(0, y === 0 ? 0 : T - 2, T, 2, '#e0c98a'); else P(x === 0 ? 0 : T - 2, 0, 2, T, '#e0c98a'); }
      else if (c === ROCK || c === SNOW) { if (dy === 1) { P(0, T - 5, T, 5, '#5f5c68'); P(0, T - 6, T, 1, c === SNOW ? '#ffffff' : '#c5c2cc'); for (let i = 1; i < T; i += 5) P(i, T - 4, 1, 3, '#4c4955'); } else if (dx) P(dx < 0 ? 0 : T - 2, 0, 2, T, '#6b6874'); else P(0, 0, T, 1, '#c5c2cc'); }
    }
    /* round the outer corners */
    const cut = (ax, ay, n1, n2) => { if (n1 !== c && n2 !== c && PRI[n1] < p && PRI[n2] < p && (c === GRASS || c === FOREST || c === PATH || c === SAND)) { const col = BASE[n1], X = ax ? T - 1 : 0, Y = ay ? T - 1 : 0, sx = ax ? -1 : 1, sy = ay ? -1 : 1; g.fillStyle = col; for (const [i, j] of [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2], [1, 1]]) g.fillRect(px + X + i * sx, py + Y + j * sy, 1, 1); } };
    cut(0, 0, n, w); cut(1, 0, n, e); cut(0, 1, s, w); cut(1, 1, s, e);
  }

  function drawDecal(g, d) {
    const P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    if (d.t === 'cobble' || d.t === 'plaza') {
      const a = d.t === 'cobble' ? ['#b9b2a6', '#a59e92', '#cdc7bb'] : ['#e6dcc6', '#d2c7ae', '#f3ecda'];
      P(d.x, d.y, d.w, d.h, a[0]);
      for (let y = d.y; y < d.y + d.h; y += 6) for (let x = d.x - ((y / 6) % 2 ? 4 : 0); x < d.x + d.w; x += 8) { const xx = Math.max(d.x, x), ww = Math.min(x + 7, d.x + d.w) - xx, hh = Math.min(5, d.y + d.h - y); if (ww > 0) { P(xx, y, ww, hh, hash(x, y) < .3 ? a[2] : a[0]); P(xx, y + hh, ww, 1, a[1]); if (x + 7 < d.x + d.w) P(x + 7, y, 1, hh + 1, a[1]); } }
      P(d.x, d.y, d.w, 1, a[1]); P(d.x, d.y + d.h - 1, d.w, 1, a[1]);
    } else if (d.t === 'farmland') {
      P(d.x, d.y, d.w, d.h, '#96683f');
      for (let y = d.y + 3; y < d.y + d.h - 2; y += 8) P(d.x, y, d.w, 2, '#7a5230');
      for (let y = d.y; y < d.y + d.h; y += 4) for (let x = d.x + ((y * 7) % 13); x < d.x + d.w; x += 17) if (hash(x, y) < .5) P(x, y, 2, 1, '#a97a4c');
      P(d.x, d.y, d.w, 1, '#7a5230'); P(d.x, d.y + d.h - 1, d.w, 1, '#7a5230'); P(d.x, d.y, 1, d.h, '#7a5230'); P(d.x + d.w - 1, d.y, 1, d.h, '#7a5230');
    } else if (d.t === 'tulips') {
      const cols = ['#c8384a', '#f2c12e', '#ff9ec4', '#8a5ad8', '#fff8f0', '#2f9a4a'];
      P(d.x, d.y, d.w, d.h, '#6fc24e');
      for (let y = d.y + 2; y < d.y + d.h - 1; y += 5) {
        P(d.x, y, d.w, 1, '#5aa83e');
        const row = ((y - d.y) / 5) | 0;
        for (let x = d.x + 1 + (row & 1) * 2; x < d.x + d.w - 1; x += 4) {
          const c = cols[(row + x + (d.k || 0)) % cols.length];
          P(x, y - 1, 2, 2, c); P(x + 1, y - 2, 1, 1, c);
        }
      }
    } else if (d.t === 'vineyard') {
      P(d.x, d.y, d.w, d.h, '#7a9a3e');
      for (let y = d.y + 2; y < d.y + d.h - 1; y += 6) {
        P(d.x, y, d.w, 2, '#5a6e28');
        for (let x = d.x + ((y * 3) & 3); x < d.x + d.w; x += 5) {
          P(x, y - 2, 2, 3, '#4a7a32'); P(x, y - 3, 2, 1, '#6a3a5a');
        }
      }
    } else if (d.t === 'lavender') {
      P(d.x, d.y, d.w, d.h, '#6a9a48');
      for (let y = d.y + 2; y < d.y + d.h - 1; y += 5) {
        P(d.x, y, d.w, 1, '#5a863c');
        for (let x = d.x + 1 + (((y - d.y) / 5) & 1) * 2; x < d.x + d.w - 1; x += 4) {
          P(x, y - 2, 2, 3, '#7a5ab0'); P(x, y - 3, 2, 2, '#c090e0'); P(x + 1, y - 4, 1, 1, '#e8d0ff');
        }
      }
    } else if (d.t === 'wheat') {
      P(d.x, d.y, d.w, d.h, '#c8b050');
      for (let y = d.y + 2; y < d.y + d.h - 1; y += 4) {
        P(d.x, y, d.w, 1, '#a89038');
        for (let x = d.x + 1 + (((y - d.y) / 4) & 1) * 2; x < d.x + d.w - 1; x += 3) {
          P(x, y - 2, 1, 3, '#e0d070'); P(x, y - 3, 1, 1, '#f4e89a');
        }
      }
    } else if (d.t === 'track') { // decorative railway (Euroville 2): ballast, sleepers, two rails; k 1 = east-west, 2 = north-south, 3 = corner
      P(d.x, d.y, d.w, d.h, '#a89c86');
      for (let y = d.y; y < d.y + d.h; y += 2) for (let x = d.x + (y & 2); x < d.x + d.w; x += 4) if (hash(x, y) < .4) P(x, y, 1, 1, '#8c806c');
      if (d.k !== 2) { for (let x = d.x + 1; x < d.x + d.w; x += 4) P(x, d.y + 3, 2, 10, '#6e4a30'); P(d.x, d.y + 5, d.w, 1, '#c8ccd4'); P(d.x, d.y + 6, d.w, 1, '#5a5e6a'); P(d.x, d.y + 10, d.w, 1, '#c8ccd4'); P(d.x, d.y + 11, d.w, 1, '#5a5e6a'); }
      if (d.k !== 1) { for (let y = d.y + 1; y < d.y + d.h; y += 4) P(d.x + 3, y, 10, 2, '#6e4a30'); P(d.x + 5, d.y, 1, d.h, '#c8ccd4'); P(d.x + 6, d.y, 1, d.h, '#5a5e6a'); P(d.x + 10, d.y, 1, d.h, '#c8ccd4'); P(d.x + 11, d.y, 1, d.h, '#5a5e6a'); }
    } else if (d.t === 'snow') { // snowy ground (Euroville 2 Alps): white with soft blue speckles
      P(d.x, d.y, d.w, d.h, '#f2f6fb');
      for (let y = d.y; y < d.y + d.h; y += 3) for (let x = d.x + ((y * 5) % 7); x < d.x + d.w; x += 7) { const r = hash(x, y); if (r < .35) P(x, y, 2, 1, '#dce6f2'); else if (r > .93) P(x, y, 1, 1, '#ffffff'); }
    } else if (d.t === 'dock') {

      P(d.x, d.y, d.w, d.h, '#b98a52');
      for (let y = d.y; y < d.y + d.h; y += 5) P(d.x, y + 4, d.w, 1, '#8a6238');
      P(d.x, d.y, 2, d.h, '#8a6238'); P(d.x + d.w - 2, d.y, 2, d.h, '#8a6238');
      if (d.w >= d.h) { for (let x = d.x + 8; x < d.x + d.w - 4; x += 26) { P(x, d.y - 3, 4, 5, '#6a4a2a'); P(x, d.y + d.h - 2, 4, 5, '#6a4a2a'); P(x, d.y - 3, 4, 1, '#96754a'); P(x, d.y + d.h - 2, 4, 1, '#96754a'); } P(d.x - 1, d.y + 3, 3, 4, '#6a4a2a'); P(d.x - 1, d.y + d.h - 7, 3, 4, '#6a4a2a'); P(d.x - 1, d.y + 3, 3, 1, '#ffd23f'); P(d.x - 1, d.y + d.h - 7, 3, 1, '#ffd23f'); }
      else for (let y = d.y + 6; y < d.y + d.h; y += 24) { P(d.x - 2, y, 4, 4, '#6a4a2a'); P(d.x + d.w - 2, y, 4, 4, '#6a4a2a'); }
    } else if (d.t === 'wall') {
      P(d.x, d.y, d.w, d.h, '#b05a48'); if (d.w > d.h) { P(d.x, d.y, d.w, 2, '#e8d8b8'); P(d.x, d.y + d.h - 2, d.w, 2, '#7a3a2e'); for (let x = d.x; x < d.x + d.w; x += 8) P(x, d.y + 2, 1, d.h - 4, '#8a4436'); } else { P(d.x, d.y, 2, d.h, '#e8d8b8'); P(d.x + d.w - 2, d.y, 2, d.h, '#7a3a2e'); for (let y = d.y; y < d.y + d.h; y += 8) P(d.x + 2, y, d.w - 4, 1, '#8a4436'); }
    } else if (d.t === 'court') { // a proper tennis court (Dave, Nov 23 2026): blue hard court inside a green apron, full line set, and a net
      P(d.x, d.y, d.w, d.h, '#4d8a4f'); P(d.x, d.y, d.w, 1, '#3d7040'); P(d.x, d.y + d.h - 1, d.w, 1, '#3d7040'); P(d.x, d.y, 1, d.h, '#3d7040'); P(d.x + d.w - 1, d.y, 1, d.h, '#3d7040');
      const cx0 = d.x + 6, cy0 = d.y + 5, cw = d.w - 12, ch = d.h - 10;
      P(cx0, cy0, cw, ch, '#3a6db5'); P(cx0, cy0, cw, 1, '#2f5c99'); P(cx0, cy0 + ch - 1, cw, 1, '#2f5c99');
      g.strokeStyle = '#f4f6f8'; g.lineWidth = 1; g.strokeRect(cx0 + 2.5, cy0 + 2.5, cw - 5, ch - 5);
      const sy0 = cy0 + 6.5, sy1 = cy0 + ch - 6.5;
      g.beginPath(); g.moveTo(cx0 + 3, sy0); g.lineTo(cx0 + cw - 3, sy0); g.moveTo(cx0 + 3, sy1); g.lineTo(cx0 + cw - 3, sy1); g.stroke();
      const sv1 = cx0 + cw * .3, sv2 = cx0 + cw * .7, midy = cy0 + ch / 2, midx = d.x + d.w / 2;
      g.beginPath(); g.moveTo(sv1 + .5, sy0); g.lineTo(sv1 + .5, sy1); g.moveTo(sv2 + .5, sy0); g.lineTo(sv2 + .5, sy1); g.moveTo(sv1, midy + .5); g.lineTo(sv2, midy + .5); g.stroke();
      P(cx0 + 2, midy - 1, 2, 1, '#f4f6f8'); P(cx0 + cw - 4, midy, 2, 1, '#f4f6f8');
      P(midx - 1, d.y + 2, 3, 2, '#5a4632'); P(midx - 1, d.y + d.h - 4, 3, 2, '#5a4632');
      P(midx, d.y + 3, 1, d.h - 6, 'rgba(250,250,250,.85)');
      for (let y = d.y + 3; y < d.y + d.h - 3; y += 3) P(midx + 1, y, 1, 2, 'rgba(24,28,38,.55)');
      P(midx + 2, d.y + 3, 1, d.h - 6, 'rgba(24,28,38,.3)');
    } else if (d.t === 'bcourt') { P(d.x, d.y, d.w, d.h, '#5b7fa6'); g.strokeStyle = '#fff'; g.lineWidth = 1; g.strokeRect(d.x + 2.5, d.y + 2.5, d.w - 5, d.h - 5); P(d.x + d.w / 2 | 0, d.y + 2, 1, d.h - 4, '#fff'); g.beginPath(); g.arc(d.x + d.w / 2, d.y + d.h / 2, 11, 0, 6.3); g.stroke(); g.beginPath(); g.arc(d.x + 6, d.y + d.h / 2, 13, -1.1, 1.1); g.stroke(); g.beginPath(); g.arc(d.x + d.w - 6, d.y + d.h / 2, 13, 2.05, 4.25); g.stroke(); }
  }
  function drawRail(g, x0, y0, x1, y1) {
    const r = M.rail; if (!r) return;
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length]; if (Math.max(a[0], b[0]) < x0 - 12 || Math.min(a[0], b[0]) > x1 + 12 || Math.max(a[1], b[1]) < y0 - 12 || Math.min(a[1], b[1]) > y1 + 12) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, st = Math.max(1, Math.round(L / 6));
      for (let k = 0; k < st; k++) { const t = k / st, x = a[0] + dx * t, y = a[1] + dy * t; g.fillStyle = '#8f7a5e'; g.fillRect(Math.round(x - 4), Math.round(y - 4), 9, 9); }
    }
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length]; if (Math.max(a[0], b[0]) < x0 - 12 || Math.min(a[0], b[0]) > x1 + 12 || Math.max(a[1], b[1]) < y0 - 12 || Math.min(a[1], b[1]) > y1 + 12) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, st = Math.max(1, Math.round(L / 2));
      for (let k = 0; k < st; k++) {
        const t = k / st, x = a[0] + dx * t, y = a[1] + dy * t;
        if ((i * 7 + k) % 3 === 0) { g.fillStyle = '#6a4a2e'; for (let q = -4; q <= 4; q++) g.fillRect(Math.round(x + nx * q), Math.round(y + ny * q), 1, 1); }
        g.fillStyle = '#50505c'; g.fillRect(Math.round(x + nx * 3), Math.round(y + ny * 3), 1, 1); g.fillRect(Math.round(x - nx * 3), Math.round(y - ny * 3), 1, 1);
      }
    }
  }

  const CH = 16, chunks = new Map(), CHUNK_CAP = 40;
  let reqMinCx = Infinity, reqMaxCx = -Infinity, reqMinCy = Infinity, reqMaxCy = -Infinity, preRendering = false, idleStarted = false;
  const chunkKey = (cx, cy) => ((cx + 512) * 8192 + (cy + 512)) * 2;
  function noteReq(cx, cy) {
    if (preRendering) return;
    if (cx < reqMinCx) reqMinCx = cx; if (cx > reqMaxCx) reqMaxCx = cx;
    if (cy < reqMinCy) reqMinCy = cy; if (cy > reqMaxCy) reqMaxCy = cy;
  }
  function schedulePreRender() {
    const cb = () => { preRenderTick(); };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(cb, { timeout: 500 });
    else setTimeout(cb, 200);
  }
  function preRenderTick() {
    try {
      if (M && reqMinCx !== Infinity) {
        const minCx = reqMinCx - 1, maxCx = reqMaxCx + 1, minCy = reqMinCy - 1, maxCy = reqMaxCy + 1;
        let done = 0;
        outer: for (let cy = minCy; cy <= maxCy; cy++) for (let cx = minCx; cx <= maxCx; cx++) {
          if (cx !== minCx && cx !== maxCx && cy !== minCy && cy !== maxCy) continue;
          const e = chunks.get(chunkKey(cx, cy));
          if (e && (e.wet ? e.f[1] : e.f[0])) continue;
          preRendering = true;
          try { chunk(cx, cy, 1); } finally { preRendering = false; }
          if (++done >= 2) break outer;
        }
      }
    } catch (err) {}
    schedulePreRender();
  }
  function ensureIdle() { if (idleStarted) return; idleStarted = true; schedulePreRender(); }
  function chunk(cx, cy, fr) {
    noteReq(cx, cy); ensureIdle();
    const key = chunkKey(cx, cy); let e = chunks.get(key);
    if (e) { chunks.delete(key); chunks.set(key, e); }
    if (!e) {
      let wet = false; for (let y = -1; y <= CH && !wet; y++) for (let x = -1; x <= CH; x++) if (isWater(tileAt(cx * CH + x, cy * CH + y))) { wet = true; break; }
      e = { wet, f: [null, null] }; chunks.set(key, e);
      while (chunks.size > CHUNK_CAP) { const oldest = chunks.keys().next().value; if (oldest === key) break; chunks.delete(oldest); }
    }
    const f = e.wet ? fr : 0;
    if (!e.f[f]) {
      const [c, g] = mk(CH * T, CH * T); g.translate(-cx * CH * T, -cy * CH * T);
      for (let y = 0; y < CH; y++) for (let x = 0; x < CH; x++) drawTile(g, cx * CH + x, cy * CH + y, f);
      const x0 = cx * CH * T, y0 = cy * CH * T, x1 = x0 + CH * T, y1 = y0 + CH * T;
      for (const d of M.decals) if (d.x < x1 && d.x + d.w > x0 && d.y < y1 && d.y + d.h > y0) drawDecal(g, d);
      drawRail(g, x0, y0, x1, y1);
      e.f[f] = c;
    }
    return e.f[f];
  }

  /* ---------- trees ---------- */
  function pine(v) {
    const [c, g] = mk(26, 38), P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    P(11, 30, 4, 6, '#6a4428'); P(13, 30, 2, 6, '#4f3220');
    const cols = v ? ['#2f7d3c', '#3f9448', '#226230'] : ['#2a7046', '#3a8a56', '#1e5838'];
    for (const [y0, hw] of [[18, 11], [10, 9], [3, 6]]) for (let i = 0; i < 14; i++) { const w = Math.round(1 + hw * i / 13); P(13 - w, y0 + i, w * 2, 1, cols[0]); P(13 - w, y0 + i, Math.max(1, w >> 1), 1, cols[1]); if (i > 10) P(13 - w, y0 + i, w * 2, 1, cols[2]); P(13 + w - 2, y0 + i, 2, 1, cols[2]); }
    P(12, 1, 2, 3, cols[1]); outline(g, 26, 38); return c;
  }
  function round(v) {
    const [c, g] = mk(30, 34), P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    P(13, 24, 4, 8, '#7a4e2c'); P(15, 24, 2, 8, '#5a3a22'); P(11, 31, 8, 1, '#5a3a22');
    const cols = v ? ['#58b040', '#7cd058', '#3d8c32'] : ['#4ea648', '#70c860', '#34823a'];
    const blob = (cx, cy, r, col) => { g.fillStyle = col; for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); g.fillRect(cx - w, cy + y, w * 2, 1); } };
    blob(15, 15, 11, cols[2]); blob(9, 17, 7, cols[2]); blob(21, 17, 7, cols[2]); blob(15, 13, 10, cols[0]); blob(9, 15, 6, cols[0]); blob(21, 15, 6, cols[0]); blob(12, 9, 5, cols[1]); blob(19, 12, 3, cols[1]); blob(8, 13, 2, cols[1]);
    if (v) { P(18, 18, 2, 2, '#e8483c'); P(10, 19, 2, 2, '#e8483c'); P(22, 13, 2, 2, '#e8483c'); }
    outline(g, 30, 34); return c;
  }
  function cypress(v) { // Euroville 2: slim Italian cypress
    const [c, g] = mk(16, 44), P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    P(7, 38, 3, 5, '#5a3a22');
    const cols = v ? ['#2a6a3a', '#3a8048', '#1c5030'] : ['#24603a', '#347a46', '#184a2c'];
    for (let y = 2; y < 40; y++) { const t = (y - 2) / 37, w = Math.max(1, Math.round(6 * Math.sin(Math.PI * Math.min(1, t * 1.15 + .05)) * (t < .8 ? 1 : 1 - (t - .8) * 2))); P(8 - w, y, w * 2, 1, cols[0]); P(8 - w, y, Math.max(1, w >> 1), 1, cols[1]); P(8 + w - 1, y, 1, 1, cols[2]); if (y % 5 === 0) P(8 - w + 1, y, w, 1, cols[2]); }
    outline(g, 16, 44); return c;
  }
  function olive(v) { // Euroville 2: grey-green olive tree with a twisted trunk
    const [c, g] = mk(30, 30), P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    P(13, 19, 3, 9, '#7a6650'); P(12, 24, 2, 4, '#6a5440'); P(16, 21, 2, 3, '#6a5440'); P(10, 27, 9, 1, '#5a4634');
    const cols = v ? ['#8aa060', '#a8bc80', '#6a8448'] : ['#7e9a5e', '#9cb47a', '#627c46'];
    const blob = (cx, cy, r, col) => { g.fillStyle = col; for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y) * 1.2); g.fillRect(cx - w, cy + y, w * 2, 1); } };
    blob(15, 13, 9, cols[2]); blob(8, 15, 5, cols[2]); blob(22, 15, 5, cols[2]); blob(15, 11, 8, cols[0]); blob(9, 13, 4, cols[0]); blob(21, 13, 4, cols[0]);
    for (let i = 0; i < 14; i++) P(5 + (i * 7) % 20, 5 + (i * 5) % 12, 2, 1, cols[1]);
    if (v) for (const [x, y] of [[10, 14], [19, 10], [22, 15]]) P(x, y, 1, 1, '#3a3a46');
    outline(g, 30, 30); return c;
  }
  let TREES = null; const trees = () => TREES || (TREES = [pine(0), pine(1), round(0), round(1), cypress(0), cypress(1), olive(0), olive(1)]);

  /* ---------- cars ---------- */
  const carCache = {}; let vehImg = null, foodImg = null;
  function rot45(src, ang) { const s = Math.ceil(Math.max(src.width, src.height) * 1.42) + 2, [c, g] = mk(s, s); g.translate(s / 2, s / 2); g.rotate(ang); g.imageSmoothingEnabled = true; g.drawImage(src, -src.width / 2, -src.height / 2); g.imageSmoothingEnabled = false; return c; }
  function addDiag(set) { set.dr = rot45(set.down, -Math.PI / 4); set.dl = rot45(set.down, Math.PI / 4); set.ur = rot45(set.up, Math.PI / 4); set.ul = rot45(set.up, -Math.PI / 4); return set; }
  /* Monster truck dynamic body & wheel rim recoloring (E2 Customs, Nov 22 2026) */
  const monsterTileCache = {};
  let _hslH = 0, _hslS = 0, _hslL = 0, _rgbR = 0, _rgbG = 0, _rgbB = 0;
  function rgbToHslInto(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0; const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    _hslH = h; _hslS = s; _hslL = l;
  }
  function hueChan(p, q, t) {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }
  function hslToRgbInto(h, s, l) {
    let r, g, b;
    h = ((h % 360) + 360) % 360 / 360;
    if (s === 0) r = g = b = l;
    else {
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
      r = hueChan(p, q, h + 1 / 3); g = hueChan(p, q, h); b = hueChan(p, q, h - 1 / 3);
    }
    _rgbR = Math.round(r * 255); _rgbG = Math.round(g * 255); _rgbB = Math.round(b * 255);
  }
  function getMonsterTile(col, bodyHex, wheelHex) {
    if (!vehImg || !vehImg.naturalWidth) return null;
    const isStock = (!bodyHex || bodyHex.toLowerCase() === '#2f6fe0') && (!wheelHex || wheelHex.toLowerCase() === '#f8e4b1');
    if (isStock) return vehImg;
    const tileKey = col + '_' + (bodyHex || '') + '_' + (wheelHex || '');
    if (monsterTileCache[tileKey]) return monsterTileCache[tileKey];
    const [tileCv, tg] = mk(256, 256);
    tg.drawImage(vehImg, col * 256, 0, 256, 256, 0, 0, 256, 256);
    const idata = tg.getImageData(0, 0, 256, 256), data = idata.data;
    let tbH = 0, tbS = 0, tbL = 0, twH = 0, twS = 0, twL = 0;
    if (bodyHex) { const c = parseInt(bodyHex.replace('#', ''), 16); rgbToHslInto((c >> 16) & 255, (c >> 8) & 255, c & 255); tbH = _hslH; tbS = _hslS; tbL = _hslL; }
    if (wheelHex) { const c = parseInt(wheelHex.replace('#', ''), 16); rgbToHslInto((c >> 16) & 255, (c >> 8) & 255, c & 255); twH = _hslH; twS = _hslS; twL = _hslL; }
    const isWindowPixel = (x, y) => {
      if (col === 0 || col === 1) return (x >= 92 && x <= 164 && y >= 47 && y <= 73);
      if (col === 2) return (x >= 106 && x <= 153 && y >= 51 && y <= 77);
      if (col === 3) return (x >= 103 && x <= 150 && y >= 51 && y <= 77);
      return (x >= 95 && x <= 160 && y >= 48 && y <= 75);
    };
    const isRimPixel = (x, y) => {
      if (col === 0 || col === 1) return false;
      if (col === 2) return Math.hypot(x - 59, y - 184) <= 24 || Math.hypot(x - 187, y - 184) <= 24;
      if (col === 3) return Math.hypot(x - 69, y - 184) <= 24 || Math.hypot(x - 197, y - 184) <= 24;
      if (col === 4 || col === 5) {
        const h1 = col === 4 ? Math.hypot(x - 56, y - 180) : Math.hypot(x - 66, y - 180);
        const h2 = col === 4 ? Math.hypot(x - 186, y - 176) : Math.hypot(x - 196, y - 176);
        return h1 <= 22 || h2 <= 22;
      }
      if (col === 6 || col === 7) {
        const h1 = col === 6 ? Math.hypot(x - 60, y - 180) : Math.hypot(x - 70, y - 180);
        const h2 = col === 6 ? Math.hypot(x - 186, y - 180) : Math.hypot(x - 196, y - 180);
        return h1 <= 22 || h2 <= 22;
      }
      return false;
    };
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const i = (y * 256 + x) * 4;
        const a = data[i + 3];
        if (a < 40) continue;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        rgbToHslInto(r, g, b); const hue = _hslH, sat = _hslS, lit = _hslL;
        if (isWindowPixel(x, y)) continue;
        if (sat < 0.15 && lit > 0.78) continue;
        if (wheelHex && isRimPixel(x, y)) {
          if (lit >= 0.28 && lit <= 0.88 && (sat < 0.40 || (hue >= 30 && hue <= 80))) {
            if (twS === 0 || twL < 0.25) {
              const v = Math.round(lit * 255 * 0.28);
              data[i] = v; data[i + 1] = v; data[i + 2] = v;
            } else if (twS < 0.15) {
              const v = Math.min(255, Math.round(lit * 255 * 1.15));
              data[i] = v; data[i + 1] = v; data[i + 2] = v;
            } else {
              hslToRgbInto(twH, Math.min(0.95, Math.max(0.65, twS * 1.2)), Math.max(0.30, lit));
              data[i] = _rgbR; data[i + 1] = _rgbG; data[i + 2] = _rgbB;
            }
            continue;
          }
        }
        const isBody = (hue >= 195 && hue <= 245 && sat >= 0.20 && lit >= 0.08 && lit < 0.68);
        if (isBody && bodyHex) {
          if (tbS === 0) {
            const darkFactor = tbL < 0.25 ? 0.38 : tbL;
            const v = Math.round(lit * 255 * darkFactor);
            data[i] = v; data[i + 1] = v; data[i + 2] = v;
          } else {
            const newLit = Math.max(0.06, Math.min(0.92, lit * (tbL / 0.5)));
            const newSat = Math.min(1, Math.max(tbS * 0.9, sat));
            hslToRgbInto(tbH, newSat, newLit);
            data[i] = _rgbR; data[i + 1] = _rgbG; data[i + 2] = _rgbB;
          }
        }
      }
    }
    tg.putImageData(idata, 0, 0);
    return monsterTileCache[tileKey] = tileCv;
  }

  function car(kind, body, accent) {
    const key = kind + (body || '') + (accent || ''); if (carCache[key]) return carCache[key];
    if (kind === 'bike') { // a small dirt bike, no rider
      const ty = '#22202a', bl = '#2c3b96', mkv = (w, h, f) => { const [c, g] = mk(w, h); f((x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); }); outline(g, w, h); return c; };
      const r = mkv(36, 22, P => { for (const wx of [5, 24]) { P(wx, 12, 7, 7, ty); P(wx + 2, 14, 3, 3, '#b8b8c4'); } P(9, 10, 17, 3, body); P(9, 8, 9, 2, bl); P(17, 6, 6, 5, body); P(15, 11, 4, 3, bl); P(23, 5, 2, 5, accent); P(25, 9, 2, 5, accent); P(20, 3, 5, 2, ty); P(24, 10, 7, 1, body); P(3, 10, 7, 1, body); P(26, 6, 2, 2, '#fff2b0'); });
      const [l, lg] = mk(36, 22); lg.translate(36, 0); lg.scale(-1, 1); lg.drawImage(r, 0, 0);
      const v = up => mkv(22, 34, P => { P(9, 3, 4, 8, ty); P(9, 23, 4, 8, ty); P(8, 9, 6, 16, body); P(8, 13, 6, 9, bl); const hy = up ? 8 : 22; P(4, hy, 14, 2, ty); P(9, up ? 5 : 25, 4, 3, accent); if (!up) P(9, 27, 4, 2, '#fff2b0'); else P(9, 24, 4, 1, '#e04a4a'); });
      return carCache[key] = { right: r, left: l, down: v(false), up: v(true) };
    }
    if (kind === 'tractor') { // a farm tractor: big back wheels, cab, stack
      const ty = '#22202a', dk = tone(body, -.28), lt = tone(body, .3), glass = '#9fd6f2';
      const mkv = (w, h, f) => { const [c, g] = mk(w, h); f((x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); }); outline(g, w, h); return c; };
      const r = mkv(38, 24, P => { P(4, 12, 12, 12, ty); P(8, 16, 4, 4, '#b8b8c4'); P(29, 17, 7, 7, ty); P(31, 19, 3, 3, '#b8b8c4'); P(6, 11, 28, 4, body); P(25, 7, 11, 6, body); P(25, 7, 11, 2, lt); P(8, 1, 12, 11, body); P(10, 3, 8, 6, glass); P(7, 0, 14, 2, dk); P(22, 4, 2, 7, '#3a3a48'); P(3, 10, 14, 3, dk); P(6, 13, 28, 1, accent); });
      const [l, lg] = mk(38, 24); lg.translate(38, 0); lg.scale(-1, 1); lg.drawImage(r, 0, 0);
      const v = up => mkv(24, 36, P => { P(0, 22, 6, 13, ty); P(18, 22, 6, 13, ty); P(2, 24, 2, 4, '#b8b8c4'); P(20, 24, 2, 4, '#b8b8c4'); P(2, 2, 5, 7, ty); P(17, 2, 5, 7, ty); P(5, 8, 14, 24, body); P(5, 8, 14, 2, dk); P(7, 10, 10, 8, up ? '#5a9cc8' : glass); if (up) { P(5, 29, 3, 2, '#e04a4a'); P(16, 29, 3, 2, '#e04a4a'); P(10, 32, 4, 3, '#3a3a48'); P(2, 6, 2, 8, '#3a3a48'); } else { P(8, 26, 8, 5, '#3a3a48'); P(5, 27, 3, 3, '#fff2b0'); P(16, 27, 3, 3, '#fff2b0'); P(20, 6, 2, 8, '#3a3a48'); } });
      return carCache[key] = addDiag({ right: r, left: l, down: v(false), up: v(true) });
    }
    if (kind === 'foodtruck') { // Raj's food truck: Dave's painting (a side view facing left) from raj-truck.webp, rotated for the other directions (Dave, Nov 19 2026: driveable like the other vehicles)
      if (!foodImg) { foodImg = new Image(); foodImg.src = 'raj-truck.webp'; }
      const SW = 140, SH = 91, D = 168;
      const set = { right: mk(SW, SH)[0], left: mk(SW, SH)[0], down: mk(SW, SH)[0], up: mk(SW, SH)[0], dr: mk(D, D)[0], dl: mk(D, D)[0], ur: mk(D, D)[0], ul: mk(D, D)[0] };
      const paintBase = (c, flip) => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, SW, SH); if (!foodImg.naturalWidth) { g.fillStyle = body; g.fillRect(4, SH * .3, SW - 8, SH * .4); g.fillStyle = '#22202a'; g.fillRect(6, SH * .68, 12, 12); g.fillRect(SW - 18, SH * .68, 12, 12); return; } g.imageSmoothingEnabled = true; if (flip) { g.translate(SW, 0); g.scale(-1, 1); } g.drawImage(foodImg, 0, 0, SW, SH); g.imageSmoothingEnabled = false; };
      const paintInto = (c, src) => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.imageSmoothingEnabled = true; g.drawImage(src, (c.width - src.width) / 2, (c.height - src.height) / 2); g.imageSmoothingEnabled = false; };
      const rot = (src, deg) => { const rad = deg * Math.PI / 180, bw = Math.abs(SW * Math.cos(rad)) + Math.abs(SH * Math.sin(rad)), bh = Math.abs(SW * Math.sin(rad)) + Math.abs(SH * Math.cos(rad)), [c, g] = mk(Math.ceil(bw), Math.ceil(bh)); g.translate(c.width / 2, c.height / 2); g.rotate(rad); g.imageSmoothingEnabled = true; g.drawImage(src, -SW / 2, -SH / 2, SW, SH); g.imageSmoothingEnabled = false; return c; };
      const drawAll = () => { paintBase(set.left, false); paintBase(set.right, true); set.up = rot(set.left, 90); set.down = rot(set.left, -90); set.ul = rot(set.left, 45); set.dl = rot(set.left, -45); set.dr = rot(set.right, 45); set.ur = rot(set.right, -45); }; // the ORIGINAL painting (Dave, Nov 21 2026: use the original image) rotated to the true angle for every direction, always at the same scale so it never jumps or stretches as it turns; left and right keep the exact parked look
      drawAll(); if (!foodImg.naturalWidth) foodImg.addEventListener('load', drawAll, { once: true });
      return carCache[key] = set;
    }
    if (kind === 'monster' || kind === 'rickshaw') { // Dave's painted vehicles from vehicles.webp (rows: monster truck, rickshaw; 8 cols, one per direction)
      if (!vehImg) { vehImg = new Image(); vehImg.src = 'vehicles.webp?v=4'; }
      const BB = kind === 'monster' ? [[24, 8, 208, 240], [24, 8, 208, 240], [8, 26, 240, 204], [8, 24, 240, 207], [8, 18, 240, 220], [8, 23, 240, 209], [8, 22, 240, 212], [8, 20, 240, 216]] : [[65, 8, 126, 240], [54, 8, 147, 240], [8, 16, 240, 223], [8, 15, 240, 225], [28, 8, 200, 240], [31, 8, 193, 240], [26, 8, 203, 240], [15, 8, 226, 240]], row = kind === 'monster' ? 0 : 256; // all 8 directions are Dave's real painted views from his sheets, cols: down up left right dr dl ur ul (Nov 20)
      const SZ = kind === 'monster' ? { s: [92, 74], v: [64, 74], d: 83 } : { s: [68, 64], v: [40, 68], d: 68 }; // monster truck TWICE as big (Dave, Nov 19); rickshaw sized like a real bicycle rickshaw next to a person (Dave, Nov 20)
      const set = { down: mk(SZ.v[0], SZ.v[1])[0], up: mk(SZ.v[0], SZ.v[1])[0], left: mk(SZ.s[0], SZ.s[1])[0], right: mk(SZ.s[0], SZ.s[1])[0], dr: mk(SZ.d, SZ.d)[0], dl: mk(SZ.d, SZ.d)[0], ur: mk(SZ.d, SZ.d)[0], ul: mk(SZ.d, SZ.d)[0] };
      const paint = (c, col, w, h) => {
        const g = c.getContext('2d'); g.clearRect(0, 0, w, h);
        if (!vehImg.naturalWidth) { g.fillStyle = body || '#2f6fe0'; g.fillRect(2, h * .3, w - 4, h * .38); g.fillStyle = '#22202a'; g.fillRect(3, h * .68, 5, 5); g.fillRect(w - 8, h * .68, 5, 5); return; }
        const [bx, by, bw, bh] = BB[col], sc = kind === 'rickshaw' ? 64 / BB[0][3] : col >= 4 ? Math.min(w / bw, h / bh) : Math.min(w / bw, h / bh), dw = bw * sc, dh = bh * sc;
        const tile = (kind === 'monster') ? getMonsterTile(col, body, accent) : vehImg;
        const srcImg = tile || vehImg;
        const sx = (srcImg === vehImg) ? (col * 256 + bx) : bx;
        const sy = (srcImg === vehImg) ? (row + by) : by;
        g.imageSmoothingEnabled = true;
        g.drawImage(srcImg, sx, sy, bw, bh, (w - dw) / 2, h - dh, dw, dh);
        g.imageSmoothingEnabled = false;
      };
      const drawAll = () => { paint(set.down, 0, SZ.v[0], SZ.v[1]); paint(set.up, 1, SZ.v[0], SZ.v[1]); paint(set.left, 2, SZ.s[0], SZ.s[1]); paint(set.right, 3, SZ.s[0], SZ.s[1]); paint(set.dr, 4, SZ.d, SZ.d); paint(set.dl, 5, SZ.d, SZ.d); paint(set.ur, 6, SZ.d, SZ.d); paint(set.ul, 7, SZ.d, SZ.d); };
      drawAll(); if (!vehImg.naturalWidth) vehImg.addEventListener('load', drawAll, { once: true });
      return carCache[key] = set;
    }
    const dk = tone(body, -.28), lt = tone(body, .3), glass = '#9fd6f2', glassD = '#5a9cc8', tyre = '#22202a';
    const open = kind === 'buggy', L = { sedan: 30, hatch: 26, truck: 32, van: 32, buggy: 24, tesla: 30, wedge: 30, jeep: 30 }[kind] || 30;
    // side view (facing right)
    const [sc, sg] = mk(36, 22); { const P = (x, y, w, h, col) => { sg.fillStyle = col; sg.fillRect(x + ((36 - L) >> 1), y, w, h); };
      const cab = { sedan: [7, 14], hatch: [6, 15], truck: [15, 9], van: [3, 22], buggy: [8, 10], tesla: [6, 16], wedge: [9, 11], jeep: [12, 10] }[kind] || [7, 14];
      P(0, 9, L, 8, body); P(0, 15, L, 2, dk); P(1, 8, L - 2, 1, body); P(L - 3, 10, 3, 2, '#fff2b0'); P(0, 10, 2, 2, '#e04a4a');
      if (kind === 'wedge') { P(L - 9, 9, 9, 2, 'rgba(0,0,0,0)'); sg.clearRect(((36 - L) >> 1) + L - 6, 8, 6, 2); }
      if (open) { P(cab[0], 3, 1, 6, tyre); P(cab[0] + cab[1], 3, 1, 6, tyre); P(cab[0], 3, cab[1] + 1, 1, tyre); P(cab[0] + 4, 5, 4, 4, '#f0c4a0'); }
      else { P(cab[0], 3, cab[1], 6, body); P(cab[0] + 1, 2, cab[1] - 2, 1, lt); P(cab[0] + 1, 4, cab[1] - 2, 4, glass); P(cab[0] + 1, 7, cab[1] - 2, 1, glassD); P(cab[0] + (cab[1] >> 1), 3, 1, 6, body); }
      if (kind === 'truck') P(1, 7, 13, 2, dk);
      if (kind === 'jeep') { P(0, 3, 5, 7, tyre); P(1, 5, 3, 3, '#b8b8c4'); P(23, 2, 2, 7, dk); }
      P(2, 12, L - 4, 1, accent);
      for (const wx of [4, L - 9]) { P(wx, 14, 6, 6, tyre); P(wx + 2, 16, 2, 2, '#b8b8c4'); }
      if (kind === 'jeep') for (const wx of [3, L - 10]) { P(wx, 13, 7, 7, tyre); P(wx + 2, 15, 3, 3, '#b8b8c4'); } }
    outline(sg, 36, 22);
    const [lc, lg] = mk(36, 22); lg.translate(36, 0); lg.scale(-1, 1); lg.drawImage(sc, 0, 0);
    // top views: down (front toward the viewer) and up
    const vert = (up) => { const [c, g] = mk(22, 34), H = L, P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y + ((34 - H) >> 1), w, h); };
      P(3, 1, 16, H - 2, body); P(4, 0, 14, H, body); P(3, 1, 2, H - 2, lt); P(17, 1, 2, H - 2, dk);
      for (const wy of [4, H - 9]) { P(1, wy, 2, 6, tyre); P(19, wy, 2, 6, tyre); }
      const f = up ? 0 : H - 3, r = up ? H - 2 : 0; P(5, f + (up ? 0 : 1), 3, 2, '#fff2b0'); P(14, f + (up ? 0 : 1), 3, 2, '#fff2b0'); P(5, r, 3, 1, '#e04a4a'); P(14, r, 3, 1, '#e04a4a');
      const hood = kind === 'jeep' ? 10 : kind === 'van' ? 4 : 8, cabL = kind === 'jeep' ? 9 : kind === 'truck' ? 9 : kind === 'van' ? H - 8 : H - 16, y0 = up ? hood : H - hood - cabL;
      if (open) { P(5, y0, 12, cabL, '#3a3844'); P(8, y0 + 3, 6, 5, '#f0c4a0'); P(5, y0, 12, 1, tyre); P(5, y0 + cabL - 1, 12, 1, tyre); }
      else { P(5, y0, 12, cabL, lt); P(5, y0, 12, 3, glass); P(5, y0 + cabL - 2, 12, 2, glassD); if (!up) { P(5, y0, 12, 2, glassD); P(5, y0 + cabL - 3, 12, 3, glass); } }
      if (kind === 'truck') { const by = up ? y0 + cabL + 1 : 2; P(5, by, 12, H - hood - cabL - 3, dk); }
      if (kind === 'jeep') { const by = up ? y0 + cabL + 2 : H - hood - cabL - 8; P(8, by, 6, 6, tyre); P(10, by + 2, 2, 2, '#b8b8c4'); P(5, up ? y0 + cabL : y0 - 1, 12, 1, dk); }
      P(4, up ? hood - 2 : H - hood + 1, 14, 1, accent);
      outline(g, 22, 34); return c; };
    return carCache[key] = addDiag({ right: sc, left: lc, down: vert(false), up: vert(true) });
  }
  let balImg = null;
  function balloon() {
    if (carCache.balloon) return carCache.balloon;
    if (!balImg) { balImg = new Image(); balImg.src = 'balloon.webp'; }
    const mkB = (flip) => { const [c, g] = mk(60, 92); const draw = () => { g.save(); if (flip) { g.translate(60, 0); g.scale(-1, 1); } g.imageSmoothingEnabled = true; g.drawImage(balImg, 0, 0, 60, 92); g.restore(); }; if (balImg.complete && balImg.naturalWidth) draw(); else balImg.addEventListener('load', draw); return c; };
    const r = mkB(false), l = mkB(true);
    return carCache.balloon = { right: l, left: r, down: l, up: l }; // the propeller trails: flying right shows it on the LEFT of the basket, flying left on the right (Dave, Nov 20 2026)
  }
  let ferryImg = null;
  function ferry(body) {
    // Dave's own ferry art (his image, Nov 23 2026): a side view facing
    // left (bow west, the way the ferry moors at the West Dock) from
    // ferry.webp, flipped and rotated for the other directions, the same
    // treatment as Raj's food truck. The art is fixed orange, white and
    // blue now; body no longer recolors it.
    const key = 'ferryimg'; if (carCache[key]) return carCache[key];
    if (!ferryImg) { ferryImg = new Image(); ferryImg.src = 'ferry.webp?v=1'; }
    const SW = 144, SH = 48, D = 152;
    const set = { right: mk(SW, SH)[0], left: mk(SW, SH)[0], down: mk(SW, SH)[0], up: mk(SW, SH)[0], dr: mk(D, D)[0], dl: mk(D, D)[0], ur: mk(D, D)[0], ul: mk(D, D)[0] };
    const paintBase = (c, flip) => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, SW, SH); if (!ferryImg.naturalWidth) { g.fillStyle = body || '#3f7fbf'; g.fillRect(4, SH * .3, SW - 8, SH * .4); return; } g.imageSmoothingEnabled = true; if (flip) { g.translate(SW, 0); g.scale(-1, 1); } g.drawImage(ferryImg, 0, 0, SW, SH); g.imageSmoothingEnabled = false; };
    const rot = (src, deg) => { const rad = deg * Math.PI / 180, bw = Math.abs(SW * Math.cos(rad)) + Math.abs(SH * Math.sin(rad)), bh = Math.abs(SW * Math.sin(rad)) + Math.abs(SH * Math.cos(rad)), [c, g] = mk(Math.ceil(bw), Math.ceil(bh)); g.translate(c.width / 2, c.height / 2); g.rotate(rad); g.imageSmoothingEnabled = true; g.drawImage(src, -SW / 2, -SH / 2, SW, SH); g.imageSmoothingEnabled = false; return c; };
    const drawAll = () => { paintBase(set.left, false); paintBase(set.right, true); set.up = rot(set.left, 90); set.down = rot(set.left, -90); set.ul = rot(set.left, 45); set.dl = rot(set.left, -45); set.dr = rot(set.right, 45); set.ur = rot(set.right, -45); };
    drawAll(); if (!ferryImg.naturalWidth) ferryImg.addEventListener('load', drawAll, { once: true });
    return carCache[key] = set;
  }

  let sailImg = null;
  function sailboat() {
    const key = 'sailboatimg'; if (carCache[key]) return carCache[key];
    if (!sailImg) { sailImg = new Image(); sailImg.src = 'euro-sailboat.webp?v=1'; }
    const SW = 72, SH = 84, D = 112;
    const set = { right: mk(SW, SH)[0], left: mk(SW, SH)[0], down: mk(SW, SH)[0], up: mk(SW, SH)[0], dr: mk(D, D)[0], dl: mk(D, D)[0], ur: mk(D, D)[0], ul: mk(D, D)[0] };
    const paintBase = (c, flip) => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, SW, SH); if (!sailImg.naturalWidth) { g.fillStyle = '#c9a26a'; g.fillRect(8, SH * .62, SW - 16, SH * .28); g.fillStyle = '#f4ead2'; g.fillRect(SW * .4, 8, 4, SH * .6); return; } g.imageSmoothingEnabled = true; if (flip) { g.translate(SW, 0); g.scale(-1, 1); } g.drawImage(sailImg, 0, 0, SW, SH); g.imageSmoothingEnabled = false; };
    const rot = (src, deg) => { const rad = deg * Math.PI / 180, bw = Math.abs(SW * Math.cos(rad)) + Math.abs(SH * Math.sin(rad)), bh = Math.abs(SW * Math.sin(rad)) + Math.abs(SH * Math.cos(rad)), [c, g] = mk(Math.ceil(bw), Math.ceil(bh)); g.translate(c.width / 2, c.height / 2); g.rotate(rad); g.imageSmoothingEnabled = true; g.drawImage(src, -SW / 2, -SH / 2, SW, SH); g.imageSmoothingEnabled = false; return c; };
    const drawAll = () => { paintBase(set.left, false); paintBase(set.right, true); set.up = rot(set.left, 90); set.down = rot(set.left, -90); set.ul = rot(set.left, 45); set.dl = rot(set.left, -45); set.dr = rot(set.right, 45); set.ur = rot(set.right, -45); };
    drawAll(); if (!sailImg.naturalWidth) sailImg.addEventListener('load', drawAll, { once: true });
    return carCache[key] = set;
  }
  function boat(body) {
    const key = 'boat' + body; if (carCache[key]) return carCache[key];
    const side = () => { const [c, g] = mk(36, 22), P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
      P(3, 10, 28, 6, '#f6f6f2'); P(5, 16, 24, 2, body); P(31, 11, 3, 3, '#f6f6f2'); P(3, 10, 28, 1, body); P(12, 5, 9, 5, '#9fd6f2'); P(12, 5, 9, 1, '#fff'); P(8, 8, 4, 2, '#3a3844'); outline(g, 36, 22); return c; };
    const sc = side(), [lc, lg] = mk(36, 22); lg.translate(36, 0); lg.scale(-1, 1); lg.drawImage(sc, 0, 0);
    const vert = up => { const [c, g] = mk(22, 34), P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, up ? y : 33 - y - h, w, h); };
      P(5, 8, 12, 22, '#f6f6f2'); P(6, 5, 10, 3, '#f6f6f2'); P(8, 3, 6, 2, '#f6f6f2'); P(10, 2, 2, 1, '#f6f6f2'); P(5, 8, 1, 22, body); P(16, 8, 1, 22, body); P(6, 12, 10, 4, '#9fd6f2'); P(7, 18, 8, 6, '#c9a26a'); P(8, 28, 6, 2, '#3a3844'); outline(g, 22, 34); return c; };
    return carCache[key] = addDiag({ right: sc, left: lc, down: vert(false), up: vert(true) });
  }

  let cigImg = null;
  function cigarette(body, accent) {
    // Dave's own speedboat art (his sheet, Nov 22 2026): eight top-down
    // boats cut from cigarette.webp, one per heading. The art is fixed
    // red and white now; body and accent no longer recolor it.
    if (carCache.cigimg) return carCache.cigimg;
    if (!cigImg) { cigImg = new Image(); cigImg.src = 'cigarette.webp'; }
    const RECTS = { up: [0, 0, 20, 58], ur: [24, 0, 54, 55], right: [82, 0, 58, 20], dr: [144, 0, 56, 53], down: [204, 0, 19, 58], dl: [227, 0, 54, 55], left: [285, 0, 58, 21], ul: [347, 0, 56, 53] };
    const out = {};
    for (const k in RECTS) { const [x, y, w, h] = RECTS[k], [c, g] = mk(w, h); const draw = () => { g.imageSmoothingEnabled = true; g.drawImage(cigImg, x, y, w, h, 0, 0, w, h); }; if (cigImg.complete && cigImg.naturalWidth) draw(); else cigImg.addEventListener('load', draw); out[k] = c; }
    return carCache.cigimg = out;
  }
  let trcImg = null;
  function tractor(body, accent) {
    // Dave's own tractor art (his sheet, Nov 22 2026): eight top-down
    // tractors with the red plow, cut from tractor.webp, one per heading.
    if (carCache.trcimg) return carCache.trcimg;
    if (!trcImg) { trcImg = new Image(); trcImg.src = 'tractor.webp'; }
    const RECTS = { up: [0, 0, 37, 68], ur: [41, 0, 73, 78], right: [118, 0, 68, 42], dr: [190, 0, 85, 66], down: [279, 0, 40, 68], dl: [323, 0, 72, 79], left: [399, 0, 68, 43], ul: [471, 0, 74, 77] };
    const out = {};
    for (const k in RECTS) { const [x, y, w, h] = RECTS[k], [c, g] = mk(w, h); const draw = () => { g.imageSmoothingEnabled = true; g.drawImage(trcImg, x, y, w, h, 0, 0, w, h); }; if (trcImg.complete && trcImg.naturalWidth) draw(); else trcImg.addEventListener('load', draw); out[k] = c; }
    return carCache.trcimg = out;
  }
  let plnImg = null;
  function plane(body, accent) {
    // Dave's own RC plane art (his sheet, Nov 22 2026): eight top-down
    // planes cut from plane.webp, one per heading. Fixed blue and white.
    if (carCache.plnimg) return carCache.plnimg;
    if (!plnImg) { plnImg = new Image(); plnImg.src = 'plane.webp'; }
    const RECTS = { up: [0, 0, 65, 58], ur: [69, 0, 87, 84], right: [160, 0, 58, 61], dr: [222, 0, 88, 82], down: [314, 0, 66, 58], dl: [384, 0, 89, 82], left: [477, 0, 58, 60], ul: [539, 0, 87, 83] };
    /* The sheet draws the diagonals about 1.6x too big (Dave, Nov 22 2026:
       "plane gets bigger when flying diagonal"). Measured at solid alpha:
       cardinals are 56 long, diagonals run 86 to 94. Scale each diagonal
       tile so its fuselage length matches the cardinals. */
    const PSCALE = { ur: .59, dr: .65, dl: .62, ul: .59 };
    const out = {};
    for (const k in RECTS) { const [x, y, w, h] = RECTS[k], f = PSCALE[k] || 1, [c, g] = mk(Math.max(2, Math.round(w * f)), Math.max(2, Math.round(h * f))); const draw = () => { g.imageSmoothingEnabled = true; g.drawImage(plnImg, x, y, w, h, 0, 0, c.width, c.height); }; if (plnImg.complete && plnImg.naturalWidth) draw(); else plnImg.addEventListener('load', draw); out[k] = c; }
    return carCache.plnimg = out;
  }
  /* ---------- buildings ---------- */
  function building(d) {
    const W = d.w, H = d.h, top = d.tower ? 30 : d.flags ? 12 : 0, [c, g] = mk(W + 2, H + top + 2);
    g.translate(1, top + 1);
    const P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const wallH = d.wallH || 30, rH = H - wallH, roof = d.roof || '#c0503a', rD = tone(roof, -.22), rL = tone(roof, .2), wall = d.wall || '#f0e2c4', wD = tone(wall, -.16), wL = tone(wall, .25);
    /* roof */
    P(0, 0, W, rH, roof);
    const rs = d.rs || 'tile';
    if (rs === 'tile' || rs === 'slate') {
      for (let y = 0; y < rH; y += 4) { P(0, y + 3, W, 1, rD); for (let x = (y / 4 % 2) * 3; x < W; x += 6) P(x, y, 1, 3, rD); }
      P(0, (rH >> 1) - 2, W, 2, rL); P(0, 0, W, 1, rL); P(0, rH - 2, W, 2, rD);
      if (rs === 'slate') for (let x = 14; x < W - 14; x += 26) { P(x, rH - 16, 12, 12, wall); P(x + 2, rH - 13, 8, 8, '#8fc8ea'); P(x + 5, rH - 13, 1, 8, wD); P(x - 1, rH - 18, 14, 3, rD); }
    } else if (rs === 'flat') {
      P(0, 0, W, rH, roof); P(2, 2, W - 4, rH - 4, rL); P(2, 2, W - 4, 1, rD); P(2, 2, 1, rH - 4, rD);
      for (let i = 0; i < (W / 60 | 0) + 1; i++) { const x = 10 + i * 52, y = 6 + (i % 2) * 8; if (x + 14 < W && y + 10 < rH) { P(x, y, 14, 10, '#c9ccd4'); P(x + 2, y + 2, 10, 6, '#8a8e9a'); P(x + 4, y + 4, 6, 2, '#5a5e6a'); } }
    } else if (rs === 'glass') {
      P(0, 0, W, rH, '#bfe6f4');
      for (let y = 0; y < rH; y += 12) for (let x = 0; x < W; x += 14) { P(x + 1, y + 1, 12, 10, (x / 14 + y / 12) % 2 ? '#8fd2ea' : '#a6dcf0'); P(x + 2, y + 2, 4, 1, '#ffffff'); P(x + 3, y + 3, 2, 1, '#ffffff'); P(x + 8, y + 7, 3, 1, '#6fbcdc'); }
      for (let x = 0; x < W; x += 14) P(x, 0, 1, rH, '#f4fbff'); for (let y = 0; y < rH; y += 12) P(0, y, W, 1, '#f4fbff');
      P(0, rH - 2, W, 2, '#5aa6c8');
    } else if (rs === 'wood') { for (let x = 0; x < W; x += 8) { P(x, 0, 7, rH, x / 8 % 2 ? roof : rL); P(x + 7, 0, 1, rH, rD); } P(0, rH - 2, W, 2, rD); P(0, 0, W, 1, rL); }
    /* front wall */
    P(0, rH, W, wallH, wall); P(0, rH, W, 2, wD); P(0, H - 3, W, 3, wD);
    if (d.brick) for (let y = rH + 3; y < H - 3; y += 4) { P(0, y + 3, W, 1, wD); for (let x = ((y - rH) / 4 % 2) * 4; x < W; x += 8) P(x, y, 1, 3, wD); }
    if (d.plank) for (let x = 0; x < W; x += 6) P(x, rH + 2, 1, wallH - 5, wD);
    if (d.glassWall) { P(2, rH + 3, W - 4, wallH - 8, '#8fd2ea'); for (let x = 2; x < W - 2; x += 12) { P(x, rH + 3, 1, wallH - 8, '#f4fbff'); P(x + 3, rH + 5, 3, 1, '#fff'); P(x + 4, rH + 6, 2, 1, '#fff'); } P(2, rH + 3 + ((wallH - 8) >> 1), W - 4, 1, '#f4fbff'); }
    /* door */
    const dx = d.door === undefined ? W >> 1 : d.door;
    if (d.door !== null) {
      const dw = d.bigDoor ? 20 : 14, dh = Math.min(20, wallH - 6);
      P(dx - (dw >> 1) - 2, H - dh - 2, dw + 4, dh + 2, d.trim || wD); P(dx - (dw >> 1), H - dh, dw, dh, '#3a2a22');
      P(dx - (dw >> 1) + 1, H - dh + 1, (dw >> 1) - 1, dh - 1, d.doorCol || '#8a5a34'); P(dx + 1, H - dh + 1, (dw >> 1) - 2, dh - 1, d.doorCol || '#8a5a34'); P(dx - 2, H - (dh >> 1), 1, 2, '#f2c12e'); P(dx + 2, H - (dh >> 1), 1, 2, '#f2c12e');
    }
    /* windows */
    if (!d.glassWall && d.windows !== 0) {
      const ww = 9, wh = Math.min(12, wallH - 12), wy = rH + 6;
      for (let x = 7; x + ww < W - 5; x += d.winGap || 18) { if (d.door !== null && Math.abs(x + ww / 2 - dx) < 16) continue; P(x - 1, wy - 1, ww + 2, wh + 2, wL); P(x, wy, ww, wh, '#7fc4e8'); P(x, wy, ww, 2, '#b8e4f8'); P(x + (ww >> 1), wy, 1, wh, wL); P(x - 1, wy + wh + 1, ww + 2, 1, wD); if (d.awning) { const a = d.awning[(x / 18 | 0) % d.awning.length]; P(x - 3, wy - 5, ww + 6, 4, a); for (let i = 0; i < ww + 6; i += 4) P(x - 3 + i, wy - 5, 2, 4, '#fff'); P(x - 3, wy - 1, ww + 6, 1, tone(a, -.3)); } if (d.shutters) { P(x - 3, wy, 2, wh, d.shutters); P(x + ww + 1, wy, 2, wh, d.shutters); } }
    }
    /* sign */
    if (d.sign) { const tw = textW(d.sign) + 6, sx = Math.max(2, Math.min(W - tw - 2, dx - (tw >> 1))), sy = d.signY !== undefined ? d.signY : rH - 5; P(sx, sy, tw, 9, d.signBg || '#2a2440'); P(sx, sy, tw, 1, d.signFg || '#f2c12e'); P(sx, sy + 8, tw, 1, d.signFg || '#f2c12e'); text(g, d.sign, sx + 3, sy + 2, d.signFg || '#f2c12e'); if (d.bulbs) for (let x = sx - 2; x < sx + tw + 2; x += 3) { P(x, sy - 2, 1, 1, '#fff2a0'); P(x, sy + 10, 1, 1, '#fff2a0'); } }
    /* extras */
    if (d.tower) { const tx = (W >> 1) - 11; P(tx, -28, 22, 30 + (rH >> 1), wall); if (d.brick) for (let y = -26; y < rH / 2; y += 4) P(tx, y + 3, 22, 1, wD); P(tx - 2, -30, 26, 4, roof); P(tx + 2, -30, 18, 1, rL); P(tx + 4, -22, 14, 14, '#f8f4e6'); P(tx + 4, -22, 14, 1, wD); P(tx + 10, -18, 1, 4, '#2a2440'); P(tx + 10, -15, 4, 1, '#2a2440'); P(tx + 20, -28, 2, 30 + (rH >> 1), wD); }
    if (d.flags) for (const [fx, col] of d.flags) { P(fx, -10, 1, 11, '#d8d8e0'); P(fx + 1, -10, 7, 5, col); P(fx + 1, -8, 7, 1, '#fff'); }
    if (d.chimney) { P(W - 22, 3, 8, 9, '#a85a48'); P(W - 23, 2, 10, 2, '#7a3e32'); }
    g.setTransform(1, 0, 0, 1, 0, 0); outline(g, c.width, c.height);
    return { c, ox: -1, oy: -(top + 1) };
  }
  function stage(w, h) { // the Amphitheater
    const [c, g] = mk(w + 2, h + 14), P = (x, y, w2, h2, col) => { g.fillStyle = col; g.fillRect(x + 1, y + 13, w2, h2); };
    P(0, 0, w, h, '#6a3fb0'); P(0, 0, w, h - 26, '#7a4cc8'); for (let x = 0; x < w; x += 10) P(x, 0, 5, h - 26, '#8a5cd8'); P(0, h - 28, w, 3, '#f2c12e');
    P(4, h - 25, w - 8, 15, '#2a2038'); P(4, h - 10, w - 8, 10, '#b98a52'); for (let x = 4; x < w - 4; x += 8) P(x, h - 10, 1, 10, '#8a6238');
    for (const x of [8, w - 22]) { P(x, h - 24, 14, 18, '#1c1a26'); P(x + 3, h - 21, 8, 6, '#4a4860'); P(x + 4, h - 13, 6, 5, '#4a4860'); }
    for (let x = 28; x < w - 28; x += 12) { P(x, h - 26, 4, 3, ['#ff6a8a', '#6ad0ff', '#ffe066'][x % 3]); }
    P(-1, -12, 4, h + 12, '#3a3050'); P(w - 3, -12, 4, h + 12, '#3a3050'); P(-1, -12, w + 2, 4, '#3a3050'); for (let x = 6; x < w - 4; x += 14) P(x, -8, 5, 4, '#ffe9a0');
    outline(g, c.width, c.height); return { c, ox: -1, oy: -13 };
  }

  /* ---------- props (outdoor and indoor), 16 px grid ---------- */
  const propCache = {};
  function prop(name, fr = 0) {
    const key = name + fr; if (propCache[key]) return propCache[key];
    if (name === 'skyCastle') {
      const [c, g] = mk(200, 156), im = new Image();
      im.onload = () => { g.imageSmoothingEnabled = true; g.drawImage(im, 0, 0, c.width, c.height); g.imageSmoothingEnabled = false; };
      im.src = 'sky-castle.png?v=3';
      return propCache[key] = c;
    }
    if (name === 'rajtruck' || name === 'empcart') { const [c, g] = mk(name === 'rajtruck' ? 148 : 132, name === 'rajtruck' ? 96 : 160), im = new Image(); im.onload = () => { g.imageSmoothingEnabled = true; g.drawImage(im, 0, 0, c.width, c.height); g.imageSmoothingEnabled = false; }; im.src = name === 'rajtruck' ? 'raj-truck.webp' : 'empanada-cart.webp'; return propCache[key] = c; }
    const size = { skyCastle: [200, 156], zeldaChest: [28, 22], zeldaPot: [18, 20], zeldaSwitch: [24, 18], zeldaThrone: [36, 44], zeldaTorch: [12, 24], fountain: [48, 44], umbrella: [28, 30], bench: [28, 14], gazebo: [48, 52], scope: [14, 22], lamp: [10, 30], ring: [64, 52], stageIn: [112, 40], train: [150, 30], sign: [18, 20], bush: [16, 14], towel: [14, 22], rack: [30, 20], bag: [12, 28], hoop: [22, 34], desk: [30, 24], bigdesk: [64, 26], mgrdesk: [66, 27], bigmgr: [88, 34], shelf: [30, 30], couch: [32, 22], plant: [14, 24], table: [30, 22], piano: [32, 26], drums: [30, 26], amp: [16, 20], mixer: [44, 22], seat: [14, 16], bed: [18, 30], rug: [48, 30], mic: [10, 24], tug: [40, 26], counter: [48, 20], chand: [28, 18], flowers: [16, 12], crate: [16, 16], board: [76, 40], tv: [164, 70], turntables: [58, 28], records: [30, 30], onair: [30, 12], tree: [26, 38], fence: [32, 14], fenceV: [14, 32], atm: [16, 26], llama: [26, 30], portal: [48, 56], cottage: [54, 46], windmill: [36, 56], stall: [40, 30], picnicBlanket: [56, 36], picnicBasket: [18, 20], picnicFood: [26, 16], picnicTable: [72, 44], picnicTree: [56, 74], lanterns: [100, 32], picket: [32, 14], skyPond: [56, 40], cloudHome: [64, 56], skyBalloon: [48, 78], rainbow: [84, 44], chime: [18, 36], skyGarden: [40, 28], skyWell: [36, 36], kite: [22, 40], lookoutDeck: [80, 36], lookoutScope: [36, 48], pineTree: [36, 56], palm: [28, 48], hedge: [40, 18], bridge: [64, 28], haybale: [22, 16], closet: [32, 48], fishShop: [64, 54], deliveryBoard: [22, 28], parcelCrate: [20, 18], missionsBoard: [64, 56], keeperCottage: [56, 44], barrel: [12, 14], eiffelTower: [48, 64], bigBen: [28, 86], londonBridge: [80, 36], colosseum: [96, 60], pantheon: [56, 44], sagrada: [52, 88], pisaTower: [22, 78], brandenburg: [72, 44], dutchWindmill: [44, 70], alpineChalet: [42, 38], observatory: [52, 48], greekTemple: [68, 42], euroStation: [96, 52], euroWaySign: [64, 32], ferrySign: [32, 26], gondola: [30, 16], veniceHouse: [22, 30], whiteHouse: [20, 24], euroCastle: [70, 60], alpineTunnel: [56, 36], euroCloud: [28, 16] }[name] || [16, 16];
    const [c, g] = mk(size[0] + 2, size[1] + 2); g.translate(1, 1);
    const P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const el = (cx, cy, rx, ry, col) => { g.fillStyle = col; for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(1 - y * y / (ry * ry + .01))); g.fillRect(cx - w, cy + y, w * 2, 1); } };
    switch (name) {
      case 'zeldaChest': {
        if (!fr) {
          P(2, 6, 24, 14, '#713f12'); P(2, 6, 24, 3, '#854d0e');
          P(1, 4, 26, 4, '#854d0e'); P(2, 3, 24, 2, '#a16207');
          P(1, 4, 3, 16, '#eab308'); P(24, 4, 3, 16, '#eab308');
          P(12, 4, 4, 4, '#fde047'); P(12, 9, 4, 5, '#eab308');
          P(13, 11, 2, 2, '#713f12');
        } else {
          P(2, 8, 24, 12, '#451a03'); P(2, 8, 24, 2, '#713f12');
          P(1, 1, 26, 6, '#713f12'); P(2, 0, 24, 3, '#a16207');
          P(4, 9, 20, 4, '#fef08a');
          P(8, 6, 2, 2, '#fff'); P(18, 5, 2, 2, '#fde047');
        }
        break;
      }
      case 'zeldaPot': {
        if (!fr) {
          el(9, 11, 7, 7, '#c2410c'); el(9, 10, 6, 6, '#ea580c');
          P(4, 4, 10, 3, '#9a3412'); P(3, 3, 12, 2, '#c2410c');
          P(3, 8, 12, 2, '#0284c7');
          el(7, 8, 2, 3, '#f97316');
        } else {
          P(3, 14, 4, 3, '#9a3412'); P(8, 13, 3, 4, '#c2410c');
          P(12, 15, 4, 2, '#ea580c'); P(6, 16, 5, 2, '#9a3412');
        }
        break;
      }
      case 'zeldaSwitch': {
        P(2, 6, 20, 10, '#334155'); P(3, 5, 18, 2, '#475569');
        if (!fr) {
          P(6, 4, 12, 6, '#0284c7'); P(7, 3, 10, 2, '#38bdf8');
        } else {
          P(6, 7, 12, 3, '#22d3ee'); P(7, 7, 10, 1, '#a5f3fc');
        }
        break;
      }
      case 'zeldaThrone': {
        P(4, 4, 28, 36, '#ca8a04'); P(6, 2, 24, 4, '#eab308'); P(16, 0, 4, 4, '#fde047');
        P(8, 8, 20, 24, '#7c3aed'); P(10, 10, 16, 20, '#6d28d9');
        P(6, 28, 24, 8, '#7c3aed'); P(4, 26, 4, 10, '#eab308'); P(28, 26, 4, 10, '#eab308');
        break;
      }
      case 'zeldaTorch': {
        P(4, 10, 4, 12, '#334155'); P(3, 8, 6, 3, '#475569');
        const f1 = (fr % 2 === 0);
        P(3, f1 ? 3 : 2, 6, 6, '#ea580c'); P(4, f1 ? 1 : 2, 4, 4, '#facc15'); P(5, f1 ? 0 : 1, 2, 2, '#fef08a');
        break;
      }
      case 'fountain': el(24, 28, 23, 14, '#b9b2a6'); el(24, 27, 20, 11, '#5ab8ec'); el(24, 27, 16, 8, '#7cccf4'); P(21, 14, 6, 14, '#cdc7bb'); el(24, 14, 8, 3, '#cdc7bb'); el(24, 13, 6, 2, '#7cccf4'); P(23, 4, 2, 9, '#e9f7ff'); P(fr ? 19 : 17, fr ? 8 : 10, 2, 4, '#e9f7ff'); P(fr ? 27 : 29, fr ? 8 : 10, 2, 4, '#e9f7ff'); P(fr ? 12 : 14, 26, 3, 1, '#e9f7ff'); P(fr ? 33 : 30, 30, 3, 1, '#e9f7ff'); break;
      case 'umbrella': P(13, 12, 2, 18, '#e8e8f0'); el(14, 10, 14, 9, '#f2584a'); for (let i = -1; i <= 1; i++) el(14 + i * 9, 10, 2, 8, '#fff'); el(14, 3, 2, 1, '#fff'); P(0, 16, 28, 4, 'rgba(0,0,0,0)'); g.clearRect(0, 17, 28, 3); P(13, 12, 2, 18, '#e8e8f0'); break;
      case 'towel': P(0, 0, 14, 22, fr ? '#4ac0e0' : '#ffb03a'); for (let y = 2; y < 22; y += 5) P(0, y, 14, 2, '#fff'); break;
      case 'bench': P(0, 2, 28, 5, '#a8743e'); P(0, 0, 28, 2, '#c08a50'); P(0, 7, 28, 1, '#7a5228'); P(2, 8, 2, 6, '#4a4654'); P(24, 8, 2, 6, '#4a4654'); break;
      case 'gazebo': el(24, 40, 22, 10, '#d8cdb4'); for (const x of [4, 42]) P(x, 18, 3, 26, '#f4efe2'); P(16, 14, 3, 24, '#e2dccc'); P(30, 14, 3, 24, '#e2dccc'); for (let i = 0; i < 16; i++) { const w = 4 + i * 1.3; P(24 - w, 2 + i, w * 2, 1, i % 4 === 3 ? '#a8443a' : '#c8584a'); } P(22, 0, 4, 3, '#f2c12e'); P(1, 18, 46, 2, '#8a2e2a'); break;
      case 'scope': P(6, 8, 2, 14, '#5a5866'); P(2, 20, 10, 2, '#5a5866'); P(1, 2, 12, 6, '#d8a83a'); P(11, 1, 3, 8, '#8a6a1e'); P(0, 3, 2, 4, '#2a2a34'); break;
      case 'lamp': P(4, 8, 2, 20, '#3a3848'); P(2, 27, 6, 3, '#3a3848'); P(1, 1, 8, 8, '#fff2a8'); P(1, 0, 8, 2, '#3a3848'); P(3, 3, 3, 3, '#ffffff'); break;
      case 'fence': for (const fx of [1, 15, 29]) { P(fx, 1, 3, 13, '#8a6238'); P(fx, 1, 3, 2, '#6a4a2a'); } P(0, 4, 32, 3, '#b98a52'); P(0, 4, 32, 1, '#d8aa6e'); P(0, 9, 32, 3, '#b98a52'); P(0, 9, 32, 1, '#d8aa6e'); break;
      case 'fenceV': for (const fy of [1, 15, 29]) { P(1, fy, 13, 3, '#8a6238'); P(1, fy, 2, 3, '#6a4a2a'); } P(4, 0, 3, 32, '#b98a52'); P(4, 0, 1, 32, '#d8aa6e'); P(9, 0, 3, 32, '#b98a52'); P(9, 0, 1, 32, '#d8aa6e'); break;
      case 'sign': P(8, 8, 2, 12, '#7a5228'); P(0, 0, 18, 10, '#c9a26a'); P(0, 0, 18, 1, '#e8c890'); P(3, 3, 12, 1, '#5a3a1e'); P(3, 6, 8, 1, '#5a3a1e'); break;
      case 'bush': el(8, 8, 8, 6, '#3d8c32'); el(7, 6, 6, 4, '#58b040'); P(4, 4, 2, 1, '#8bd662'); if (fr) { P(10, 6, 2, 2, '#ff9ec4'); P(4, 8, 2, 2, '#ff9ec4'); } break;
      case 'flowers': for (let i = 0; i < 5; i++) { const x = 1 + i * 3, y = 2 + (i % 2) * 4; P(x, y + 2, 1, 5, '#3d8c32'); P(x - 1, y, 3, 3, ['#ff6a8a', '#ffe066', '#ffffff', '#c8b6ff', '#ff9a3a'][i]); } break;
      case 'crate': P(0, 0, 16, 16, '#b98a52'); P(0, 0, 16, 2, '#8a6238'); P(0, 14, 16, 2, '#8a6238'); P(0, 0, 2, 16, '#8a6238'); P(14, 0, 2, 16, '#8a6238'); for (let i = 2; i < 14; i++) P(i, i, 1, 1, '#8a6238'); break;
      case 'train': { P(0, 26, 150, 2, '#3a3440'); for (const [x, col] of [[2, '#c8384a'], [52, '#2f6fe0'], [102, '#2f9a7a']]) { P(x, 6, 46, 20, col); P(x, 6, 46, 3, tone(col, .25)); P(x, 22, 46, 4, tone(col, -.3)); for (let i = 0; i < 4; i++) { P(x + 4 + i * 10, 11, 7, 7, '#bfe6f4'); P(x + 4 + i * 10, 11, 7, 2, '#fff'); } P(x + 6, 24, 8, 6, '#22202a'); P(x + 32, 24, 8, 6, '#22202a'); P(x + 2, 15, 42, 1, '#f2c12e'); } P(100, 0, 8, 6, '#3a3440'); P(98, 0, 12, 2, '#3a3440'); break; }

      case 'portal': {
        const on = fr > 0, glow = on && (fr === 2);
        const stone = on ? '#c4c0b6' : '#8a8680', dark = on ? '#8a8678' : '#5a564e', lite = on ? '#ece8dc' : '#a8a49a';
        /* upright stone ring, like a little gateway */
        el(24, 28, 20, 24, dark); el(24, 28, 18, 22, stone); el(24, 28, 14, 18, dark); el(24, 28, 12, 16, on ? (glow ? '#d8f0ff' : '#7ab8e8') : '#3a4254');
        el(24, 28, 8, 11, on ? (glow ? '#fff' : '#b8e4ff') : '#2a3040');
        for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + i / 12 * Math.PI * 2, x = 24 + Math.cos(a) * 18, y = 28 + Math.sin(a) * 22; P(x - 2, y - 2, 4, 4, i % 2 ? stone : lite); P(x - 1, y - 1, 2, 1, lite); }
        P(4, 48, 8, 8, dark); P(36, 48, 8, 8, dark); P(5, 49, 6, 6, stone); P(37, 49, 6, 6, stone);
        if (on) { P(22, 4, 4, 6, glow ? '#fff6c8' : '#ffe9a0'); el(24, 6, glow ? 6 : 4, 2, '#ffd23f'); P(glow ? 10 : 12, 16, 2, 3, '#fff'); P(glow ? 36 : 34, 18, 2, 3, '#fff'); P(22, 26, 4, 4, glow ? '#fff' : '#e8f6ff'); }
        else { P(22, 14, 4, 8, '#4a5060'); P(23, 18, 2, 8, '#6a7080'); }
        P(10, 54, 28, 2, '#3a3630');
        break; }
      case 'cottage': {
        P(4, 22, 46, 20, '#f4ecd8'); P(4, 22, 46, 2, '#fff6e8'); P(4, 40, 46, 2, '#d8c8a8');
        P(0, 14, 54, 10, '#3f7fd0'); P(2, 8, 50, 8, '#4a8ee0'); P(8, 2, 38, 8, '#3f7fd0'); P(18, 0, 6, 6, '#c8d0d8'); P(19, 0, 4, 8, '#a0a8b0');
        P(22, 30, 10, 12, '#8a5a34'); P(24, 32, 6, 8, '#5a3a20'); P(28, 36, 2, 2, '#ffd23f');
        P(8, 28, 8, 8, '#bfe6f4'); P(9, 29, 6, 3, '#fff'); P(38, 28, 8, 8, '#bfe6f4'); P(39, 29, 6, 3, '#fff');
        P(4, 22, 2, 20, '#e8dcc0'); P(48, 22, 2, 20, '#d0c4a4');
        break; }
      case 'windmill': {
        P(12, 22, 12, 30, '#c8c2b0'); P(12, 22, 12, 2, '#e0dcd0'); P(12, 50, 12, 2, '#8a8678'); P(14, 26, 8, 8, '#bfe6f4'); P(15, 27, 6, 3, '#fff');
        P(10, 18, 16, 6, '#8a5a34'); P(12, 16, 12, 4, '#a06a3c');
        const cx = 18, cy = 20, rot = fr ? 0.4 : 0;
        for (let i = 0; i < 4; i++) { const a = rot + i * Math.PI / 2, dx = Math.cos(a), dy = Math.sin(a); for (let k = 2; k < 16; k++) { const x = cx + dx * k, y = cy + dy * k; P(x - 1, y - 1, k < 5 ? 3 : 5, 2, k % 3 ? '#f4f0e4' : '#d8d0c0'); } }
        P(16, 18, 4, 4, '#5a3a20');
        break; }
      case 'stall': {
        P(0, 18, 40, 8, '#b98a52'); P(0, 18, 40, 2, '#d8aa6e'); P(2, 26, 3, 4, '#8a6238'); P(35, 26, 3, 4, '#8a6238');
        P(1, 6, 38, 12, fr ? '#f2c12e' : '#3f7fd0'); P(1, 6, 38, 2, '#fff'); P(0, 4, 2, 16, '#c9a26a'); P(38, 4, 2, 16, '#c9a26a');
        P(4, 14, 6, 5, '#c8384a'); P(12, 13, 6, 6, '#f2c12e'); P(20, 14, 6, 5, '#58b040'); P(28, 13, 6, 6, '#e0604f');
        break; }
      case 'fishShop': {
        /* wooden fish shop with a blue-and-white awning and a fish sign */
        P(4, 22, 56, 28, '#c9a26a'); P(4, 22, 56, 2, '#e0bc86'); P(4, 48, 56, 2, '#8a6238');
        P(4, 22, 2, 28, '#b98a52'); P(58, 22, 2, 28, '#8a6238');
        /* awning */
        P(2, 10, 60, 12, '#3f7fd0'); P(2, 10, 60, 2, '#fff8f0');
        for (let x = 2; x < 62; x += 8) P(x, 10, 4, 12, '#fff8f0');
        P(2, 10, 60, 2, '#3f7fd0');
        /* posts */
        P(2, 10, 3, 24, '#c9a26a'); P(59, 10, 3, 24, '#c9a26a');
        /* door + window */
        P(26, 34, 12, 16, '#8a5a34'); P(28, 36, 8, 8, '#5a3a20');
        P(8, 28, 12, 10, '#bfe6f4'); P(9, 29, 10, 3, '#fff'); P(44, 28, 12, 10, '#bfe6f4'); P(45, 29, 10, 3, '#fff');
        /* hanging FISH sign */
        P(20, 0, 24, 11, '#c9a26a'); P(20, 0, 24, 1, '#e0bc86'); P(30, 11, 2, 3, '#8a6238');
        P(22, 2, 20, 7, '#3f7fd0');
        text(g, 'FISH', 25, 3, '#fff8f0');
        break; }
      case 'deliveryBoard': {
        P(9, 16, 4, 12, '#7a5228');
        P(1, 0, 20, 18, '#c9a26a'); P(1, 0, 20, 2, '#e0bc86'); P(1, 16, 20, 2, '#8a6238');
        P(1, 0, 2, 18, '#8a6238'); P(19, 0, 2, 18, '#8a6238');
        /* parcel poster */
        P(5, 4, 12, 10, '#efe4c8'); P(7, 6, 8, 6, '#c48a3a'); P(7, 6, 8, 2, '#e0b060'); P(10, 6, 2, 6, '#8a5a20');
        break; }
      case 'parcelCrate': {
        /* Small dock crate: parcel pickup, no building. */
        P(1, 6, 18, 12, '#c9a26a'); P(1, 6, 18, 2, '#e0bc86'); P(1, 16, 18, 2, '#8a6238');
        P(1, 6, 2, 12, '#8a6238'); P(17, 6, 2, 12, '#8a6238');
        P(1, 11, 18, 1, '#8a6238');
        P(3, 8, 1, 8, '#d8b078'); P(16, 8, 1, 8, '#8a6238');
        /* yellow pickup tag */
        P(14, 8, 5, 4, '#ffd23f'); P(14, 8, 5, 1, '#ffe98a'); P(16, 9, 1, 2, '#8a5a20');
        break; }
      case 'missionsBoard': {
        /* Big freestanding missions board: two posts, wooden frame, MISSIONS header, flyers. */
        P(10, 40, 6, 16, '#7a5228'); P(48, 40, 6, 16, '#6a4220');
        P(10, 40, 6, 2, '#8a6238'); P(48, 40, 6, 2, '#8a6238');
        P(0, 0, 64, 42, '#8a5a34');
        P(0, 0, 64, 2, '#c9a26a'); P(0, 40, 64, 2, '#6a4226');
        P(0, 0, 2, 42, '#6a4226'); P(62, 0, 2, 42, '#6a4226');
        P(3, 3, 58, 36, '#b98a52'); P(3, 3, 58, 2, '#d8aa6e');
        /* header bar */
        P(5, 5, 54, 10, '#6a4226'); P(5, 5, 54, 2, '#8a6238');
        text(g, 'MISSIONS', 16, 7, '#fff8f0');
        /* parcel flyer */
        P(6, 17, 24, 20, '#efe4c8'); P(6, 17, 24, 2, '#fff6e0'); P(6, 35, 24, 2, '#d8c8a0');
        P(11, 21, 14, 10, '#c48a3a'); P(11, 21, 14, 3, '#e0b060'); P(17, 21, 3, 10, '#8a5a20');
        /* lined notice */
        P(34, 17, 24, 20, '#f6f3ea'); P(34, 17, 24, 2, '#fff'); P(34, 35, 24, 2, '#d8d0c0');
        P(37, 22, 18, 1, '#8a7a62'); P(37, 26, 16, 1, '#8a7a62'); P(37, 30, 14, 1, '#8a7a62');
        P(8, 16, 3, 3, '#c8384a'); P(36, 16, 3, 3, '#2f6fe0');
        break; }
      case 'keeperCottage': {
        P(4, 20, 48, 22, '#f4ecd8'); P(4, 20, 48, 2, '#fff6e8'); P(4, 40, 48, 2, '#d8c8a8');
        P(0, 12, 56, 10, '#c8384a'); P(2, 6, 52, 8, '#e04850'); P(10, 2, 36, 8, '#c8384a');
        P(24, 0, 8, 6, '#8a5a34'); P(26, 0, 4, 8, '#5a3a20'); /* chimney */
        P(22, 28, 10, 14, '#8a5a34'); P(24, 30, 6, 8, '#5a3a20'); P(28, 34, 2, 2, '#ffd23f');
        P(8, 26, 8, 8, '#bfe6f4'); P(9, 27, 6, 3, '#fff'); P(40, 26, 8, 8, '#bfe6f4'); P(41, 27, 6, 3, '#fff');
        break; }
      case 'barrel': {
        P(1, 2, 10, 11, '#b98a52'); P(1, 2, 10, 2, '#d8aa6e'); P(1, 11, 10, 2, '#8a6238');
        P(0, 4, 12, 2, '#8a6238'); P(0, 8, 12, 2, '#8a6238');
        P(1, 2, 1, 11, '#8a6238'); P(10, 2, 1, 11, '#8a6238');
        break; }
                  case 'eiffelTower': {
        /* Chunky 48x64 tower: wide legs, two decks, flag — readable at 3x. */
        const ir = '#4a453e', lt = '#8a8276', dk = '#2e2a26', pl = '#6a6258';
        P(4, 60, 40, 4, '#6a5a48'); P(6, 58, 36, 3, '#8a7a62');
        // legs
        for (let i = 0; i < 16; i++) {
          const t = i / 15, ins = 4 + t * 10;
          P(ins, 42 + i, 5, 1, ir); P(43 - ins - 5, 42 + i, 5, 1, ir);
          if (i % 3 === 0) P(ins + 5, 42 + i, 38 - 2 * ins - 10, 1, lt);
        }
        // arch between legs
        P(16, 52, 16, 2, ir);
        // first deck
        P(8, 39, 32, 4, pl); P(7, 40, 34, 2, dk); P(10, 39, 28, 1, lt);
        // mid shaft
        for (let i = 0; i < 14; i++) {
          const t = i / 13, ins = 16 + t * 3;
          P(ins, 25 + i, 4, 1, ir); P(47 - ins - 4, 25 + i, 4, 1, ir);
          if (i % 2 === 0) P(ins + 4, 25 + i, 47 - 2 * ins - 8, 1, lt);
        }
        // second deck
        P(16, 22, 16, 4, pl); P(15, 23, 18, 2, dk);
        // top shaft
        for (let i = 0; i < 10; i++) {
          P(20, 12 + i, 3, 1, ir); P(25, 12 + i, 3, 1, ir);
          if (i % 2 === 0) P(23, 12 + i, 2, 1, lt);
        }
        P(19, 10, 10, 3, pl);
        // spire + flag
        P(22, 2, 4, 9, ir); P(26, 1, 3, 7, '#2c4a9a'); P(29, 1, 3, 7, '#f2f2f2'); P(32, 1, 3, 7, '#c8384a');
        P(23, 0, 2, 3, dk);
        break; }
case 'bigBen': {
        P(6, 50, 16, 36, '#c9b48a'); P(6, 50, 16, 2, '#e0d0a8'); P(6, 84, 16, 2, '#8a7a58');
        P(8, 18, 12, 34, '#b8a070'); P(8, 18, 12, 2, '#d0c090');
        P(10, 4, 8, 16, '#9a8860'); P(12, 0, 4, 8, '#7a6848');
        P(10, 22, 8, 8, '#efe4c8'); P(13, 25, 2, 2, '#231a2e'); /* clock */
        P(9, 22, 10, 1, '#c8384a'); P(9, 30, 10, 1, '#c8384a');
        P(11, 54, 6, 10, '#5a3a20'); P(12, 56, 4, 6, '#3a2414');
        break; }
      case 'londonBridge': {
        P(0, 24, 80, 8, '#8a7a62'); P(0, 22, 80, 3, '#c9b48a');
        P(8, 8, 8, 18, '#a09070'); P(32, 4, 8, 22, '#a09070'); P(56, 8, 8, 18, '#a09070');
        P(8, 8, 8, 2, '#c9b48a'); P(32, 4, 8, 2, '#c9b48a'); P(56, 8, 8, 2, '#c9b48a');
        P(16, 14, 16, 2, '#6a5a48'); P(40, 14, 16, 2, '#6a5a48');
        P(0, 28, 80, 2, '#6a5a48');
        /* towers */
        P(10, 0, 4, 8, '#8a7a62'); P(34, 0, 4, 6, '#8a7a62'); P(58, 0, 4, 8, '#8a7a62');
        break; }
      case 'colosseum': {
        /* Oval arena, three arched tiers, dark interior. */
        const oval = (cx, cy, rx, ry, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill(); };
        oval(48, 36, 46, 24, '#b89870');
        oval(48, 34, 44, 22, '#d4b892');
        oval(48, 34, 30, 14, '#6a4a32');
        oval(48, 34, 24, 10, '#3a2a1e');
        for (let t = 0; t < 3; t++) {
          const rr = 42 - t * 6, rh = 21 - t * 3;
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2;
            const x = 48 + Math.cos(a) * rr - 2, y = 34 + Math.sin(a) * rh - 3;
            if (y < 18) continue;
            P(x, y, 4, 5, '#5a3a24'); P(x + 1, y + 1, 2, 3, '#2a1a12');
          }
        }
        P(40, 44, 16, 10, '#5a3a24'); P(43, 46, 10, 8, '#2a1a12');
        break; }
      case 'pantheon': {
        P(4, 20, 48, 24, '#d8c8a8'); P(4, 20, 48, 2, '#eee4c8');
        P(8, 8, 40, 14, '#c9b48a');
        /* dome */
        g.fillStyle = '#c0b49a'; g.beginPath(); g.ellipse(28, 12, 20, 10, 0, 3.14, 6.3); g.fill();
        P(26, 2, 4, 4, '#8a7a62'); /* oculus */
        for (let i = 0; i < 6; i++) { P(8 + i * 7, 22, 4, 14, '#efe4c8'); P(9 + i * 7, 24, 2, 10, '#3a2a1e'); }
        P(22, 30, 12, 14, '#5a3a20');
        break; }
      case 'sagrada': {
        P(8, 50, 36, 38, '#e8d8b8'); P(8, 50, 36, 3, '#fff6e0');
        P(6, 20, 10, 40, '#d8c49a'); P(21, 8, 10, 52, '#d8c49a'); P(36, 20, 10, 40, '#d8c49a');
        P(8, 14, 6, 10, '#c9b48a'); P(23, 0, 6, 12, '#c9b48a'); P(38, 14, 6, 10, '#c9b48a');
        P(24, 0, 4, 6, '#c8384a');
        for (let i = 0; i < 4; i++) { P(12, 54 + i * 8, 6, 6, '#8fd0f6'); P(22, 54 + i * 8, 8, 6, '#8fd0f6'); P(34, 54 + i * 8, 6, 6, '#8fd0f6'); }
        P(22, 70, 8, 18, '#6a4a28');
        break; }
      case 'pisaTower': {
        P(4, 70, 14, 8, '#c9b48a');
        g.save(); g.translate(11, 70); g.rotate(-0.18);
        for (let i = 0; i < 6; i++) { g.fillStyle = i & 1 ? '#e8d8b8' : '#d4c09a'; g.fillRect(-7, -12 - i * 10, 14, 10); g.fillStyle = '#efe4c8'; for (let a = 0; a < 4; a++) g.fillRect(-5 + a * 3, -10 - i * 10, 2, 5); }
        g.fillStyle = '#c9b48a'; g.fillRect(-5, -74, 10, 8);
        g.restore();
        break; }
      case 'brandenburg': {
        P(0, 28, 72, 16, '#d8c8a8'); P(0, 28, 72, 2, '#eee4c8');
        for (let i = 0; i < 6; i++) { P(4 + i * 12, 8, 6, 22, '#c9b48a'); P(5 + i * 12, 10, 4, 16, '#efe4c8'); }
        P(2, 4, 68, 8, '#c9b48a'); P(2, 4, 68, 2, '#eee4c8');
        P(28, 0, 16, 6, '#b8a070'); P(32, 0, 8, 8, '#8a7a4a'); /* quadriga hint */
        P(30, 36, 12, 8, '#5a3a20');
        break; }
      case 'dutchWindmill': {
        P(14, 38, 16, 28, '#c9a26a'); P(14, 38, 16, 2, '#e0c080'); P(14, 62, 16, 4, '#8a6238');
        P(16, 22, 12, 18, '#d8b070'); P(18, 8, 8, 16, '#b88a48');
        P(20, 4, 4, 8, '#8a6238');
        P(20, 44, 5, 10, '#5a3a20'); P(16, 28, 4, 4, '#8fd0f6'); P(24, 28, 4, 4, '#8fd0f6');
        /* sails, two frames */
        const on = fr & 1;
        g.save(); g.translate(22, 18); g.rotate(on ? 0.4 : 0);
        for (let i = 0; i < 4; i++) { g.rotate(1.57); g.fillStyle = '#efe4c8'; g.fillRect(0, -3, 26, 6); g.fillStyle = '#c9a26a'; g.fillRect(2, -2, 22, 1); }
        g.restore();
        break; }
      case 'alpineChalet': {
        P(4, 18, 34, 20, '#c9a26a'); P(4, 18, 34, 2, '#e0c080'); P(4, 34, 34, 4, '#8a6238');
        P(0, 10, 42, 10, '#8a3030'); P(6, 4, 30, 10, '#c8384a'); P(16, 0, 10, 8, '#8a3030');
        P(18, 24, 8, 14, '#5a3a20'); P(8, 22, 6, 6, '#8fd0f6'); P(28, 22, 6, 6, '#8fd0f6');
        P(8, 22, 6, 2, '#fff'); P(28, 22, 6, 2, '#fff');
        break; }
      case 'observatory': {
        P(8, 24, 36, 24, '#7a7e92'); P(8, 24, 36, 2, '#9aa0b4'); P(8, 44, 36, 4, '#5a5e72');
        g.fillStyle = '#c8d0e0'; g.beginPath(); g.ellipse(26, 20, 18, 14, 0, 3.14, 6.3); g.fill();
        P(22, 4, 8, 10, '#9aa0b4'); P(24, 0, 4, 12, '#5a5e72'); /* slit + scope */
        P(20, 32, 8, 12, '#3a3e52');
        P(12, 28, 6, 6, '#bfe6f4'); P(30, 28, 6, 6, '#bfe6f4');
        break; }
      case 'greekTemple': {
        P(2, 28, 64, 14, '#efe4c8'); P(2, 28, 64, 2, '#fff8e8');
        for (let i = 0; i < 7; i++) { P(6 + i * 8, 12, 5, 18, '#efe4c8'); P(7 + i * 8, 14, 3, 14, '#d8d0b8'); }
        P(0, 8, 68, 6, '#e8dcc0'); P(4, 2, 60, 8, '#efe4c8'); /* pediment */
        P(8, 4, 52, 4, '#d8ccb0');
        P(28, 32, 12, 10, '#c9b48a');
        break; }
      case 'euroStation': {
        P(4, 20, 88, 32, '#d8c8a8'); P(4, 20, 88, 3, '#eee4c8'); P(4, 48, 88, 4, '#8a6a48');
        P(0, 12, 96, 10, '#c8384a'); P(8, 6, 80, 10, '#e04850'); P(36, 0, 24, 10, '#8a3030');
        P(10, 26, 18, 14, '#8fd0f6'); P(40, 26, 16, 22, '#5a3a20'); P(68, 26, 18, 14, '#8fd0f6');
        P(44, 32, 8, 16, '#3a2414');
        P(2, 16, 92, 3, '#ffd23f'); /* awning */
        text(g, 'EUROVILLE', 22, 8, '#fff8f0');
        break; }
      case 'ferrySign': {
        P(14, 14, 4, 12, '#7a5228');
        P(0, 0, 32, 16, '#c9a26a'); P(0, 0, 32, 2, '#e8c890'); P(0, 14, 32, 2, '#8a6238');
        P(0, 0, 2, 16, '#8a6238'); P(30, 0, 2, 16, '#8a6238');
        text(g, 'FERRY', 6, 2, '#5a3a1e');
        text(g, 'FREE', 8, 8, '#2f6fe0');
        /* tiny hull under the board */
        P(8, 22, 16, 3, '#3f7fbf'); P(10, 21, 12, 2, '#f4f6f8'); P(22, 22, 3, 2, '#c8384a');
        break; }
      case 'euroWaySign': {
        P(30, 14, 4, 18, '#7a5228');
        P(0, 0, 64, 18, '#c9a26a'); P(0, 0, 64, 2, '#e8c890'); P(0, 16, 64, 2, '#8a6238');
        P(0, 0, 2, 18, '#8a6238'); P(62, 0, 2, 18, '#8a6238');
        text(g, 'EUROVILLE', 6, 3, '#5a3a1e');
        text(g, 'THIS WAY', 10, 9, '#5a3a1e');
        /* arrow */
        P(52, 8, 8, 2, '#c8384a'); P(58, 6, 4, 6, '#c8384a');
        break; }
      case 'gondola': {
        P(2, 8, 26, 6, '#231a2e'); P(0, 10, 30, 4, '#12141c');
        P(4, 6, 22, 4, ['#c8384a', '#2f6fe0', '#3f9a4a', '#8a5ad8'][fr & 3]);
        P(14, 0, 2, 10, '#5a3a20'); /* oar */
        P(16, 0, 8, 2, '#c9a26a');
        break; }
      case 'veniceHouse': {
        const wall = ['#e0604f', '#f2b93b', '#2f9a7a', '#8a5ad8', '#d9506a', '#2f6fe0'][fr % 6];
        P(2, 8, 18, 22, wall); P(2, 8, 18, 2, '#fff6e8'); P(2, 26, 18, 4, '#8a6238');
        P(0, 4, 22, 6, '#7a3a28'); P(6, 0, 10, 6, '#8a4a30');
        P(6, 14, 5, 6, '#8fd0f6'); P(13, 14, 5, 6, '#8fd0f6');
        P(8, 22, 6, 8, '#5a3a20');
        break; }
      case 'whiteHouse': {
        P(2, 8, 16, 16, '#f4f0e4'); P(2, 8, 16, 2, '#fff'); P(2, 20, 16, 4, '#d8d0c0');
        P(0, 4, 20, 6, '#c0b8a0'); P(6, 0, 8, 6, '#d0c8b0');
        P(4, 12, 4, 4, '#8fd0f6'); P(12, 12, 4, 4, '#8fd0f6');
        P(8, 16, 4, 8, '#c9a26a');
        break; }
      case 'euroCastle': {
        P(8, 24, 54, 36, '#c8c2cc'); P(8, 24, 54, 3, '#e0dce4'); P(8, 56, 54, 4, '#8a8490');
        P(4, 8, 14, 28, '#b8b2bc'); P(26, 0, 18, 28, '#b8b2bc'); P(52, 8, 14, 28, '#b8b2bc');
        P(6, 4, 10, 8, '#8a8490'); P(28, 0, 14, 6, '#8a8490'); P(54, 4, 10, 8, '#8a8490');
        P(8, 4, 6, 4, '#c8384a'); P(32, 0, 6, 4, '#c8384a'); P(56, 4, 6, 4, '#c8384a');
        P(14, 32, 8, 8, '#8fd0f6'); P(32, 28, 8, 8, '#8fd0f6'); P(48, 32, 8, 8, '#8fd0f6');
        P(30, 40, 12, 16, '#5a3a20');
        break; }
      case 'alpineTunnel': {
        P(0, 8, 56, 28, '#8f8c98'); P(0, 8, 56, 3, '#c5c2cc');
        P(8, 14, 40, 22, '#4a4850');
        g.fillStyle = '#231a2e'; g.beginPath(); g.ellipse(28, 30, 16, 14, 0, 3.14, 6.3); g.fill();
        P(10, 30, 36, 6, '#dfc58c'); /* path through */
        P(0, 4, 8, 8, '#6b6874'); P(48, 4, 8, 8, '#6b6874');
        break; }
      case 'euroCloud': {
        g.fillStyle = 'rgba(255,255,255,.92)';
        g.beginPath(); g.ellipse(14, 10, 12, 6, 0, 0, 7); g.fill();
        g.beginPath(); g.ellipse(8, 10, 7, 5, 0, 0, 7); g.fill();
        g.beginPath(); g.ellipse(20, 9, 8, 6, 0, 0, 7); g.fill();
        break; }
      case 'picnicBlanket': {
        const base = ['#c8384a', '#2f6fe0', '#f2c12e', '#3f9a4a'][fr & 3], lite = '#fff8f0';
        g.save(); g.beginPath(); g.ellipse(28, 19, 27, 16, 0, 0, 7); g.clip();
        P(0, 0, 56, 36, base);
        for (let y = 0; y < 36; y += 6) for (let x = 0; x < 56; x += 6) if (((x + y) / 6 | 0) % 2) P(x, y, 6, 6, lite);
        g.restore();
        break; }
      case 'picnicBasket': {
        P(2, 9, 14, 10, '#c9a26a'); P(2, 9, 14, 2, '#8a6238'); P(2, 17, 14, 2, '#8a6238');
        for (let y = 11; y < 17; y += 2) P(3, y, 12, 1, '#a8743e');
        P(4, 3, 2, 7, '#8a6238'); P(12, 3, 2, 7, '#8a6238'); P(4, 2, 10, 2, '#8a6238');
        P(5, 10, 8, 4, fr ? '#2f6fe0' : '#c8384a'); P(6, 11, 6, 1, '#fff8f0');
        break; }
      case 'picnicFood': {
        if (fr === 1) {
          el(13, 10, 12, 6, '#e8e0d0'); el(13, 9, 10, 5, '#f8f4ea');
          P(6, 7, 5, 5, '#c8384a'); P(7, 6, 3, 2, '#8a2e2a');
          P(14, 7, 7, 3, '#f2c12e'); P(20, 8, 2, 4, '#f2c12e');
          P(11, 10, 2, 2, '#7a3ad0'); P(13, 11, 2, 2, '#58b040'); P(15, 10, 2, 2, '#7a3ad0');
        } else if (fr === 2) {
          P(4, 4, 5, 10, '#3f7fd0'); P(4, 3, 5, 2, '#2f6fe0'); P(5, 2, 3, 2, '#d8aa6e');
          P(11, 8, 5, 6, '#fff8f0'); P(11, 7, 5, 2, '#c8384a'); P(12, 10, 3, 2, '#e8483c');
          P(18, 8, 5, 6, '#fff8f0'); P(18, 7, 5, 2, '#2f9a7a'); P(19, 10, 3, 2, '#58b040');
        } else {
          el(13, 10, 12, 6, '#e8e0d0'); el(13, 9, 10, 5, '#f8f4ea');
          P(5, 7, 8, 5, '#ecd8a6'); P(5, 7, 8, 2, '#d8c08a'); P(6, 8, 6, 2, '#58b040'); P(7, 9, 5, 1, '#c8384a');
          P(15, 6, 8, 6, '#ecd8a6'); P(15, 6, 8, 2, '#d8c08a'); P(16, 8, 6, 2, '#58b040'); P(17, 9, 4, 1, '#e0604f');
        }
        break; }
      case 'picnicTable': {
        P(4, 6, 64, 5, '#c08a50'); P(4, 11, 64, 3, '#a8743e'); P(8, 14, 2, 5, '#5a4654'); P(62, 14, 2, 5, '#5a4654');
        P(8, 12, 56, 16, '#b98a52'); P(8, 12, 56, 3, '#d8aa6e'); P(8, 26, 56, 2, '#8a6238');
        P(12, 28, 4, 10, '#8a6238'); P(56, 28, 4, 10, '#8a6238'); P(13, 28, 2, 10, '#a8743e'); P(57, 28, 2, 10, '#a8743e');
        el(22, 20, 6, 3, '#f8f4ea'); P(19, 18, 5, 3, '#c8384a'); P(25, 18, 4, 3, '#58b040');
        el(40, 20, 6, 3, '#f8f4ea'); P(37, 18, 6, 3, '#ecd8a6'); P(38, 17, 4, 2, '#d8c08a');
        P(50, 14, 6, 8, '#3f7fd0'); P(51, 13, 4, 2, '#d8aa6e');
        P(4, 28, 64, 5, '#c08a50'); P(4, 33, 64, 3, '#a8743e'); P(8, 36, 2, 7, '#4a4654'); P(62, 36, 2, 7, '#4a4654');
        break; }
      case 'picnicTree': {
        P(24, 50, 8, 22, '#7a4e2c'); P(26, 50, 3, 22, '#5a3a22'); P(20, 70, 16, 3, '#5a3a22');
        const cols = fr ? ['#58b040', '#7cd058', '#3d8c32'] : ['#4ea648', '#70c860', '#34823a'];
        const blob = (cx, cy, rad, col) => { g.fillStyle = col; for (let y = -rad; y <= rad; y++) { const w = Math.round(Math.sqrt(rad * rad - y * y)); g.fillRect(cx - w, cy + y, w * 2, 1); } };
        blob(28, 30, 22, cols[2]); blob(12, 34, 14, cols[2]); blob(44, 34, 14, cols[2]);
        blob(28, 26, 20, cols[0]); blob(12, 30, 12, cols[0]); blob(44, 30, 12, cols[0]);
        blob(22, 16, 10, cols[1]); blob(36, 18, 8, cols[1]); blob(14, 24, 5, cols[1]);
        if (fr) { P(18, 32, 3, 3, '#e8483c'); P(34, 28, 3, 3, '#e8483c'); P(40, 36, 3, 3, '#e8483c'); P(22, 40, 2, 2, '#e8483c'); }
        break; }
      case 'lanterns': {
        P(2, 7, 96, 2, '#5a3a22'); P(2, 7, 96, 1, '#8a6238');
        const cols = ['#c8384a', '#f2c12e', '#3f7fd0', '#e0604f', '#58b040', '#fff2a8'];
        for (let i = 0; i < 6; i++) {
          const x = 6 + i * 15, glow = fr ? 1 : 0;
          P(x + 4, 9, 2, 4, '#5a3a22');
          el(x + 5, 18, 6, 7, cols[i]);
          P(x, 14, 10, 2, cols[i]);
          P(x + 2, 16, 3, 2, glow ? '#fff' : '#ffe9a0');
          if (glow) el(x + 5, 18, 3, 3, 'rgba(255,255,220,.45)');
        }
        break; }
      case 'picket': {
        for (const fx of [1, 9, 17, 25]) { P(fx, 2, 3, 11, '#f4f0e8'); P(fx, 1, 3, 2, '#ffffff'); P(fx + 1, 0, 1, 2, '#ffffff'); }
        P(0, 4, 32, 2, '#ffffff'); P(0, 9, 32, 2, '#f4f0e8');
        break; }
      case 'skyPond': {
        el(28, 22, 26, 16, '#2f8ec8'); el(28, 21, 23, 14, '#4aaee0'); el(28, 19, 18, 11, '#6ec8f0'); el(22, 16, 8, 4, '#dff4ff');
        el(16, 18, 7, 3, '#3d8c32'); el(16, 17, 5, 2, '#58b040'); P(17, 16, 2, 2, '#3d8c32');
        el(36, 24, 8, 3, '#3d8c32'); el(37, 23, 5, 2, '#58b040'); P(38, 22, 2, 2, '#c8384a');
        el(26, 26, 5, 2, '#3d8c32');
        break; }
      case 'cloudHome': {
        const blob = (cx, cy, rx, ry, col) => { g.fillStyle = col; for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(1 - y * y / (ry * ry + .01))); g.fillRect(cx - w, cy + y, w * 2, 1); } };
        blob(32, 36, 30, 16, '#e8f0f8'); blob(32, 34, 28, 14, '#ffffff'); blob(14, 30, 14, 12, '#ffffff'); blob(50, 30, 14, 12, '#ffffff'); blob(32, 22, 18, 12, '#ffffff'); blob(32, 20, 12, 8, '#f8fbff');
        P(26, 36, 12, 16, '#8fd0f6'); P(26, 36, 12, 2, '#bfe6f4'); P(30, 42, 3, 3, '#fff6c8');
        el(18, 32, 4, 4, '#bfe6f4'); el(46, 32, 4, 4, '#bfe6f4'); P(17, 31, 3, 2, '#fff'); P(45, 31, 3, 2, '#fff');
        P(44, 10, 5, 10, '#d8e8f4'); el(46, 8, 5, 4, '#ffffff'); el(48, 6, 3, 2, '#e8f4ff');
        break; }
      case 'skyBalloon': {
        el(24, 28, 22, 26, '#e84848');
        for (let i = 0; i < 6; i++) { const y = 8 + i * 8; g.save(); g.beginPath(); g.ellipse(24, 28, 22, 26, 0, 0, 7); g.clip(); P(2, y, 44, 4, i % 2 ? '#fff' : '#e84848'); g.restore(); }
        P(22, 52, 2, 10, '#8a6238'); P(26, 52, 2, 10, '#8a6238'); P(16, 52, 2, 8, '#8a6238'); P(30, 52, 2, 8, '#8a6238');
        P(14, 62, 20, 12, '#c9a26a'); P(14, 62, 20, 2, '#e8c890'); P(14, 72, 20, 2, '#8a6238'); P(16, 65, 5, 4, '#f2c12e'); P(27, 65, 5, 4, '#f2c12e');
        break; }
      case 'rainbow': {
        const cols = ['#e8483c', '#f2843a', '#f2c12e', '#58b040', '#3f7fd0', '#7a3ad0'];
        for (let i = 0; i < 6; i++) { g.strokeStyle = cols[i]; g.lineWidth = 3; g.beginPath(); g.arc(42, 44, 38 - i * 3, Math.PI, 0); g.stroke(); }
        break; }
      case 'chime': {
        P(0, 2, 18, 3, '#c08a50'); P(8, 0, 2, 6, '#8a6238');
        for (const [x, h, col] of [[2, 22, '#e8d8a0'], [7, 26, '#d8c08a'], [12, 20, '#e8d8a0']]) { P(x + 2, 5, 1, 3, '#8a6238'); P(x, 8, 5, h, col); P(x, 8, 5, 1, '#fff6c8'); P(x + 1, 8 + h - 3, 3, 3, '#c9a26a'); }
        if (fr) { P(3, 14, 2, 1, '#fff'); P(13, 18, 2, 1, '#fff'); }
        break; }
      case 'skyGarden': {
        P(2, 16, 36, 10, '#b98a52'); P(2, 16, 36, 2, '#d8aa6e'); P(4, 26, 4, 2, '#8a6238'); P(32, 26, 4, 2, '#8a6238');
        P(5, 14, 30, 6, '#6a4a28');
        for (let i = 0; i < 8; i++) { const x = 6 + i * 3, y = 8 + (i % 3); P(x, y + 2, 1, 5, '#3d8c32'); P(x - 1, y, 3, 3, ['#ffffff', '#ff9ec4', '#ffe066', '#ffffff'][i % 4]); }
        break; }
      case 'skyWell': {
        el(18, 26, 16, 8, '#b8b2a6'); el(18, 24, 13, 6, '#5ab8ec'); el(18, 23, 9, 4, '#7cccf4');
        P(4, 18, 28, 6, '#c4c0b6'); P(4, 18, 28, 2, '#e8e4dc'); P(16, 8, 4, 12, '#c4c0b6'); el(18, 8, 7, 3, '#c4c0b6');
        if (fr) { P(16, 14, 2, 3, '#e9f7ff'); P(20, 16, 2, 2, '#fff'); }
        break; }
      case 'kite': {
        const col = fr ? '#3f7fd0' : '#e8483c';
        P(8, 0, 8, 8, col); P(4, 4, 8, 8, col); P(8, 8, 8, 8, '#fff'); P(12, 4, 8, 8, col);
        P(10, 16, 1, 16, '#fff8f0');
        for (let i = 0; i < 4; i++) P(8 + (i % 2) * 4, 20 + i * 4, 3, 2, ['#f2c12e', '#58b040', '#3f7fd0', '#e8483c'][i]);
        break; }
      case 'lookoutDeck': {
        P(0, 16, 80, 16, '#c08a50'); for (let x = 0; x < 80; x += 8) P(x, 16, 1, 16, '#8a6238'); P(0, 30, 80, 4, '#8a6238');
        for (const x of [4, 24, 40, 56, 74]) { P(x, 0, 3, 20, '#d8aa6e'); P(x, 0, 3, 2, '#f4e0c0'); }
        P(4, 4, 72, 3, '#f4e0c0'); P(4, 4, 72, 1, '#fff');
        break; }
      case 'lookoutScope': {
        P(16, 22, 4, 20, '#4a4856'); P(17, 22, 1, 20, '#7a7888'); P(8, 40, 20, 4, '#4a4856'); P(6, 44, 24, 3, '#34323e');
        P(10, 34, 3, 8, '#4a4856'); P(23, 34, 3, 8, '#4a4856');
        P(4, 8, 26, 12, '#d8a83a'); P(4, 8, 26, 3, '#f4d070'); P(4, 18, 26, 2, '#8a6a1e'); P(26, 4, 8, 20, '#b8862a'); P(26, 4, 8, 2, '#f4d070');
        P(0, 11, 5, 6, '#2a2a34'); P(1, 12, 2, 2, '#fff2a8'); P(14, 8, 2, 12, '#8a6a1e'); P(15, 20, 6, 3, '#5a5866');
        break; }
      case 'pineTree': {
        P(16, 42, 5, 14, '#6a4428'); P(18, 42, 2, 14, '#4f3220');
        const cols = fr ? ['#2f7d3c', '#3f9448', '#226230'] : ['#2a7046', '#3a8a56', '#1e5838'];
        for (const [y0, hw, h] of [[28, 16, 16], [16, 13, 16], [6, 9, 14]]) for (let i = 0; i < h; i++) { const w = Math.round(1 + hw * i / (h - 1)); P(18 - w, y0 + i, w * 2, 1, cols[0]); P(18 - w, y0 + i, Math.max(1, w >> 1), 1, cols[1]); if (i > h - 4) P(18 - w, y0 + i, w * 2, 1, cols[2]); }
        P(17, 2, 3, 5, cols[1]);
        break; }
      case 'palm': {
        P(12, 28, 4, 20, '#6a4428'); P(13, 28, 2, 20, '#4f3220');
        const leaf = (dx, dy, w, h, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(14+dx, 14+dy, w, h, dx*0.2, 0, 6.3); g.fill(); };
        leaf(-8, 0, 12, 4, '#2f9a4a'); leaf(8, 0, 12, 4, '#3f9448');
        leaf(-4, -6, 9, 4, '#3f9448'); leaf(4, -6, 9, 4, '#2f7d3c');
        leaf(0, -9, 5, 6, '#4aaa58'); leaf(-10, 4, 8, 3, '#226230'); leaf(10, 4, 8, 3, '#226230');
        break; }
      case 'hedge': {
        P(0, 6, 40, 12, '#2f7d3c'); P(0, 6, 40, 3, '#3f9448'); P(0, 15, 40, 3, '#226230');
        for (let i = 0; i < 5; i++) { P(2 + i * 8, 2, 7, 8, i % 2 ? '#3f9448' : '#2a7046'); P(4 + i * 8, 1, 4, 4, '#4aaa58'); }
        break; }
      case 'bridge': {
        P(0, 10, 64, 12, '#b98a52'); P(0, 10, 64, 2, '#d8aa6e'); P(0, 20, 64, 2, '#8a6238');
        for (let x = 4; x < 64; x += 8) P(x, 12, 1, 8, '#8a6238');
        P(0, 0, 4, 22, '#8a6238'); P(60, 0, 4, 22, '#8a6238');
        P(0, 0, 4, 2, '#c9a26a'); P(60, 0, 4, 2, '#c9a26a');
        break; }
      case 'haybale': {
        P(1, 4, 20, 12, '#d8b24a'); P(1, 4, 20, 2, '#f0d070'); P(1, 14, 20, 2, '#b89030');
        for (let y = 6; y < 14; y += 3) P(1, y, 20, 1, '#c8a038');
        P(0, 6, 2, 8, '#c8a038'); P(20, 6, 2, 8, '#c8a038');
        break; }
      /* indoor */
      case 'llama': { const fx = fr === 2 ? 2 : fr === 3 ? 0 : fr; /* fr 1 is the walking frame: legs swung the other way */ P(5 + fx, 24, 3, 6, '#e2d5ba'); P(18 - fx, 24, 3, 6, '#e2d5ba'); P(1, 14, 3, 4, '#e2d5ba'); P(3, 14, 20, 11, '#f2ead8'); P(3, 22, 20, 3, '#e2d5ba'); P(8, 13, 10, 7, '#e0604f'); P(8, 16, 10, 2, '#ffd23f'); P(17, 6, 5, 10, '#f2ead8'); P(16, 0, 2, 2, '#e2d5ba'); P(21, 0, 2, 2, '#e2d5ba'); P(15, 2, 10, 5, '#f2ead8'); P(18, 3, 2, 2, '#231a2e'); P(22, 5, 4, 3, '#d9a08c'); break; }
      case 'atm': P(0, 0, 16, 26, '#2b3245'); P(0, 0, 16, 3, '#3d465e'); P(2, 4, 12, 8, '#7ce0a0'); P(3, 6, 10, 1, '#0f1e3c'); P(3, 8, 7, 1, '#0f1e3c'); P(2, 14, 5, 5, '#8a93a8'); P(3, 15, 1, 1, '#2b3245'); P(5, 15, 1, 1, '#2b3245'); P(3, 17, 1, 1, '#2b3245'); P(5, 17, 1, 1, '#2b3245'); P(11, 14, 3, 7, '#14161f'); P(2, 22, 12, 2, '#14161f'); text(g, 'P', 12, 15, '#ffd23f'); break;
      case 'desk': P(0, 8, 30, 10, '#c9a26a'); P(0, 8, 30, 2, '#e2c088'); P(1, 18, 3, 6, '#8a6238'); P(26, 18, 3, 6, '#8a6238'); P(8, 0, 14, 9, '#2a2a36'); P(9, 1, 12, 7, fr ? '#6ad0ff' : '#7ce0a0'); P(11, 3, 6, 1, '#fff'); P(11, 5, 8, 1, '#fff'); P(7, 9, 16, 5, '#3a3a48'); P(9, 10, 12, 1, '#5a5a6e'); P(9, 12, 12, 1, '#5a5a6e'); P(13, 13, 4, 1, '#5a5a6e'); P(25, 11, 4, 3, '#f4f4f4'); break;
      case 'bigdesk': P(0, 8, 64, 11, '#b98d54'); P(0, 8, 64, 2, '#e8cc96'); P(1, 19, 5, 6, '#8a6238'); P(58, 19, 5, 6, '#8a6238'); P(6, 0, 15, 9, '#2a2a36'); P(7, 1, 13, 7, fr ? '#6ad0ff' : '#7ce0a0'); P(43, 0, 15, 9, '#2a2a36'); P(44, 1, 13, 7, fr ? '#7ce0a0' : '#6ad0ff'); P(21, 10, 22, 6, '#ffd23f'); text(g, fr ? 'HARSH' : 'DAVE', fr ? 23 : 25, 11, '#0f1e3c'); P(28, 21, 8, 1, '#5a5a6e'); P(12, 12, 6, 1, '#fff'); P(12, 14, 7, 1, '#fff'); P(48, 12, 5, 3, '#f4f4f4'); break;
      case 'mgrdesk': P(0, 10, 66, 11, '#b98d54'); P(0, 10, 66, 2, '#e8cc96'); P(2, 21, 5, 6, '#8a6238'); P(59, 21, 5, 6, '#8a6238'); P(24, 0, 18, 11, '#2a2a36'); P(25, 1, 16, 9, '#6ad0ff'); P(28, 3, 9, 1, '#fff'); P(28, 5, 11, 1, '#fff'); P(27, 11, 12, 4, '#3a3a48'); P(29, 12, 8, 1, '#5a5a6e'); P(4, 12, 16, 5, '#ffd23f'); text(g, 'SAM', 7, 13, '#0f1e3c'); P(50, 13, 9, 4, '#f4f4f4'); break;
      case 'bigmgr': P(0, 12, 88, 13, '#a87f46'); P(0, 12, 88, 2, '#e8cc96'); P(2, 25, 6, 8, '#7a5527'); P(80, 25, 6, 8, '#7a5527'); P(33, 0, 22, 15, '#2a2a36'); P(34, 1, 20, 13, '#6ad0ff'); P(37, 4, 14, 1, '#fff'); P(37, 6, 16, 1, '#fff'); P(37, 9, 11, 1, '#fff'); P(31, 15, 26, 5, '#3a3a48'); P(34, 17, 20, 1, '#5a5a6e'); P(4, 15, 18, 6, '#ffd23f'); text(g, 'MIKE', 7, 16, '#0f1e3c'); P(66, 16, 13, 5, '#f4f4f4'); P(68, 17, 9, 1, '#b8b8c4'); P(68, 19, 9, 1, '#b8b8c4'); break;
      case 'shelf': P(0, 0, 30, 30, '#8a5a34'); P(1, 1, 28, 28, '#6a4226'); for (let r = 0; r < 3; r++) { P(1, 9 + r * 9, 28, 1, '#a8743e'); for (let i = 0; i < 9; i++) P(2 + i * 3, 2 + r * 9, 2, 7, ['#c8384a', '#2f6fe0', '#f2c12e', '#2f9a7a', '#8a5ad8', '#f4f4f4'][(i * 5 + r * 3 + fr) % 6]); } break;
      case 'closet':
        P(2, 6, 28, 40, '#7a4e2a'); P(2, 6, 28, 3, '#9a6a3c');
        P(2, 6, 28, 40, '#8a5a32'); P(3, 8, 12, 36, '#a07040'); P(17, 8, 12, 36, '#96683a');
        P(2, 6, 28, 2, '#c49a62'); P(2, 44, 28, 2, '#5a381c');
        P(14, 8, 2, 36, '#5a381c'); P(3, 8, 1, 36, '#c49a62'); P(28, 8, 1, 36, '#5a381c');
        P(8, 24, 2, 4, '#e8c878'); P(22, 24, 2, 4, '#e8c878');
        P(6, 10, 7, 10, '#d8b07a'); P(19, 10, 7, 10, '#d0a870');
        P(5, 34, 8, 7, '#3d6ab0'); P(19, 33, 8, 8, '#c45a4a');
        break;
      case 'couch': P(0, 4, 32, 16, '#c8584a'); P(0, 0, 32, 8, '#a8443a'); P(0, 4, 4, 16, '#a8443a'); P(28, 4, 4, 16, '#a8443a'); P(5, 9, 10, 8, '#e0786a'); P(17, 9, 10, 8, '#e0786a'); P(0, 20, 32, 2, '#7a2e2a'); break;
      case 'plant': P(3, 16, 8, 8, '#c8643c'); P(2, 15, 10, 2, '#e0845c'); el(7, 9, 7, 7, '#3d8c32'); el(5, 7, 4, 4, '#58b040'); P(7, 2, 1, 6, '#2f7230'); break;
      case 'table': P(0, 4, 30, 12, '#b98a52'); P(0, 4, 30, 2, '#d8aa6e'); P(2, 16, 3, 6, '#8a6238'); P(25, 16, 3, 6, '#8a6238'); P(6, 7, 6, 4, '#f4f4f4'); P(18, 8, 5, 5, '#c8384a'); break;
      case 'piano': P(0, 2, 32, 16, '#1c1a24'); P(0, 0, 32, 4, '#34313f'); P(2, 11, 28, 1, '#c8384a'); P(2, 12, 28, 5, '#f4f4f4'); for (let i = 1; i < 7; i++) P(2 + i * 4 - 0.5, 12, 1, 5, '#c9c9c9'); for (const bx of [5, 9, 17, 21, 25]) P(bx, 12, 2, 3, '#1c1a24'); P(2, 18, 3, 8, '#1c1a24'); P(27, 18, 3, 8, '#1c1a24'); break;
      case 'drums': el(15, 16, 9, 8, '#c8384a'); el(15, 14, 8, 6, '#f4efe2'); el(5, 10, 5, 4, '#2f6fe0'); el(5, 9, 4, 3, '#f4efe2'); el(25, 10, 5, 4, '#2f6fe0'); el(25, 9, 4, 3, '#f4efe2'); el(4, 2, 4, 1, '#f2c12e'); el(26, 2, 4, 1, '#f2c12e'); P(4, 3, 1, 5, '#8a8e9a'); P(26, 3, 1, 5, '#8a8e9a'); break;
      case 'amp': P(0, 0, 16, 20, '#22202a'); P(2, 6, 12, 12, '#4a4860'); el(8, 12, 4, 4, '#1c1a24'); P(2, 2, 12, 2, '#c9a26a'); P(3, 2, 1, 1, '#e04a4a'); break;
      case 'mixer': P(0, 6, 44, 12, '#34313f'); P(0, 6, 44, 2, '#4a4860'); for (let i = 0; i < 10; i++) { P(3 + i * 4, 9, 1, 7, '#1c1a24'); P(2 + i * 4, 10 + (i * 3 + fr * 2) % 5, 3, 2, ['#e04a4a', '#7ce0a0', '#f2c12e'][i % 3]); } P(2, 18, 3, 4, '#1c1a24'); P(39, 18, 3, 4, '#1c1a24'); P(14, 0, 16, 6, '#1c1a24'); P(15, 1, 14, 4, fr ? '#7ce0a0' : '#6ad0ff'); break;
      case 'seat': P(1, 6, 12, 8, '#a8243a'); P(1, 0, 12, 7, '#8a1c2e'); P(2, 1, 10, 4, '#c8384a'); P(1, 14, 2, 2, '#3a3440'); P(11, 14, 2, 2, '#3a3440'); break;
      case 'bed': P(0, 0, 18, 30, '#8a5a34'); P(1, 2, 16, 27, '#f4f4f4'); P(1, 12, 16, 17, fr ? '#e98aa8' : '#2b45b8'); P(3, 4, 12, 6, '#fff'); P(3, 9, 12, 1, '#d8d8e0'); break;
      case 'rug': P(0, 0, 48, 30, '#a8243a'); P(2, 2, 44, 26, '#c8384a'); P(4, 4, 40, 22, '#a8243a'); for (let x = 8; x < 40; x += 8) P(x, 13, 4, 4, '#f2c12e'); P(0, 0, 48, 1, '#f2c12e'); P(0, 29, 48, 1, '#f2c12e'); break;
      case 'mic': P(4, 6, 2, 16, '#8a8e9a'); P(1, 22, 8, 2, '#3a3440'); P(2, 0, 6, 6, '#3a3440'); P(3, 1, 3, 2, '#8a8e9a'); break;
      case 'rack': P(0, 14, 30, 3, '#5a5866'); P(2, 4, 2, 16, '#5a5866'); P(26, 4, 2, 16, '#5a5866'); for (let i = 0; i < 4; i++) { P(5 + i * 6, 6, 4, 8, ['#e04a4a', '#2f6fe0', '#f2c12e', '#2f9a7a'][i]); P(6 + i * 6, 9, 2, 2, '#22202a'); } break;
      case 'bag': P(5, 0, 2, 5, '#8a8e9a'); P(2, 5, 8, 20, '#c8384a'); P(2, 5, 3, 20, '#e0584a'); P(2, 12, 8, 2, '#f4f4f4'); P(3, 25, 6, 2, '#8a1c2e'); break;
      case 'hoop': P(10, 10, 2, 24, '#5a5866'); P(2, 0, 18, 12, '#f4f4f4'); P(7, 4, 8, 6, '#e04a4a'); P(8, 5, 6, 4, '#f4f4f4'); P(6, 12, 10, 2, '#f2843a'); for (let i = 0; i < 4; i++) P(7 + i * 2, 14, 1, 5, '#e8e8f0'); break;
      case 'ring': P(0, 6, 64, 44, '#d8d8e4'); P(2, 8, 60, 40, '#5aa0e0'); P(4, 10, 56, 36, '#6ab0ec'); for (const [x, y] of [[0, 2], [60, 2], [0, 44], [60, 44]]) { P(x, y, 4, 8, '#c8384a'); P(x, y, 4, 2, '#f4f4f4'); } for (const y of [4, 7]) { P(2, y, 60, 1, '#f4f4f4'); P(2, y + 42, 60, 1, '#f4f4f4'); } P(26, 22, 12, 12, '#f4f4f4'); text(g, 'E2', 28, 26, '#c8384a'); break;
      case 'stageIn': P(0, 8, 112, 30, '#8a5a34'); for (let x = 0; x < 112; x += 8) P(x, 8, 1, 30, '#6a4226'); P(0, 36, 112, 4, '#4a2e1a'); P(0, 0, 112, 10, '#8a1c2e'); for (let x = 0; x < 112; x += 8) P(x, 0, 4, 10, '#a8243a'); P(0, 9, 112, 2, '#f2c12e'); break;
      case 'tug': P(2, 14, 36, 8, '#c8384a'); P(4, 22, 32, 2, '#22202a'); P(0, 12, 40, 3, '#f4f4f4'); P(12, 4, 14, 9, '#f4f4f4'); P(14, 6, 4, 4, '#6ad0ff'); P(20, 6, 4, 4, '#6ad0ff'); P(22, 0, 5, 5, '#f2c12e'); P(22, 0, 5, 1, '#22202a'); P(0, 24, 40, 2, '#b98a52'); break;
      case 'counter': P(0, 4, 48, 14, '#8a5a34'); P(0, 2, 48, 4, '#e2c088'); P(0, 18, 48, 2, '#5a3a1e'); P(6, 0, 6, 3, '#f4f4f4'); P(34, -1, 8, 4, '#c8384a'); for (let x = 4; x < 48; x += 11) P(x, 9, 8, 6, '#a8743e'); break;
      case 'tv': P(0, 0, 164, 66, '#16141c'); P(2, 2, 160, 62, '#2a3350'); P(3, 3, 158, 60, '#1d2a4a'); P(3, 3, 158, 10, '#14305c'); text(g, 'E2 HUB', 8, 6, '#ffd23f'); text(g, 'TASKS', 40, 6, '#9fb4e0'); P(146, 6, 11, 4, fr ? '#7ce0a0' : '#4aa870');
        for (let c = 0; c < 4; c++) { const x = 7 + c * 38; P(x, 16, 35, 44, '#2c3b62'); P(x, 16, 35, 4, ['#6ad0ff', '#ffd23f', '#ff9ec4', '#7ce0a0'][c]); for (let r = 0; r < 3 - (c % 2); r++) { const y = 23 + r * 12; P(x + 2, y, 31, 10, '#eef2f7'); P(x + 4, y + 2, 5, 5, ['#e0604f', '#2f6fe0', '#f2b93b', '#8a5ad8'][(c + r) % 4]); P(x + 11, y + 2, 18, 1, '#5a6480'); P(x + 11, y + 5, 13, 1, '#9aa4c0'); P(x + 11, y + 7, 8, 1, '#9aa4c0'); } }
        P(4, 4, 40, 1, 'rgba(255,255,255,.12)'); P(70, 66, 24, 4, '#16141c'); P(58, 69, 48, 1, '#16141c'); break;
      case 'board': P(0, 0, 76, 40, '#8a5a34'); P(2, 2, 72, 34, '#f6f3ea'); P(0, 37, 76, 3, '#6a4226'); for (let i = 0; i < 6; i++) P(6 + i * 8, 6, 6, 6, ['#e0604f', '#f2b93b', '#2f9a7a', '#2f6fe0', '#8a5ad8', '#231a2e'][i]); P(6, 16, 22, 16, '#bfe6f4'); P(8, 24, 18, 8, '#6fc24e'); P(12, 19, 5, 5, '#ffd23f'); P(32, 16, 16, 16, '#fff2a8'); P(34, 19, 10, 1, '#5a5866'); P(34, 22, 12, 1, '#5a5866'); P(34, 25, 8, 1, '#5a5866'); P(52, 16, 18, 16, '#ffd0de'); text(g, 'E2', 57, 21, '#c8384a'); P(58, 6, 12, 1, '#5a5866'); P(58, 9, 9, 1, '#5a5866'); P(30, 3, 3, 3, '#e04a4a'); P(50, 3, 3, 3, '#2f6fe0'); break;
      case 'turntables': P(0, 6, 58, 16, '#2a2836'); P(0, 6, 58, 2, '#4a4860'); P(2, 22, 4, 6, '#1c1a26'); P(52, 22, 4, 6, '#1c1a26'); for (const cx of [11, 47]) { el(cx, 13, 9, 6, '#14121a'); el(cx, 13, 7, 4, '#2e2c3a'); el(cx, 13, 3, 2, cx < 30 ? '#e04a4a' : '#ffd23f'); P(cx + (fr ? 2 : -3), 12, 2, 1, '#8a8e9a'); P(cx + 8, 8, 1, 7, '#c9ccd4'); } P(22, 8, 14, 12, '#3a3848'); for (let i = 0; i < 4; i++) { P(24 + i * 3, 10, 1, 8, '#14121a'); P(23 + i * 3, 11 + (i * 2 + fr * 3) % 6, 3, 2, ['#7ce0a0', '#f2c12e', '#e04a4a', '#6ad0ff'][i]); } P(20, 0, 18, 6, '#1c1a26'); P(21, 1, 16, 4, fr ? '#7ce0a0' : '#6ad0ff'); break;
      case 'records': P(0, 0, 30, 30, '#8a5a34'); P(1, 1, 28, 28, '#5a3a22'); for (let r = 0; r < 2; r++) { P(1, 14 + r * 14, 28, 1, '#a8743e'); for (let i = 0; i < 13; i++) P(2 + i * 2, 2 + r * 14, 2, 12, ['#e0604f', '#f2b93b', '#2f9a7a', '#2f6fe0', '#8a5ad8', '#f4f4f4', '#231a2e'][(i * 3 + r * 5 + fr) % 7]); } el(22, 8, 6, 6, '#14121a'); el(22, 8, 2, 2, '#ffd23f'); break;
      case 'onair': P(0, 0, 30, 12, '#3a1418'); P(1, 1, 28, 10, fr ? '#ff5a4a' : '#e0302f'); text(g, 'ON AIR', 4, 3, '#fff'); break;
      case 'chand': P(13, 0, 2, 6, '#f2c12e'); P(4, 6, 20, 2, '#f2c12e'); for (const x of [4, 13, 22]) { P(x, 8, 2, 4, '#f2c12e'); P(x - 1, 12, 4, 4, '#fff2a8'); P(x, 13, 2, 2, '#fff'); } break;
    }
    g.setTransform(1, 0, 0, 1, 0, 0); outline(g, c.width, c.height);
    return propCache[key] = c;
  }

  /* ---------- the E2 Express: an engine and coaches, seen from the side and from above ---------- */
  function trainCar(col, engine) {
    const side = () => { const [c, g] = mk(50, 32), P = (x, y, w, h, k) => { g.fillStyle = k; g.fillRect(x + 1, y + 3, w, h); };
      if (engine) { P(0, 12, 46, 12, '#2a2836'); P(0, 12, 46, 2, '#4a4860'); P(0, 2, 16, 22, col); P(0, 2, 16, 2, tone(col, .25)); P(3, 6, 9, 8, '#bfe6f4'); P(3, 6, 9, 2, '#fff'); P(34, 2, 6, 10, '#2a2836'); P(32, 0, 10, 3, '#1c1a26'); P(22, 8, 6, 4, '#ffd23f'); P(44, 14, 4, 6, '#ffd23f'); P(0, 20, 46, 1, '#ffd23f'); P(44, 22, 4, 4, '#c8384a'); }
      else { P(0, 4, 46, 20, col); P(0, 4, 46, 3, tone(col, .25)); P(0, 20, 46, 4, tone(col, -.3)); for (let i = 0; i < 4; i++) { P(4 + i * 10, 7, 8, 10, '#bfe6f4'); P(4 + i * 10, 7, 8, 2, '#fff'); } P(2, 18, 42, 1, '#ffd23f'); }
      P(-1, 24, 48, 2, '#3a3440'); for (const x of [5, 31]) { P(x, 23, 9, 6, '#22202a'); P(x + 3, 25, 3, 2, '#8a8e9a'); }
      outline(g, 50, 32); return c; };
    const flip = s => { const [c, g] = mk(s.width, s.height); g.translate(s.width, 0); g.scale(-1, 1); g.drawImage(s, 0, 0); return c; };
    const top = up => { const [c, g] = mk(26, 50), P = (x, y, w, h, k) => { g.fillStyle = k; g.fillRect(x + 1, (up ? y : 47 - y - h) + 1, w, h); };
      if (engine) { P(3, 2, 18, 30, '#2a2836'); P(5, 2, 14, 30, '#3a3848'); P(9, 6, 6, 6, '#1c1a26'); P(10, 7, 4, 4, '#5a5866'); P(9, 16, 6, 4, '#ffd23f'); P(2, 30, 20, 16, col); P(4, 32, 16, 12, tone(col, .2)); P(6, 0, 4, 2, '#ffd23f'); P(14, 0, 4, 2, '#ffd23f'); }
      else { P(2, 1, 20, 46, col); P(4, 1, 16, 46, tone(col, .2)); P(10, 3, 4, 42, tone(col, .4)); P(2, 1, 20, 2, tone(col, -.3)); P(2, 45, 20, 2, tone(col, -.3)); for (let i = 0; i < 4; i++) { P(2, 6 + i * 10, 2, 6, '#bfe6f4'); P(20, 6 + i * 10, 2, 6, '#bfe6f4'); } }
      outline(g, 26, 50); return c; };
    const r = side(); return { r, l: flip(r), u: top(true), d: top(false) };
  }

  /* ---------- interior floors and walls ---------- */
  const floorCache = {};
  function floorTile(style, wallTile, v) {
    const key = style + wallTile + v; if (floorCache[key]) return floorCache[key];
    const [c, g] = mk(T, T), P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const S = { wood: ['#c99a62', '#b3854f', '#d8ac74'], office: ['#dfe6ee', '#c9d2de', '#eef2f7'], marble: ['#f1eadc', '#d9cfba', '#fbf6ec'], gym: ['#3d4250', '#343846', '#4a5062'], club: ['#3a2430', '#2e1c26', '#4a3040'], studio: ['#4a4658', '#3e3a4c', '#585468'], library: ['#8a5a3a', '#74482c', '#9c6a48'] }[style] || ['#c99a62', '#b3854f', '#d8ac74'];
    const WL = { wood: ['#f0e2c4', '#c9b38a'], office: ['#bfe6f4', '#7fbcd8'], marble: ['#e8d8b8', '#bfa87a'], gym: ['#7a5a3a', '#5a4028'], club: ['#7a2030', '#521420'], studio: ['#2a2836', '#1c1a26'], library: ['#5a3a26', '#3e2618'] }[style] || ['#f0e2c4', '#c9b38a'];
    if (wallTile) { P(0, 0, T, T, WL[0]); P(0, 12, T, 4, WL[1]); P(0, 0, T, 2, WL[1]); if (style === 'office') { P(1, 3, 14, 8, '#e6f6fc'); P(2, 4, 5, 1, '#fff'); P(8, 3, 1, 8, '#7fbcd8'); } else if (style === 'club' || style === 'gym' || style === 'library') { for (let y = 2; y < 12; y += 4) { P(0, y + 3, T, 1, WL[1]); P((y / 4 % 2) * 4 + 3, y, 1, 3, WL[1]); P((y / 4 % 2) * 4 + 11, y, 1, 3, WL[1]); } } else if (style === 'studio') { for (let x = 1; x < T; x += 5) for (let y = 3; y < 11; y += 4) P(x, y, 3, 2, '#3a3848'); } }
    else if (style === 'wood' || style === 'library') { P(0, 0, T, T, S[0]); for (let y = 0; y < T; y += 4) { P(0, y + 3, T, 1, S[1]); P((y * 3 + v * 5) % 14, y, 1, 3, S[1]); } P(2 + v * 3, 1, 3, 1, S[2]); }
    else if (style === 'gym') { P(0, 0, T, T, S[0]); P(0, 0, T, 1, S[1]); P(0, 0, 1, T, S[1]); P(3, 3, 2, 2, S[2]); P(11, 11, 2, 2, S[2]); P(11, 3, 2, 2, S[2]); P(3, 11, 2, 2, S[2]); }
    else { P(0, 0, T, T, v % 2 ? S[0] : S[2]); P(0, 0, T, 1, S[1]); P(0, 0, 1, T, S[1]); if (style === 'club' || style === 'studio') P(4 + v * 2, 6, 2, 2, S[2]); }
    return floorCache[key] = c;
  }

  /* ---------- Sky Islands room: floating isles over a coded sky ---------- */
  const skyCache = {};
  function skyMap(room, night, fr) {
    const key = (night ? 'n' : 'd') + (fr | 0);
    if (skyCache[key]) return skyCache[key];
    const w = room.w * T, h = room.h * T, walk = room.walk;
    const [c, g] = mk(w, h), P = (x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); };
    const ti = (x, y) => (x < 0 || y < 0 || x >= room.w || y >= room.h) ? 0 : walk[y * room.w + x];
    if (night) {
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#0b1028'); grd.addColorStop(.55, '#152048'); grd.addColorStop(1, '#1c2a5a');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { const x = (hash(i, 9, 1) * w) | 0, y = (hash(i, 11, 2) * h * .85) | 0; P(x, y, 1, 1, hash(i, 3, 4) > .7 ? '#fff6c8' : '#d0e4ff'); }
    } else {
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#4ecaf8'); grd.addColorStop(.5, '#6ed4fb'); grd.addColorStop(1, '#9ae4ff');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
    }
    const clouds = night ? ['#3a4a78', '#4a5a88', '#2a3a68'] : ['#ffffff', '#f6fbff', '#e8f4fc'];
    for (let i = 0; i < 36; i++) {
      const cx = ((hash(i, 2, 6) * (w + 80) - 40 + (fr ? 6 : 0) * ((i % 3) - 1)) | 0);
      const cy = (hash(i, 4, 7) * h) | 0, rx = 22 + ((hash(i, 5, 8) * 26) | 0), ry = 8 + ((hash(i, 6, 9) * 8) | 0);
      const col = clouds[i % 3];
      const puff = (px, py, rxx, ryy, ccol) => { g.fillStyle = ccol; for (let y = -ryy; y <= ryy; y++) { const ww2 = Math.round(rxx * Math.sqrt(1 - y * y / (ryy * ryy + .01))); g.fillRect(px - ww2, py + y, ww2 * 2, 1); } };
      puff(cx, cy, rx, ry, col); puff(cx - (rx >> 1), cy + 1, rx * .6, ry * .85, col); puff(cx + (rx >> 1), cy + 1, rx * .55, ry * .8, col);
      puff(cx - 2, cy - 3, rx * .7, ry * .6, night ? '#5a6a98' : '#fff');
    }
    /* cliff undersides, then land */
    for (let ty = 0; ty < room.h; ty++) for (let tx = 0; tx < room.w; tx++) {
      const v = ti(tx, ty); if (!v || v === 4) continue;
      const px = tx * T, py = ty * T;
      if (!ti(tx, ty + 1)) {
        const d = 10 + ((hash(tx, ty, 4) * 8) | 0);
        P(px, py + T, T, d, night ? '#4a463c' : '#8a7e6c');
        P(px, py + T, T, 3, night ? '#6a665c' : '#c4b8a4');
        for (let k = 4; k < d; k += 3) P(px, py + T + k, T, 1, night ? '#3a382e' : '#6e6256');
        P(px + 1, py + T + 4, 2, d - 5, night ? '#2a2830' : '#5a5248');
        if (hash(tx, ty, 12) < .4) { for (let k = 0; k < 4; k++) P(px + 4 + ((hash(tx, ty, 20 + k) * 8) | 0), py + T + 3 + k * 2, 2, 2, night ? '#2f6a30' : '#4d8a38'); }
      }
    }
    for (let ty = 0; ty < room.h; ty++) for (let tx = 0; tx < room.w; tx++) {
      const v = ti(tx, ty), px = tx * T, py = ty * T, R = (i) => hash(tx, ty, i);
      if (v === 1 || v === 3) {
        const grass = night ? '#2f6a38' : '#62c44a', dark = night ? '#245830' : '#4da83a', lite = night ? '#4a8a4a' : '#8bd662';
        P(px, py, T, T, v === 3 ? (night ? '#8a7350' : '#e2c48a') : grass);
        if (v === 1) {
          for (let i = 0; i < 3; i++) { const x = (R(i) * 13) | 0, y = 2 + ((R(i + 9) * 12) | 0); P(px + x, py + y, 1, 2, dark); P(px + x + 2, py + y, 1, 2, dark); }
          if (R(20) < .55) P(px + ((R(21) * 14) | 0), py + ((R(22) * 14) | 0), 2, 1, lite);
          for (let i = 0; i < 3; i++) if (R(30 + i) < .5) {
            const x = 1 + ((R(40 + i) * 13) | 0), y = 2 + ((R(50 + i) * 12) | 0);
            const col = ['#ffffff', '#fff8f0', '#ff9ec4', '#ffe066', '#ffffff'][(R(60 + i) * 5) | 0];
            P(px + x, py + y, 3, 1, col); P(px + x + 1, py + y - 1, 1, 3, col);
          }
        } else {
          for (let i = 0; i < 3; i++) P(px + ((R(i) * 14) | 0), py + ((R(i + 5) * 14) | 0), 2, 1, i % 2 ? '#c9ad72' : '#ecd8a6');
        }
        if (!ti(tx, ty + 1) || ti(tx, ty + 1) === 2 || ti(tx, ty + 1) === 4) P(px, py + 14, T, 2, night ? '#3d5a30' : '#4d8a38');
      } else if (v === 2) {
        P(px, py, T, T, night ? '#6a4038' : '#c07058');
        const mort = night ? '#4a3028' : '#e8d4c0';
        for (let y = 0; y < T; y += 4) { P(px, py + y + 3, T, 1, mort); P(px + ((ty + (y >> 2)) % 2 ? 8 : 0), py + y, 1, 3, mort); }
        P(px, py, 1, T, night ? '#3a2410' : '#8a4a38'); P(px + 15, py, 1, T, night ? '#3a2410' : '#8a4a38');
      } else if (v === 4) {
        P(px, py, T, T, night ? '#1a4a78' : '#4ba6de');
        P(px + ((fr * 3 + tx * 2) % 12), py + 4, 4, 1, '#9ad8f8');
        P(px + ((fr * 5 + 6) % 12), py + 10, 5, 1, '#dff4ff');
      }
    }
    return skyCache[key] = c;
  }

  /* Waterfall overlay: falling streams, foam, and mist fading into the clouds.
     Pre-rendered into 6 cached frames per fall configuration (geometry plus
     night flag) and blitted by time, instead of hundreds of fills and fresh
     colour strings per frame. Frames are drawn in fall-local coordinates, so
     the cache is camera independent: camx and camy only move the blit. */
  const FALL_FRAMES = 6, FALL_DT = 0.1, fallCache = new Map();
  function fallBounds(f) {
    const mid = f.x + (f.w >> 1);
    const x0 = Math.floor(Math.min(f.x - 2, mid - f.w / 2 - 28, mid - 12));
    const x1 = Math.ceil(Math.max(f.x + f.w + 2, mid + f.w / 2 + 28, mid + f.w + 12));
    const y0 = Math.floor(f.y0), y1 = Math.ceil(f.y1 + 9);
    return { x0, y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  }
  function drawFallFrame(g, f, night, t, b) {
    const rr = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect((x - b.x0) | 0, (y - b.y0) | 0, w, h); };
    const el = (cx, cy, rx, ry, col) => {
      g.fillStyle = col;
      for (let y = -ry; y <= ry; y++) {
        const w = Math.round(rx * Math.sqrt(1 - y * y / (ry * ry + .01)));
        g.fillRect(((cx - w) - b.x0) | 0, ((cy + y) - b.y0) | 0, w * 2, 1);
      }
    };
    const h = f.y1 - f.y0, mid = f.x + (f.w >> 1);
    for (let y = 0; y < h; y++) {
      const fade = 1 - y / h, wob = Math.sin(y * .28 + t * 9) * 2.2, wob2 = Math.sin(y * .41 + t * 11 + 1.7) * 1.6;
      const a = Math.max(.12, .28 + fade * .62);
      rr(f.x + 2 + wob, f.y0 + y, f.w - 4, 1, night ? ('rgba(80,160,220,' + a + ')') : ('rgba(124,204,244,' + a + ')'));
      rr(f.x + 5 + wob2, f.y0 + y, Math.max(2, (f.w >> 1) - 1), 1, 'rgba(233,247,255,' + (a * .9) + ')');
      if (((y + ((t * 28) | 0)) % 6) === 0) rr(mid - 2 + wob, f.y0 + y, 3, 2, 'rgba(255,255,255,' + (.45 + fade * .45) + ')');
    }
    const by = f.y1 - 2, mist = night ? 'rgba(200,220,255,' : 'rgba(255,255,255,';
    for (let i = 0; i < 9; i++) {
      const ox = Math.sin(t * 1.3 + i * 1.1) * 7 + (i - 4) * (f.w / 8);
      const oy = Math.cos(t * 1.7 + i) * 3;
      el(mid + ox, by + oy, 9 + (i % 3) * 5, 3 + (i % 2) * 2, mist + (.16 + (i % 3) * .08) + ')');
    }
    for (let i = 0; i < 10; i++) {
      const px = mid - 10 + ((Math.sin(i * 12.1 + t * 2) * .5 + .5) * (f.w + 20));
      const py = by - 1 - ((t * 22 + i * 13) % 16);
      rr(px, py, 2, 2, 'rgba(255,255,255,' + (.35 + (i % 3) * .2) + ')');
    }
  }
  function skyFalls(g, room, night, t, camx, camy) {
    if (!room || !room.falls) return;
    let key = night ? 'n' : 'd';
    for (const f of room.falls) key += '|' + f.x + ',' + f.y0 + ',' + f.y1 + ',' + f.w;
    let entry = fallCache.get(key);
    if (!entry) {
      entry = room.falls.map(f => {
        const b = fallBounds(f), frames = [];
        for (let k = 0; k < FALL_FRAMES; k++) { const [c, cg] = mk(b.w, b.h); drawFallFrame(cg, f, night, k * FALL_DT, b); frames.push(c); }
        return { b, frames };
      });
      fallCache.set(key, entry);
      while (fallCache.size > 8) fallCache.delete(fallCache.keys().next().value);
    }
    const fi = ((Math.floor(t / FALL_DT) % FALL_FRAMES) + FALL_FRAMES) % FALL_FRAMES;
    for (const e of entry) g.drawImage(e.frames[fi], (e.b.x0 - camx) | 0, (e.b.y0 - camy) | 0);
  }

  const sprCache = {};
  function cloudSpirit(fr, excited) {
    const key = 'cs' + (fr | 0) + (excited ? 'e' : '');
    if (sprCache[key]) return sprCache[key];
    const [c, g] = mk(36, 32), P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const el2 = (cx, cy, rx, ry, col) => { g.fillStyle = col; for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(1 - y * y / (ry * ry + .01))); g.fillRect(cx - w, cy + y, w * 2, 1); } };
    const bob = fr ? 1 : 0;
    el2(18, 18 - bob, 16, 10, '#e8f0f8'); el2(18, 16 - bob, 15, 9, '#ffffff'); el2(8, 18 - bob, 8, 7, '#ffffff'); el2(28, 18 - bob, 8, 7, '#ffffff');
    P(12, 15 - bob, 3, 3, '#231a2e'); P(21, 15 - bob, 3, 3, '#231a2e'); P(13, 15 - bob, 1, 1, '#fff'); P(22, 15 - bob, 1, 1, '#fff');
    P(12, 19 - bob, 2, 2, '#ffb0c0'); P(22, 19 - bob, 2, 2, '#ffb0c0');
    P(16, 20 - bob, 4, 1, '#231a2e'); P(15, 19 - bob, 1, 1, '#231a2e'); P(20, 19 - bob, 1, 1, '#231a2e');
    if (excited) { P(2, 6, 3, 1, '#fff6c8'); P(3, 5, 1, 3, '#fff6c8'); P(30, 8, 3, 1, '#fff6c8'); P(31, 7, 1, 3, '#fff6c8'); P(6, 4, 2, 2, '#fff'); }
    return sprCache[key] = c;
  }
  function skyBunny(fr) {
    const key = 'bn' + (fr | 0); if (sprCache[key]) return sprCache[key];
    const [c, g] = mk(14, 16), P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const y = fr ? 1 : 0;
    P(4, 0, 2, 5, '#fff'); P(8, 0, 2, 5, '#fff'); P(4, 0, 2, 2, '#ffe4ec'); P(8, 0, 2, 2, '#ffe4ec');
    P(3, 5 + y, 8, 7, '#fff'); P(2, 7 + y, 2, 3, '#fff'); P(10, 7 + y, 3, 2, '#fff');
    P(5, 7 + y, 1, 1, '#231a2e'); P(8, 7 + y, 1, 1, '#231a2e'); P(7, 9 + y, 2, 1, '#ffb0c0');
    P(4, 12 + y, 2, 2, '#fff'); P(8, 12 + y, 2, 2, '#fff');
    return sprCache[key] = c;
  }
  function skyButterfly(fr, tint) {
    const key = 'bf' + (fr | 0) + (tint | 0); if (sprCache[key]) return sprCache[key];
    const [c, g] = mk(12, 10), P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const cols = ['#c8b6ff', '#ff9ec4', '#fff6a0', '#8fd0f6'];
    const col = cols[tint & 3], open = !fr;
    P(5, 3, 2, 5, '#5a3a22');
    if (open) { P(0, 2, 5, 5, col); P(7, 2, 5, 5, col); P(1, 3, 2, 2, '#fff'); P(8, 3, 2, 2, '#fff'); }
    else { P(2, 3, 3, 3, col); P(7, 3, 3, 3, col); }
    return sprCache[key] = c;
  }

  return { T, setMap: m => { M = m; chunks.clear(); reqMinCx = Infinity; reqMaxCx = -Infinity; reqMinCy = Infinity; reqMaxCy = -Infinity; }, chunk, CH, isWater, trees, car, boat, ferry, sailboat, balloon, cigarette, plane, tractor, trainCar, building, stage, prop, floorTile, skyMap, skyFalls, cloudSpirit, skyBunny, skyButterfly, text, textW, hash, mk, outline, recolorMonster: getMonsterTile, classes: { OCEAN, SHALLOW, LAKE, SAND, GRASS, FOREST, PATH, ROCK, SNOW } };

})();

