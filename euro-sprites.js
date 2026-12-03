/* E2 World 2D: Euroville 2 pixel sprites, drawn in code (no image files).
   Each sprite is a tiny canvas at world scale (1 px = 1 world px). window.E2EuroSprites.url(name)
   returns a data URL that a building can use as its image. Sizes match SPR in tools/gen_euro2.py. */
window.E2EuroSprites = (() => {
  const SIZE = { cottage: [38, 40], cottage2: [38, 40], blossom: [34, 42], blossom2: [34, 42], greekhouse: [46, 40], greekdome: [46, 52],
    ruin: [96, 52], column: [14, 46], haussmann: [104, 86], gate: [150, 86], halftimber: [84, 84], tallship: [150, 140],
    mansion: [140, 92], theatre: [120, 100], church: [64, 100], market: [112, 68], tower: [36, 110], townhouse: [50, 74],
    townhouse2: [50, 74], palazzo: [70, 80], olive: [24, 26], chalet2: [62, 56], windmill2: [80, 128], arch: [90, 60] };
  const OUT = '#2a2036';
  const cache = {};
  function make(name) {
    const [w, h] = SIZE[name], c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const R = (x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(hh)); };
    const win = (x, y, ww, hh, col) => { R(x, y, ww, hh, OUT); R(x + 1, y + 1, ww - 2, hh - 2, col || '#9ed0f0'); };
    /* a roof: triangle-ish stepped from (x,y) across width ww, height hh */
    const roof = (x, y, ww, hh, col, dark) => { for (let i = 0; i < hh; i++) { const inset = Math.round(i * (ww / 2 - 2) / hh * 0.0) ; R(x - 2 + i * 0, y + i, ww + 4, 1, i === hh - 1 ? dark : col); } R(x - 2, y + hh - 1, ww + 4, 1, dark); };
    const gable = (x, y, ww, hh, col, dark) => { for (let i = 0; i < hh; i++) { const k = Math.round((hh - i) * (ww / 2) / hh); R(x + ww / 2 - ww / 2 + (ww / 2 - (ww / 2 - k * 0) ), y + i, 0, 0, col); } for (let i = 0; i < hh; i++) { const half = Math.round(ww / 2 * (i + 1) / hh); R(x + ww / 2 - half - 1, y + i, half * 2 + 2, 1, i % 3 === 2 ? dark : col); } };
    switch (name) {
      case 'cottage': case 'cottage2': {
        const wall = name === 'cottage' ? '#f2e6c8' : '#f0d8c0', rf = name === 'cottage' ? '#c8603c' : '#b4503a';
        R(4, 18, 30, 21, OUT); R(5, 19, 28, 19, wall); R(5, 34, 28, 4, '#d8c8a0');
        gable(2, 4, 34, 15, rf, '#8a3a28'); R(2, 18, 34, 1, OUT);
        R(16, 26, 7, 12, OUT); R(17, 27, 5, 11, '#7a4a2a'); win(8, 24, 6, 6); win(25, 24, 6, 6);
        R(26, 4, 4, 8, '#b0553a'); R(26, 4, 4, 1, OUT); break; }
      case 'blossom': case 'blossom2': {
        const a = name === 'blossom' ? ['#f6a8c8', '#ffd0e2', '#e284aa'] : ['#fbe6ee', '#ffffff', '#e8c2d2'];
        R(15, 28, 5, 13, '#6a4a2e'); R(15, 28, 2, 13, '#8a6240');
        for (const [cx, cy, r] of [[17, 14, 13], [9, 20, 8], [25, 20, 8], [17, 8, 9]]) { g.fillStyle = a[0]; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); }
        g.fillStyle = a[1]; for (const [x, y] of [[12, 8], [20, 12], [8, 20], [24, 18], [16, 22], [18, 4]]) g.fillRect(x, y, 3, 2);
        g.fillStyle = a[2]; for (const [x, y] of [[14, 16], [22, 22], [10, 12]]) g.fillRect(x, y, 2, 2); break; }
      case 'greekhouse': case 'greekdome': {
        const dome = name === 'greekdome', top = dome ? 14 : 4;
        R(3, 16 + top - 4, 40, 22 + 4 - top + 4 - 4 + top, OUT); R(4, 17 + top - 4, 38, 21 + 4 - top + top - 4, '#fbfbf6');
        R(4, 34 + (dome ? 12 : 0) - (dome ? 12 : 0), 38, 4, '#dcdcd0');
        if (dome) { g.fillStyle = OUT; g.beginPath(); g.arc(23, 22, 15, Math.PI, 0); g.fill(); g.fillStyle = '#2f6fc4'; g.beginPath(); g.arc(23, 22, 13, Math.PI, 0); g.fill(); R(22, 4, 2, 5, OUT); R(21, 6, 4, 1, OUT); }
        else { R(2, 14, 42, 4, OUT); R(3, 15, 40, 2, '#c8603c'); }
        R(19, 28, 8, 12, OUT); R(20, 29, 6, 11, '#2f6fc4'); win(8, 24, 6, 6, '#6aa8e8'); win(32, 24, 6, 6, '#6aa8e8'); break; }
      case 'column': { R(2, 4, 10, 4, OUT); R(3, 5, 8, 2, '#e8e0cc'); R(4, 8, 6, 34, OUT); R(5, 8, 4, 34, '#f0e8d4'); R(5, 8, 1, 34, '#fff'); R(2, 42, 10, 4, OUT); R(3, 42, 8, 3, '#e8e0cc'); break; }
      case 'ruin': {
        R(2, 44, 92, 6, OUT); R(3, 44, 90, 4, '#e0d8c2'); R(2, 40, 92, 4, '#cfc6ae');
        for (let i = 0; i < 6; i++) { const x = 6 + i * 15, th = [30, 36, 22, 36, 14, 30][i]; R(x, 40 - th, 8, th, OUT); R(x + 1, 40 - th, 6, th, '#f0e8d4'); R(x - 1, 40 - th - 3, 10, 4, '#e0d8c2'); }
        R(4, 2, 40, 6, OUT); R(5, 3, 38, 4, '#d8cfb8'); break; }
      case 'haussmann': {
        R(2, 26, 100, 58, OUT); R(3, 27, 98, 56, '#e8dcc0');
        for (let i = 0; i < 20; i++) R(4 + i * 5, 12 + (i % 2), 5, 14, i % 2 ? '#6a6c78' : '#7e8090');
        R(2, 8, 100, 5, OUT); R(3, 9, 98, 3, '#5c5e6c'); R(2, 26, 100, 2, '#b8a888');
        for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) win(8 + i * 10.5, 32 + r * 17, 6, 11, r === 0 ? '#b6d8f0' : '#8ec2e8');
        for (let r = 1; r <= 2; r++) R(3, 29 + r * 17, 98, 1, '#bfae8a');
        R(46, 66, 12, 18, OUT); R(47, 67, 10, 17, '#4a3a30'); break; }
      case 'gate': {
        R(0, 76, 150, 10, OUT); R(1, 76, 148, 8, '#cfc6b0'); R(0, 24, 150, 8, OUT); R(1, 25, 148, 6, '#d8cfb8');
        for (let i = 0; i < 6; i++) { const x = 10 + i * 24; R(x, 32, 14, 46, OUT); R(x + 1, 32, 12, 46, '#e4dcc6'); R(x + 1, 32, 3, 46, '#f6f0e0'); }
        R(8, 16, 134, 9, OUT); R(9, 17, 132, 7, '#ccc2a8'); R(52, 4, 46, 14, OUT); R(53, 5, 44, 12, '#b8932a');
        R(70, 0, 10, 6, '#c9a22e'); R(60, 8, 30, 3, '#8a6a1c'); R(2, 32, 6, 44, OUT); R(142, 32, 6, 44, OUT); break; }
      case 'halftimber': {
        R(4, 28, 76, 54, OUT); R(5, 29, 74, 52, '#efe0b8');
        for (let x = 5; x < 78; x += 12) R(x, 29, 3, 52, '#5a3c26'); for (const y of [29, 47, 65, 79]) R(5, y, 74, 3, '#5a3c26');
        for (let i = 0; i < 6; i++) { R(6 + i * 12, 31 + (i % 2) * 18, 9, 1, '#5a3c26'); }
        gable(0, 4, 84, 26, '#b4553a', '#7c3826'); R(0, 28, 84, 2, OUT);
        win(14, 36, 8, 10); win(36, 36, 8, 10); win(58, 36, 8, 10); win(14, 56, 8, 10); win(58, 56, 8, 10); R(36, 58, 12, 22, OUT); R(37, 59, 10, 21, '#6a4228'); break; }
      case 'tallship': {
        R(14, 96, 124, 34, OUT); R(15, 97, 122, 32, '#7a4a28'); R(15, 97, 122, 4, '#a8703c'); R(15, 112, 122, 3, '#c9a64a');
        for (let i = 0; i < 9; i++) { R(24 + i * 13, 104, 5, 5, OUT); R(25 + i * 13, 105, 3, 3, '#2a2036'); }
        R(130, 90, 18, 12, OUT); R(131, 91, 16, 10, '#7a4a28'); R(4, 94, 14, 8, OUT); R(5, 95, 12, 6, '#7a4a28');
        for (const [mx, mh] of [[40, 70], [76, 82], [112, 66]]) { R(mx, 96 - mh, 4, mh, '#4a3020'); R(mx - 12, 96 - mh + 8, 28, 20, OUT); R(mx - 11, 96 - mh + 9, 26, 18, '#f4f0e0'); R(mx - 10, 96 - mh + 28, 24, 16, OUT); R(mx - 9, 96 - mh + 29, 22, 14, '#ece6d2'); R(mx + 1, 96 - mh - 3, 8, 5, '#d8232a'); }
        R(4, 96, 144, 34, 'rgba(0,0,0,0)'); break; }
      case 'mansion': {
        R(4, 30, 132, 60, OUT); R(5, 31, 130, 58, '#e6dcc4'); R(52, 12, 36, 80, OUT); R(53, 13, 34, 78, '#efe6cc');
        gable(46, 0, 48, 16, '#5c6272', '#3e4350'); R(4, 22, 132, 10, OUT); R(5, 23, 130, 8, '#6a7082'); R(5, 30, 130, 2, '#b8a888');
        for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) if (!(i > 4 && i < 7 && r > 1)) win(10 + i * 10.5, 36 + r * 17, 6, 11, '#a8d0ee');
        for (let i = 0; i < 4; i++) { R(54 + i * 8, 66, 4, 24, OUT); R(55 + i * 8, 66, 2, 24, '#fff4dc'); }
        R(62, 74, 16, 16, OUT); R(63, 75, 14, 15, '#4a3a30'); break; }
      case 'theatre': {
        R(6, 44, 108, 54, OUT); R(7, 45, 106, 52, '#e8dcc0'); g.fillStyle = OUT; g.beginPath(); g.arc(60, 46, 36, Math.PI, 0); g.fill();
        g.fillStyle = '#4a8a7a'; g.beginPath(); g.arc(60, 46, 34, Math.PI, 0); g.fill(); g.fillStyle = '#6ab0a0'; g.beginPath(); g.arc(52, 40, 20, Math.PI * 1.1, Math.PI * 1.7); g.fill();
        R(59, 2, 3, 12, OUT); R(55, 4, 11, 3, '#c9a22e'); R(10, 40, 100, 5, OUT); R(11, 41, 98, 3, '#b8a888');
        for (let i = 0; i < 6; i++) { R(14 + i * 17, 50, 6, 44, OUT); R(15 + i * 17, 50, 4, 44, '#f6eed8'); }
        for (let i = 0; i < 5; i++) win(24 + i * 17, 56, 5, 14, '#8ec2e8'); R(50, 76, 20, 22, OUT); R(51, 77, 18, 21, '#5a3a2a'); break; }
      case 'church': {
        R(10, 40, 44, 58, OUT); R(11, 41, 42, 56, '#f4f0e4'); gable(6, 22, 52, 20, '#8a8e9c', '#5c6070'); R(26, 0, 12, 50, OUT); R(27, 1, 10, 48, '#f4f0e4');
        for (let i = 0; i < 8; i++) R(26 + (i % 2) * 10, 4 + i * 0, 0, 0, '#000'); gable(24, -2, 16, 14, '#4a6a9a', '#34507a'); R(31, 0, 2, 5, OUT);
        R(28, 14, 8, 12, OUT); R(29, 15, 6, 10, '#6a98c8'); R(26, 28, 12, 1, '#c0b8a0'); win(14, 52, 6, 14, '#78a8d8'); win(44, 52, 6, 14, '#78a8d8'); R(26, 74, 12, 24, OUT); R(27, 75, 10, 23, '#6a4a30'); break; }
      case 'market': {
        R(4, 24, 104, 42, OUT); R(5, 25, 102, 40, '#e8d8b0'); gable(0, 4, 112, 22, '#b4553a', '#7c3826'); R(0, 24, 112, 2, OUT);
        for (let i = 0; i < 6; i++) { R(10 + i * 16, 36, 10, 28, OUT); R(11 + i * 16, 37, 8, 27, '#2a2036'); R(12 + i * 16, 38, 6, 26, i % 2 ? '#d8a860' : '#c86848'); }
        R(10, 32, 94, 4, '#c9a22e'); break; }
      case 'tower': {
        R(8, 14, 20, 94, OUT); R(9, 14, 18, 92, '#cfc6ae'); R(9, 14, 5, 92, '#e0d8c2');
        for (let y = 24; y < 100; y += 14) R(16, y, 4, 8, OUT);
        R(4, 6, 28, 10, OUT); R(5, 7, 26, 8, '#b8b0a0'); for (let x = 6; x < 30; x += 6) R(x, 2, 4, 6, '#b8b0a0'); R(14, 84, 8, 24, '#6a4a30'); break; }
      case 'townhouse': case 'townhouse2': {
        const wall = name === 'townhouse' ? '#e4dac6' : '#d4c8b0', rf = '#686c7c';
        R(3, 24, 44, 48, OUT); R(4, 25, 42, 46, wall); R(2, 12, 46, 14, OUT); R(3, 13, 44, 12, rf); R(3, 13, 44, 3, '#8a8e9e');
        R(10, 6, 6, 8, OUT); R(11, 7, 4, 6, '#a8602c');
        for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) win(8 + i * 13, 29 + r * 14, 6, 9, '#a8d0ee');
        R(20, 56, 10, 16, OUT); R(21, 57, 8, 15, '#2f4a6a'); break; }
      case 'palazzo': {
        R(4, 20, 62, 58, OUT); R(5, 21, 60, 56, '#d8a070'); R(5, 21, 60, 3, '#e8b88c'); R(2, 10, 66, 12, OUT); R(3, 11, 64, 10, '#c4552c'); R(3, 11, 64, 2, '#e07a4a');
        for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) { win(10 + i * 14, 28 + r * 16, 7, 11, '#7fb0d8'); R(8 + i * 14, 28 + r * 16, 1, 11, '#f4e4cc'); }
        R(28, 58, 14, 20, OUT); R(29, 59, 12, 19, '#4a3020'); break; }
      case 'olive': { g.fillStyle = '#7a8a5a'; g.beginPath(); g.arc(12, 11, 10, 0, 7); g.fill(); g.fillStyle = '#9aaa72'; g.fillRect(6, 6, 6, 4); R(10, 18, 4, 8, '#5a4a3a'); break; }
      default: R(0, 0, w, h, '#f0f'); break;
    }
    return c;
  }
  const url = name => (cache[name] || (cache[name] = make(name).toDataURL('image/png')));
  return { url, SIZE };
})();
