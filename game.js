/* E2 World 2D: the game. A top-down walk, drive and boat ride across the E2 island. */
(() => {
  'use strict';
  const A = E2Art, C = E2Chars, W = E2World, T = 16, K = A.classes;
  const $ = s => document.querySelector(s);
  const cv = $('#game'), sg = cv.getContext('2d');
  let g = sg;
  /* The world renders into an offscreen canvas at game resolution and is
     blitted to the screen once per frame (review item 12); name tags are
     drawn afterwards, straight onto the screen canvas. */
  const wcv = document.createElement('canvas'), wg = wcv.getContext('2d');
  const MAIN = ['dave', 'harsh', 'sam', 'sally', 'dinesh', 'chadwick', 'jishal'], FACES = ['dave', 'harsh', 'sam', 'sally', 'dinesh', 'chadwick', 'marty', 'jen', 'jah'];
  let Z = 3, VW = 400, VH = 230, M = null, WW = 0, WH = 0;
  let zoomF = parseFloat(localStorage.getItem('e2w2d-zoom')) || 1; // Cmd +/-/0 view zoom

  /* ---------- save ---------- */
  const S = { id: null, x: W.START[0], y: W.START[1], found: [], met: [], sound: true, done: false };
  try { Object.assign(S, JSON.parse(localStorage.getItem('e2world2d') || '{}')); } catch (e) {}
  /* the Nov 23 2026 west ocean extension moved every world x by +576: shift a saved position once (Dave's call: grow the ocean 15% west) */
  try { const wv = localStorage.getItem('e2w2d-wv'); if (wv !== '2') { if (S.id) S.x += wv === '1' ? 576 : 1152; localStorage.setItem('e2w2d-wv', '2'); } } catch (e) {}
  /* ---------- who are you, really: Discord login (e2-auth) ----------
     Character selection is OPEN: anyone can play as anyone, no locks, no
     grayed-out cards. (Dave's call, Nov 21 2026, reversing the Nov 20
     lockdown.) The Discord login still verifies identity against
     openarcade-api /api/session, and the things tied to the ACCOUNT stay
     tied to it, not to the picked character: the Tippy wallet and the
     Welcome Coin pay the logged-in account, inventory syncs only when you
     play as your own character, and the Builder Hammer is granted only to
     Dave's and Harsh's verified accounts. */
  const REAL_IDS = { dave: '1559894536560316533', harsh: '868036806585761823', sam: '1561759370096803942' };
  const AUTH_API = 'https://openarcade-api.dlaneycreative.workers.dev';
  const AUTH_BASE = 'https://e2-auth.dlaneycreative.workers.dev';
  let auth = null, authPending = true, wantStart = null;
  window.E2Verified = () => auth;
  window.E2Login = () => authLogin();
  function charLocked(id) { return false; } // selection is open for everyone (Dave, Nov 21 2026); identity checks live at the wallet, sync and hammer, not at the pick screen
  function ssoBridge(type, replyType, budgetMs) {
    return new Promise(resolve => {
      let done = false; const iframe = document.createElement('iframe');
      iframe.style.display = 'none'; iframe.setAttribute('aria-hidden', 'true');
      const finish = v => { if (done) return; done = true; removeEventListener('message', onMsg); if (iframe.parentNode) iframe.parentNode.removeChild(iframe); resolve(v); };
      const onMsg = ev => { if (ev.origin !== AUTH_BASE) return; const d = ev.data || {}; if (d.type === replyType) finish(d); };
      addEventListener('message', onMsg);
      iframe.addEventListener('load', () => { try { iframe.contentWindow.postMessage({ type }, AUTH_BASE); } catch (e) {} });
      iframe.src = AUTH_BASE + '/auth/bridge';
      (document.body || document.documentElement).appendChild(iframe);
      setTimeout(() => finish(null), budgetMs);
    });
  }
  const ssoFetchToken = () => ssoBridge('e2-sso:get', 'e2-sso:token', 3500).then(d => (d && typeof d.token === 'string') ? d.token : '');
  function discName() { if (!auth || !auth.name) return ''; const w = String(auth.name).split(/\s+/).find(t => /[A-Za-z0-9]/.test(t)) || ''; const n = w.slice(0, 16); return n ? n.charAt(0).toUpperCase() + n.slice(1) : ''; }
  function updateAuthUI() {
    const line = $('#authLine'), btn = $('#authBtn');
    if (line) line.textContent = auth ? ('Logged in as ' + auth.name + '.') : 'Pick anyone you like. Log in with Discord for your Tippy wallet.';
    if (btn) btn.textContent = auth ? 'Log out' : 'Log in with Discord';
  }
  async function authVerify(tok) {
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 8000);
      const r = await fetch(AUTH_API + '/api/session', { headers: { Authorization: 'Bearer ' + tok }, signal: ctl.signal });
      clearTimeout(to);
      if (!r.ok) throw new Error('bad session');
      const data = await r.json(), uid = String((data.profile || {}).uid || '');
      const charId = Object.keys(REAL_IDS).find(k => REAL_IDS[k] === uid) || null;
      auth = { uid, charId, name: (data.profile || {}).global_name || (data.profile || {}).username || 'player', tok };
      pullInv(); // a login that lands after start still merges the profile inventory before anything pushes
    } catch (e) { auth = null; try { localStorage.removeItem('oa_token'); } catch (err) {} return false; }
    authPending = false; updateAuthUI();
    if (window.E2PaintTippy) window.E2PaintTippy();
    if (!$('#title').hidden) title();
    if (wantStart && !charLocked(wantStart)) { const w = wantStart; wantStart = null; start(w); }
    return true;
  }
  async function authBoot() {
    let tok = '';
    const m = /#t=([^&]+)/.exec(location.hash || '');
    if (m) { tok = decodeURIComponent(m[1]); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
    if (!tok) { try { tok = localStorage.getItem('oa_token') || ''; } catch (e) {} }
    if (tok) { try { localStorage.setItem('oa_token', tok); } catch (e) {} if (await authVerify(tok)) return; }
    const hub = await ssoFetchToken();
    if (hub) { try { localStorage.setItem('oa_token', hub); } catch (e) {} if (await authVerify(hub)) return; }
    authPending = false; updateAuthUI();
  }
  function authLogin() {
    const pop = window.open(AUTH_BASE + '/auth/login?to=openarcade', 'e2login', 'width=520,height=660');
    let tries = 0;
    const iv = setInterval(async () => {
      tries++;
      if (tries > 48 || (pop && pop.closed && tries > 20)) { clearInterval(iv); return; }
      const tok = await ssoFetchToken();
      if (tok) { clearInterval(iv); try { localStorage.setItem('oa_token', tok); } catch (e) {} if (pop && !pop.closed) { try { pop.close(); } catch (err) {} } if (await authVerify(tok)) banner('Logged in as ' + auth.name, 'Welcome back', 2400); }
    }, 2500);
  }
  function authLogout() {
    auth = null; wantStart = null;
    try { localStorage.removeItem('oa_token'); } catch (e) {}
    ssoBridge('e2-sso:clear', 'e2-sso:cleared', 1200);
    updateAuthUI();
    if (window.E2PaintTippy) window.E2PaintTippy();
  }
  function pickChar(id) { start(id); } // everyone is selectable, always (Dave, Nov 21 2026)

  const save = () => { try { localStorage.setItem('e2world2d', JSON.stringify(S)); } catch (e) {} };

  /* ---------- sound ---------- */
  let AC = null; const music = $('#music');
  function tone(f, d, type = 'square', v = .05, slide = 0) {
    if (!S.sound) return; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const o = AC.createOscillator(), a = AC.createGain(), t = AC.currentTime; o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d); a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(a); a.connect(AC.destination); o.start(t); o.stop(t + d); } catch (e) {}
  }
  const sfx = { talk: () => tone(520 + Math.random() * 120, .05, 'square', .025), door: () => { tone(220, .12, 'triangle', .08); setTimeout(() => tone(330, .14, 'triangle', .08), 90); }, car: () => tone(110, .3, 'sawtooth', .05, 120), out: () => tone(240, .15, 'sawtooth', .04, -120), found: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, .18, 'square', .05), i * 90)), meet: () => [659, 880].forEach((f, i) => setTimeout(() => tone(f, .14, 'triangle', .08), i * 100)), win: () => [523, 659, 784, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, .22, 'square', .05), i * 130)) };
  function setSound(on) { S.sound = on; $('#bSound').classList.toggle('off', !on); try { if (on && playing) { music.volume = .32; music.play().catch(() => {}); } else music.pause(); } catch (e) {} save(); }
  /* One shared audio context for every file (review item F): shop and
     castle sounds used to spin up their own contexts and ignore the mute.
     E2Audio.ctx() returns the shared context, or null when sound is off. */
  window.E2Audio = { ctx() { if (!S.sound) return null; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; } catch (e) { return null; } } };

  /* ---------- world set-up ---------- */
  let rects = [], rectGrid = new Map(), treeGrid = new Map(), statics = [], cars = [], npcs = [], doors = [], grounds = [], spots = [];
  /* extra art: painted scenes and rooms, and extras.webp (56 x 53 cells: row 0 the dirt bike in 8 directions, rows 1 and 2 Rex the dino) */
  const imgCache = new Map();
  const imgSrc = n => (window.E2ART && window.E2ART[n]) || n;
  const img = n => {
    const src = imgSrc(n);
    let i = imgCache.get(src);
    if (i && !(i.complete && i.naturalWidth === 0)) return i;
    i = new Image();
    i.src = src;
    imgCache.set(src, i);
    return i;
  };
  const ok = i => i && i.complete && i.naturalWidth > 0, EW = 56, EH = 53, extras = img('extras.webp'), animals = img('animals.webp');
  function ensureRoomBg(r) {
    if (!r || !r.bg) return;
    if (ok(r.im)) return;
    if (r.im && !r.im.complete) return;
    const tries = r._bgTries || 0;
    if (tries >= 5) return;
    if (r._bgNext && performance.now() < r._bgNext) return;
    r._bgTries = tries + 1;
    r._bgNext = performance.now() + 350 * r._bgTries;
    imgCache.delete(imgSrc(r.bg));
    r.im = img(r.bg);
  }

  const mkSpot = (q, ox, oy, k, src, rm) => ({ x: ox + q[0] * k, y: oy + q[1] * k, r: q[2], label: q[3], what: q[4], name: q[5], lines: q[6], li: 0, fs: q[7], meet: q[8], snd: q[9], k, src, room: rm });
  function spotFace(sp) { if (sp.name === 'me') return face(S.id); if (typeof sp.fs === 'string') return face(sp.fs); if (sp.fc || !sp.fs || !ok(sp.src.im)) return sp.fc || ''; const [c, cg] = A.mk(108, 108), [x, y, w, h] = sp.fs, kk = sp.src.im.naturalWidth / sp.src.ref[0], s = Math.min(108 / w, 108 / h); cg.fillStyle = '#2a2440'; cg.fillRect(0, 0, 108, 108); cg.drawImage(sp.src.im, x * kk, y * kk, w * kk, h * kk, (108 - w * s) / 2, (108 - h * s) / 2, w * s, h * s); return sp.fc = c.toDataURL(); }
  const FARMROW = { chicken: 0, cow: 1, pig: 2, sheep: 3, llama: 4 };   // llama row 4 does not exist in animals.webp: drawCritter draws it from the llama prop instead
  const critterFaceCache = {}; function critterFace(kind) { kind = kind || 'dino'; if (critterFaceCache[kind] !== undefined) return critterFaceCache[kind]; let url = ''; if (kind === 'dino') { if (ok(extras)) { const [c, cg] = A.mk(108, 108); cg.fillStyle = '#8fd0f6'; cg.fillRect(0, 0, 108, 108); cg.fillStyle = '#6fc24e'; cg.fillRect(0, 78, 108, 30); cg.drawImage(extras, 6, EH + 8, 44, 44, 0, 0, 108, 108); url = c.toDataURL(); } } else if (FARMROW[kind] !== undefined && ok(animals)) { const [c, cg] = A.mk(108, 108); cg.fillStyle = '#8fd0f6'; cg.fillRect(0, 0, 108, 108); cg.fillStyle = '#6fc24e'; cg.fillRect(0, 78, 108, 30); cg.drawImage(animals, 0, FARMROW[kind] * 32, 32, 32, 11, 8, 86, 86); url = c.toDataURL(); } critterFaceCache[kind] = url; return url; }
  const cellKey = (cx, cy) => cx * 4096 + cy;
  function addRect(x, y, w, h, o) { const r = Object.assign({ x, y, w, h }, o); rects.push(r); for (let cx = (x >> 6); cx <= ((x + w) >> 6); cx++) for (let cy = (y >> 6); cy <= ((y + h) >> 6); cy++) { const k = cellKey(cx, cy); let a = rectGrid.get(k); if (!a) rectGrid.set(k, a = []); a.push(r); } return r; }
  const tileAt = (x, y) => { const tx = x >> 4, ty = y >> 4; return tx < 0 || ty < 0 || tx >= M.w || ty >= M.h ? 0 : M.tiles[ty * M.w + tx]; };
  const inWalk = (x, y) => { const ws = W.WALKABLE; for (let i = 0; i < ws.length; i++) { const r = ws[i]; if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return true; } return false; };
  function rectHit(x, y) { const a = rectGrid.get(cellKey(x >> 6, y >> 6)); if (a) for (const r of a) if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return r; return null; }
  function treeHit(x, y, rad) { const cx = x >> 5, cy = y >> 5; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = treeGrid.get(cellKey(cx + i, cy + j)); if (a) for (const t of a) if (!treeIsDown(t) && (t[0] - x) ** 2 + (t[1] - y) ** 2 < rad * rad) return true; } return false; }
  /* Run-over trees (Dave, Nov 22 2026): the monster truck and Rex flatten trees flat; a flattened tree stops blocking and regrows after 30 seconds. */
  /* the flatten time rides on the tree itself (t[3]): no Map, no string keys (review item 9) */
  function treeIsDown(t) { const u = t[3]; if (!u) return false; if (Date.now() - u > 30000) { t[3] = 0; return false; } return true; }
  function flattenTrees(x, y, R) { const cx = x >> 5, cy = y >> 5, now = Date.now(); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const a = treeGrid.get(cellKey(cx + i, cy + j)); if (a) for (const t of a) { if (Math.abs(t[0] - x) < R && Math.abs(t[1] - y) < R * .8 && !treeIsDown(t)) { t[3] = now; if (Math.hypot(t[0] - P.x, t[1] - P.y) < 230) tone(120, .1, 'triangle', .12, -60); } } } }

  let room = null; // null = the island, else a room from W.ROOMS
  let swimOK = false; // true only while the player's own on-foot move is tested: the player can swim, NPCs and critters cannot
  let carOK = false; // true only while a mover's own move is tested and that mover is already inside a vehicle's box: it can always walk out (the ferry dock trap, Dave, Nov 22 2026)
  function inWater(x, y) { if (!room || !room.waterW) return false; for (const r of room.waterW) if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return true; return false; }
  function solid(x, y, mode) { // mode: 0 walking, 1 driving, 2 boat
    x = Math.floor(x); y = Math.floor(y);
    if (room && room.walk) { const tx = x >> 4, ty = y >> 4; if (tx < 0 || ty < 0 || tx >= room.w || ty >= room.h || !room.walk[ty * room.w + tx] || room.walk[ty * room.w + tx] === 4) return true; for (const r of room.solids) if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return true; return false; }
    if (room) { const I = room.in || [16, 40, 16]; if (x < I[0] || y < I[1] || x >= room.w * T - I[2] || y >= room.h * T - 4) return !(y >= room.h * T - 4 && y < room.h * T + 6 && Math.abs(x - (room.dx || room.w * 8)) < (room.exitW || 30)); if (room.waterW) for (const r of room.waterW) if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return !(mode === 0 && swimOK); for (const r of room.solids) if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return true; if (room.walls) for (const [wx, wy, ww, wh] of room.walls) if (x >= wx && x < wx + ww && y >= wy && y < wy + wh + 4) return true; return false; }
    const c = tileAt(x, y), walk = inWalk(x, y);
    if (mode === 3) return x < 8 || y < 8 || x > WW - 8 || y > WH - 8;
    if (mode === 2) return !(c <= K.LAKE) || walk || !!rectHit(x, y) || x < 8 || y < 8 || x > WW - 8 || y > WH - 8;
    if (mode === 0 && swimOK && (x < 8 || y < 8 || x > WW - 8 || y > WH - 8)) return true;
    if (!walk && (c >= K.ROCK || (c <= K.LAKE && !(mode === 0 && swimOK && !(window.E2Euro && E2Euro.ferryNoSwim && E2Euro.ferryNoSwim(x, y)))))) return true;
    if (rectHit(x, y)) return true;
    return mode ? false : treeHit(x, y, 4); // cars slip between the trees, so the whole island is drivable
  }
  const DIRNAMES = ['down', 'left', 'right', 'up'];
  const CORN8 = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]];
  function carAt(x, y, except) { for (const c of cars) { if (c === except || c.room !== room) continue; const spr = c.spr[DIRNAMES[c.dir]] || c.spr.down, hw = Math.max(9, (spr.width >> 1) - 3), hh = Math.max(7, (spr.height >> 1) - 5); if (Math.abs(x - c.x) < hw && Math.abs(y - (c.y - 5)) < hh) return c; } return null; }
  function carBoxHit(x, y, hw, hh, self) { for (const c of cars) { if (c === self || c.room !== room) continue; if (self && (self.kind === 'monster' || self.kind === 'dino') && !c.remote && !c.boat && !c.balloon && !c.fly && c.kind !== 'ferry' && c.kind !== 'monster' && c.kind !== 'foodtruck') continue; // monster trucks and Rex the T-Rex roll OVER smaller vehicles instead of stopping on them (Dave, Nov 23 2026): flattenCarsAt does the squashing; only monsters, the food truck, the plane, boats and the ferry stay solid
  const spr = c.spr[DIRNAMES[c.dir]] || c.spr.down, hw2 = Math.max(9, (spr.width >> 1) - 3), hh2 = Math.max(7, (spr.height >> 1) - 5); if (Math.abs(x - c.x) < hw + hw2 && Math.abs(y - (c.y - 5)) < hh + hh2) return true; } return false; }
  function blocked(x, y, hw, hh, mode, self) { if (mode === 2 && self && self.kind === 'sailboat') { const diag = self.ix !== undefined && self.v > 2 && Math.abs(self.ix) > .25 && Math.abs(self.iy) > .25; hw = diag ? 31 : (self.dir === 1 || self.dir === 2 ? 35 : 9); hh = diag ? 31 : (self.dir === 1 || self.dir === 2 ? 9 : 35); } for (let i = 0; i < 8; i++) { const px = x + CORN8[i][0] * hw, py = y + CORN8[i][1] * hh; if (solid(px, py, mode)) return true; if (mode !== 3 && !room && cartHit(px, py)) return true; } if (mode !== 3 && !room && !carOK && carBoxHit(x, y, hw, hh, self)) return true; return false; }
  function freeSpot(x, y, hw, hh, mode, self, max = 160) { if (!blocked(x, y, hw, hh, mode, self)) return [x, y]; for (let r = 8; r <= max; r += 8) for (let a = 0; a < 16; a++) { const px = x + Math.cos(a * Math.PI / 8) * r, py = y + Math.sin(a * Math.PI / 8) * r; if (!blocked(px, py, hw, hh, mode, self)) return [Math.round(px), Math.round(py)]; } return null; }

  function setup(map) {
    const dec = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
    M = { w: map.w, h: map.h, tiles: dec(map.tiles), band: dec(map.band), rail: map.rail, decals: W.DECALS.concat(W.WALLS.map(([x, y, w, h]) => ({ t: 'wall', x, y, w, h }))) };
    { /* keep the island drivable: a gravel cutting follows the railway through the mountains, and stray boulders become grass */
      const tl = M.tiles, w = M.w, h = M.h;
      for (const [x, y] of M.rail) { const tx = x >> 4, ty = y >> 4; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = tx + dx, Y = ty + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && tl[Y * w + X] >= K.ROCK) tl[Y * w + X] = K.PATH; } }
      const seen = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) if (tl[i] >= K.ROCK && !seen[i]) { const q = [i]; seen[i] = 1; for (let n = 0; n < q.length; n++) { const c = q[n], cx = c % w; for (const d of [-1, 1, -w, w]) { const o = c + d; if (o < 0 || o >= w * h || (d === -1 && cx === 0) || (d === 1 && cx === w - 1)) continue; if (tl[o] >= K.ROCK && !seen[o]) { seen[o] = 1; q.push(o); } } } if (q.length < 260 && !q.some(c => (c % w) >= 312 || ((c / w) | 0) >= 160)) for (const c of q) tl[c] = K.GRASS; }
    }
    for (const s of W.SCENES) { // painted scenes: the ground under them is made walkable, and their trees are cleared like any decal
      const k = s.w / s.ref[0]; M.decals.push({ t: 'scene', x: s.x, y: s.y, w: s.w, h: s.h });
      for (let ty = s.y >> 4; ty <= (s.y + s.h) >> 4; ty++) for (let tx = s.x >> 4; tx <= (s.x + s.w) >> 4; tx++) { const i = ty * M.w + tx; if (M.tiles[i] <= K.LAKE || M.tiles[i] >= K.ROCK) M.tiles[i] = K.GRASS; }
      for (const [x, y, w, h] of s.solids) addRect(Math.round(s.x + x * k), Math.round(s.y + y * k), Math.round(w * k), Math.round(h * k));
      if (s.door) doors.push({ x: Math.round(s.x + s.door[0] * k), y: Math.round(s.y + s.door[1] * k), b: { enter: s.door[2], label: s.door[3] } });
      s.im = img(s.img); grounds.push(s); for (const q of s.spots || []) spots.push(mkSpot(q, s.x, s.y, k, s, null));
    }
    { /* Resort Island (Dave, Nov 23 2026): the SCENES pass made the whole painting rect walkable; shape it back to the
         painting's own alpha (the scene mask, one bit per tile, row-major from the rect's first tile): open water where
         the painting is transparent, the villa pool stays swimmable. The island sits in the open ocean added by the Nov 23 west
         extensions (grown twice), so boats reach it by open water, no channel. */
      const RS = W.SCENES.find(s => s.id === 'resort');
      if (RS && RS.mask) {
        const mb = dec(RS.mask), tx0 = RS.x >> 4, ty0 = RS.y >> 4, tw = ((RS.x + RS.w - 1) >> 4) - tx0 + 1, th = ((RS.y + RS.h - 1) >> 4) - ty0 + 1;
        for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
          const n = ty * tw + tx, bit = (mb[n >> 3] >> (7 - (n & 7))) & 1, i = (ty0 + ty) * M.w + tx0 + tx, px = (tx0 + tx) * 16 + 8, py = (ty0 + ty) * 16 + 8;
          const inPool = px >= RS.x + 298 && px < RS.x + 559 && py >= RS.y + 202 && py < RS.y + 266;
          if (inPool) M.tiles[i] = K.LAKE;
          else if (!bit && M.tiles[i] === K.GRASS) M.tiles[i] = K.OCEAN;
        }
        const ex = tx0 + tw; // the SCENES pass paints one column past the mask grid on the east side; clear it back to open water (Dave, Nov 23 2026: the dumb green strip east of Resort Island)
        for (let ty = ty0; ty <= ((RS.y + RS.h) >> 4); ty++) { const i = ty * M.w + ex; if (M.tiles[i] === K.GRASS) M.tiles[i] = K.OCEAN; }
      }
    }
    { /* a sandy shore path west of the Arcade, so you can walk all the way around it (Dave, Nov 18; tiles moved +72 by the two Nov 23 2026 west ocean extensions) */
      for (let ty = 62; ty <= 80; ty++) for (let tx = 88; tx <= 91; tx++) { const i = ty * M.w + tx; if (M.tiles[i] <= K.LAKE) M.tiles[i] = K.SAND; } }
    WW = M.w * T; WH = M.h * T; A.setMap(M);
    for (const b of W.BUILDINGS) {
      if (b.solids) for (const [sx, sy, sw, sh] of b.solids) addRect(b.x + sx, b.y + sy, sw, sh); else addRect(b.x, b.y + 6, b.w, b.h - 6); // a building can carry its own solids so transparent parts of its art stay walkable (E2 Radio's antenna, Dave, Nov 20 2026)
      const spr = b.src ? null : b.stage ? A.stage(b.w, b.h) : A.building(b);
      const bImg = b.img ? img(b.img) : null;
      statics.push({
        y: b.y + b.h,
        draw: () => {
          if (b.src) { /* a picture cut out of a sprite sheet (Euroville 2): crisp pixels */
            if (bImg && ok(bImg)) g.drawImage(bImg, b.src[0], b.src[1], b.src[2], b.src[3], b.x - cam.x, b.y - cam.y, b.w, b.h);
          } else if (bImg && ok(bImg)) {
            g.imageSmoothingEnabled = true;
            g.drawImage(bImg, b.x - cam.x, b.y - cam.y, b.w, b.h);
            g.imageSmoothingEnabled = false;
          } else {
            g.drawImage(spr.c, b.x + spr.ox - cam.x, b.y + spr.oy - cam.y);
          }
        },
        x0: b.x,
        x1: b.x + b.w,
        y0: b.y - 40
      });
      if (b.enter) doors.push({ x: b.x + (b.door === undefined ? b.w >> 1 : b.door), y: b.y + b.h, b }); else if (b.house || b.door !== null && !b.stage) doors.push({ x: b.x + (b.door === undefined ? b.w >> 1 : b.door), y: b.y + b.h, b, closed: true });
    }
    for (const [x, y, w, h] of W.WALLS) addRect(x, y, w, h);
    for (const [name, x, y, sw, sh, fr] of W.PROPS) {
      const spr = A.prop(name, fr || 0), flat = !sw && name !== 'gazebo', anim = (name === 'fountain' || name === 'dutchWindmill' || name === 'windmill') ? [A.prop(name, 0), A.prop(name, 1)] : null;
      if (sw) addRect(x + ((spr.width - sw) >> 1), y + spr.height - sh - 2, sw, sh);
      if (name === 'gazebo') { addRect(x + 4, y + 40, 4, 6); addRect(x + 42, y + 40, 4, 6); }
      statics.push({ y: flat ? y : y + spr.height - 2, draw: () => g.drawImage(anim ? anim[wf] : spr, x - 1 - cam.x, y - 1 - cam.y), x0: x, x1: x + spr.width, y0: y });
    }
    for (const t of map.trees) { const tx = t[0], ty = Math.min(M.h * T - 1, t[1]); if (rectHit(tx, ty) || rectHit(tx, ty - 10) || M.decals.some(d => tx > d.x - 10 && tx < d.x + d.w + 10 && ty > d.y - 6 && ty < d.y + d.h + 12) || railNear(tx, ty, 16) || (tx >= 272 && tx <= 424 && ty >= 988 && ty <= 1078) || (tx >= 272 && tx <= 330 && ty > 1078 && ty <= 1284)) continue; const e = [tx, ty, t[2] * 2 + ((tx * 7 + ty) & 1)], k = cellKey(tx >> 5, ty >> 5); let a = treeGrid.get(k); if (!a) treeGrid.set(k, a = []); a.push(e); }
    for (const [name, kind, body, accent, x, y, home] of W.VEHICLES) { let bCol = body, aCol = accent; if (kind === 'monster' && name === "Sam's Monster Truck") { try { const sc = JSON.parse(localStorage.getItem('e2w2d-monster-customs')); if (sc && sc.body) { bCol = sc.body; if (sc.accent) aCol = sc.accent; } } catch (e) {} } const boat = kind === 'boat' || kind === 'ferry' || kind === 'cigarette' || kind === 'sailboat', c = { id: cars.length, name, kind, boat, balloon: kind === 'balloon', fly: kind === 'plane', x, y, dir: 2, v: 0, body: bCol, accent: aCol, spr: kind === 'sailboat' ? A.sailboat() : kind === 'ferry' ? A.ferry(body) : kind === 'cigarette' ? A.cigarette(bCol, aCol) : kind === 'plane' ? A.plane(bCol, aCol) : kind === 'tractor' ? A.tractor(bCol, aCol) : boat ? A.boat(bCol) : kind === 'balloon' ? A.balloon() : A.car(kind, bCol, aCol), room: home ? W.ROOMS[home] : null }; if (!home) { const p = freeSpot(x, y - 5, 9, 7, boat ? 2 : 1, c); if (p) { c.x = p[0]; c.y = p[1] + 5; } } cars.push(c); }
    const ft0 = cars.find(c => c.kind === 'foodtruck'); if (ft0) ft0.dir = 1;   // Raj's truck parks facing left, the way its painting faces (its sign reads correctly that way)
    const fy0 = cars.find(c => c.kind === 'ferry'); if (fy0) fy0.dir = 1;   // the ferry moors bow west at the end of the West Dock
    const fyE = cars.find(c => c.name === 'Euroville Ferry');
    if (fyE) { fyE.scripted = true; fyE.dir = 2; fyE.x = 5060; fyE.y = 1705; if (window.E2Euro && E2Euro.bindFerry) E2Euro.bindFerry(fyE); }
    for (const id in W.ROOMS) { const r = W.ROOMS[id]; r.id = id; r.solids = []; if (r.bg) { const k = r.pw / r.ref[0]; r.w = r.pw / T; r.h = r.ph / T; r.im = null; r.in = r.inset.map(v => v * k); for (const [x, y, w, h] of r.rects) r.solids.push({ x: x * k, y: y * k, w: w * k, h: h * k }); if (r.water) r.waterW = r.water.map(([x, y, w, h]) => ({ x: x * k, y: y * k, w: w * k, h: h * k })); for (const q of r.spots || []) spots.push(mkSpot(q, 0, 0, k, r, r)); } if (!r.bg) for (const q of r.spots || []) spots.push(mkSpot(q, 0, 0, 1, r, r)); r.items = r.props.map(([name, x, y, sol, fr]) => { const spr = (name === 'missionBoard' && window.E2Delivery && E2Delivery.boardSprite) ? E2Delivery.boardSprite() : A.prop(name === 'missionBoard' ? 'missionsBoard' : name, fr || 0); if (name === 'picnicTree' || name === 'pineTree') r.solids.push({ x: x + (spr.width >> 1) - 5, y: y + spr.height - 12, w: 10, h: 10 }); else if (name === 'skyPond') r.solids.push({ x: x + 4, y: y + 8, w: spr.width - 8, h: spr.height - 12 }); else if (name === 'skyCastle') { r.solids.push({ x: x + 5, y: y + 30, w: 70, h: 110 }); r.solids.push({ x: x + spr.width - 75, y: y + 30, w: 70, h: 110 }); r.solids.push({ x: x + 60, y: y + 20, w: spr.width - 120, h: 50 }); } else if (sol) r.solids.push({ x: x + 1, y: y + Math.max(4, spr.height - 14), w: spr.width - 4, h: Math.min(spr.height - 4, 12) }); return { name, x, y, spr, flat: name === 'rug' || name === 'stageIn' || name === 'picnicBlanket' || name === 'picnicFood', top: name === 'chand' || name === 'lanterns', anim: name === 'turntables' || name === 'onair' || name === 'tv' || name === 'windmill' || name === 'fountain' || name === 'portal' || name === 'lanterns' || name === 'skyWell' || name === 'chime' || name === 'zeldaTorch' ? [A.prop(name, 0), A.prop(name, name === 'portal' ? 2 : 1)] : null }; }); }
    if (W.ROOMS.skycastle) {
      if (!W.ROOMS.skycastle.im) W.ROOMS.skycastle.im = img('room-skycastle.jpg?v=3');
      let pIdx = 1, cIdx = 0;
      const cNames = ['zelda_chest_sword', 'zelda_chest_heart', 'zelda_chest_triforce'];
      for (const it of (W.ROOMS.skycastle.items || [])) {
        if (it.name === 'zeldaPot') it._potId = 'zelda_pot_' + (pIdx++);
        if (it.name === 'zeldaChest') it._chestId = cNames[cIdx++];
      }
    }
    if (W.ROOMS.orangestore && !W.ROOMS.orangestore.im) {
      W.ROOMS.orangestore.im = img('room-orange.jpg');
    }
    if (W.ROOMS.sky) { const s = W.ROOMS.sky; s.solids.push({ x: s.px - 10, y: s.py - 4, w: 20, h: 8 }); if (s.bx != null) s.solids.push({ x: s.bx - 10, y: s.by - 4, w: 20, h: 8 }); }
    { const [px, py] = W.PORTAL; addRect(px - 10, py - 4, 20, 8);
      statics.push({ y: py + 8, x0: px - 22, x1: px + 22, y0: py - 36, draw: () => { const spr = A.prop('portal', (S.skyOpen || skyCount() >= 4) ? 1 + wf : 0); g.drawImage(spr, px - (spr.width >> 1) - cam.x, py - spr.height + 10 - cam.y); } }); }
    setTimeout(() => { for (const id in W.ROOMS) { const r = W.ROOMS[id]; if (r.bg && !r.im) r.im = img(r.bg); } }, 20000); // interiors warm up late: exteriors first, fast boot (Dave)


    if (W.SPOTS) for (const s of W.SPOTS) spots.push(s);
    railSetup();
  }
  function railNear(x, y, d) { for (const p of M.rail) if (Math.abs(p[0] - x) < d && Math.abs(p[1] - y) < d) return true; return false; }

  /* ---------- the E2 Express: runs the loop, waits at each stop. E to board, E to hop off. ---------- */
  const TR = { s: 0, v: 0, len: 0, cum: [], stops: [], next: 0, wait: 6, cars: [], at: null };
  function railSetup() {
    const r = M.rail, n = r.length; TR.cum = [0]; for (let i = 0; i < n; i++) { const b = r[(i + 1) % n]; TR.cum.push(TR.cum[i] + Math.hypot(b[0] - r[i][0], b[1] - r[i][1])); } TR.len = TR.cum[n];
    for (const [name, x, y] of W.STOPS) { let bi = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = Math.hypot(r[i][0] - x, r[i][1] - y); if (d < bd) { bd = d; bi = i; } } TR.stops.push({ name, s: TR.cum[bi], x: r[bi][0], y: r[bi][1] }); }
    TR.stops.sort((a, b) => a.s - b.s); const st = TR.stops.findIndex(q => q.name === W.STOPS[0][0]); TR.s = TR.stops[st].s; TR.at = TR.stops[st]; TR.next = (st + 1) % TR.stops.length;
    const cols = [['#c8384a', 1], ['#c8384a', 0], ['#2f6fe0', 0], ['#2f9a7a', 0]]; TR.cars = cols.map(([c, e]) => ({ spr: A.trainCar(c, e), x: 0, y: 0, o: 'r' })); trainPlace();
  }
  function railAt(d) { const r = M.rail, n = r.length; d = ((d % TR.len) + TR.len) % TR.len; let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (TR.cum[m] <= d) lo = m; else hi = m; } const a = r[lo], b = r[(lo + 1) % n], L = TR.cum[lo + 1] - TR.cum[lo] || 1, t = (d - TR.cum[lo]) / L; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / L, (b[1] - a[1]) / L]; }
  function trainPlace() { TR.cars.forEach((c, i) => { const [x, y] = railAt(TR.s - i * 51), [ax, ay] = railAt(TR.s - i * 51 + 22), [bx, by] = railAt(TR.s - i * 51 - 22), dx = ax - bx, dy = ay - by; c.x = x; c.y = y; const o = Math.abs(dx) >= Math.abs(dy) * (c.o === 'r' || c.o === 'l' ? .8 : 1.25) ? (dx > 0 ? 'r' : 'l') : (dy < 0 ? 'u' : 'd'); c.o = o; }); }
  function trainUpdate(dt) {
    const nx = TR.stops[TR.next], dist = ((nx.s - TR.s) % TR.len + TR.len) % TR.len;
    if (TR.at) { TR.wait -= dt; if (TR.wait <= 0) { TR.at = null; if (P.train || Math.hypot(P.x - TR.cars[0].x, P.y - TR.cars[0].y) < 260) { tone(784, .22, 'triangle', .06); setTimeout(() => tone(988, .3, 'triangle', .06), 200); } if (P.train) banner(nx.name, 'Next stop', 2200); } return; }
    const want = Math.min(165, Math.sqrt(2 * 70 * Math.max(0, dist - 1)) + 10); TR.v += Math.max(-140 * dt, Math.min(60 * dt, want - TR.v)); TR.s = (TR.s + TR.v * dt) % TR.len;
    if (dist < 2.5 || dist > TR.len - 4) { TR.s = nx.s; TR.v = 0; TR.at = nx; TR.wait = 7; TR.next = (TR.next + 1) % TR.stops.length; if (P.train) { banner(nx.name, 'Now arriving', 2400); sfx.door(); } }
    trainPlace();
  }
  let settleAt = [];
  function teleportFolks() { const folks = []; for (const n of npcs) if (!n.room) folks.push([n.x, n.y]); if (window.E2NetDbg && E2NetDbg.peers) for (const q of E2NetDbg.peers.values()) if ((q.w || '') === E2NetDbg.myW()) folks.push([q.x, q.y]); return folks; }
  // A peer's position can reach this client a beat after a teleport lands,
  // so recheck once shortly after arriving: if someone is standing in the
  // same spot after all, step aside to the nearest clear ground.
  function teleportSettle() {
    if (room || P.car || P.ride || P.mount || P.train) return;
    const folks = teleportFolks();
    if (folks.every(([fx, fy]) => Math.hypot(fx - P.x, fy - P.y) >= 16)) return;
    const clearOf = (px, py) => folks.every(([fx, fy]) => Math.hypot(fx - px, fy - py) >= 24);
    for (const r of [24, 36, 50, 68, 88]) for (let a = 0; a < 16; a++) { const cand = freeSpot(Math.round(P.x + Math.cos(a * Math.PI / 8) * r), Math.round(P.y + Math.sin(a * Math.PI / 8) * r), 5, 3, 0, null, 60); if (cand && clearOf(cand[0], cand[1])) { P.x = cand[0]; P.y = cand[1]; return; } }
  }
  function teleport(x, y) {
    let best = null, bd = 170; for (const q of W.PLACES) { const d = Math.hypot(q[2] - x, q[3] - y); if (d < bd && q[4]) { bd = d; best = q; } } if (best) { x = best[2]; y = best[3]; }
    P.train = false; if (P.car) { P.car.v = 0; P.car = null; } P.ride = null; P.mount = null; closePiano(); room = null;
    let p = freeSpot(Math.round(x), Math.round(y), 5, 3, 0, null, 900); if (!p) return;
    const folks = teleportFolks();
    const clearOf = (px, py) => folks.every(([fx, fy]) => Math.hypot(fx - px, fy - py) >= 24);
    if (!clearOf(p[0], p[1])) { outer: for (const r of [24, 36, 50, 68, 88]) for (let a = 0; a < 16; a++) { const cand = freeSpot(Math.round(x + Math.cos(a * Math.PI / 8) * r), Math.round(y + Math.sin(a * Math.PI / 8) * r), 5, 3, 0, null, 60); if (cand && clearOf(cand[0], cand[1])) { p = cand; break outer; } } }
    P.x = p[0]; P.y = p[1]; P.dir = 0; $('#map').hidden = true; sfx.door(); fade(); lastPlace = '';
    settleAt = [clock + 0.3, clock + 1.5];   // recheck twice only, not every frame for 2.5s (review item 13)
  }

  /* ---------- the piano: sit down and play. Keys A S D F G H J K L ---------- */
  const NOTES = [261.63, 293.66, 329.63, 349.23, 392, 440, 493.88, 523.25, 587.33], PKEYS = 'asdfghjkl'; let piano = null;
  function note(i) {
    try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); const t = AC.currentTime, a = AC.createGain(); a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(.24, t + .01); a.gain.exponentialRampToValueAtTime(.0001, t + 1.3); a.connect(AC.destination); for (const [mul, type, v] of [[1, 'triangle', 1], [2, 'sine', .35], [3, 'sine', .12]]) { const o = AC.createOscillator(), q = AC.createGain(); o.type = type; o.frequency.value = NOTES[i] * mul; q.gain.value = v; o.connect(q); q.connect(a); o.start(t); o.stop(t + 1.35); } } catch (e) {}
    const k = $('#keys').children[i]; if (k) { k.classList.add('on'); setTimeout(() => k.classList.remove('on'), 160); }
  }
  function openPiano(it) { piano = it; P.x = it.x + (it.spr.width >> 1); P.y = it.y + it.spr.height + 5; P.dir = 3; P.mv = false; $('#pianoUI').hidden = false; try { music.volume = .06; } catch (e) {} }
  function closePiano() { if (!piano) return; piano = null; $('#pianoUI').hidden = true; try { music.volume = .32; } catch (e) {} }
  [...$('#keys').children].forEach((k, i) => k.addEventListener('pointerdown', e => { note(i); e.preventDefault(); }));
  $('#pianoUp').addEventListener('pointerdown', e => { closePiano(); e.preventDefault(); });

  /* ---------- the big TV in La Oficina: the E2 Hub, where everyone sees their tasks ---------- */
  const HUB = 'https://e2.life/hub/';
  function openHub() { const h = $('#hub'); h.hidden = false; P.dir = 3; keys.clear(); const f = $('#hubFrame'); let tok = ''; try { tok = localStorage.getItem('oa_token') || ''; } catch (e) {} const want = HUB + (tok ? '#t=' + encodeURIComponent(tok) : ''); if (f.dataset.u !== want) { f.dataset.u = want; f.src = want; } f.hidden = false; sfx.door(); }
  function closeHub() { $('#hub').hidden = true; }
  $('#hubX').onclick = closeHub; $('#hub').addEventListener('pointerdown', e => { if (e.target.id === 'hub') closeHub(); });

  /* ---------- Henri's design board: the E2 design language, the look of every E2 page ---------- */
  const DESIGN = 'https://e2.life/designlanguage/';
  function openDesign() { const h = $('#design'); h.hidden = false; P.dir = 3; keys.clear(); const f = $('#designFrame'); if (!f.src) f.src = DESIGN; f.hidden = false; sfx.door(); }
  function closeDesign() { $('#design').hidden = true; }
  $('#designX').onclick = closeDesign; $('#design').addEventListener('pointerdown', e => { if (e.target.id === 'design') closeDesign(); });
  const PONG = 'https://openarcade.lol/pong/';
  function openPong() { const h = $('#pong'); h.hidden = false; P.dir = 3; keys.clear(); const f = $('#pongFrame'); const url = window.E2PongUrl ? E2PongUrl() : PONG; if (f.src !== url) f.src = url; f.hidden = false; sfx.door(); }
  function closePong() { $('#pong').hidden = true; }
  $('#pongX').onclick = closePong; $('#pong').addEventListener('pointerdown', e => { if (e.target.id === 'pong') closePong(); });
  const TIPPY = 'https://tippy.lol/';
  function openTippy() { const h = $('#tippy'); h.hidden = false; P.dir = 3; keys.clear(); const f = $('#tippyFrame'); if (!f.src) f.src = TIPPY; f.hidden = false; sfx.door(); }
  function closeTippy() { $('#tippy').hidden = true; }
  $('#tippyX').onclick = closeTippy; $('#tippy').addEventListener('pointerdown', e => { if (e.target.id === 'tippy') closeTippy(); });
  function openAtm() { const h = $('#atmOv'); $('#atmSub').textContent = 'Game wallet ₱' + (window.E2Wallet ? window.E2Wallet() : 0).toLocaleString('en-US') + ' · tips people send you in the game land here.'; if (window.E2PaintTippy) window.E2PaintTippy(); $('#atmName').textContent = localStorage.getItem('e2w2d-nick') || discName() || (C.CAST[S.id] || {}).name || 'Guest'; h.hidden = false; P.dir = 3; keys.clear(); sfx.door(); }
  function closeAtm() { $('#atmOv').hidden = true; }
  $('#atmX').onclick = closeAtm; $('#atmDone').onclick = closeAtm;
  $('#atmOv').addEventListener('pointerdown', e => { if (e.target.id === 'atmOv') closeAtm(); });
  /* ---------- Haddie's desk: Hiring HQ, where the hiring work lives ---------- */
  const HIRING = 'https://e2.life/hiringhq/';
  function openHiring() { const h = $('#hiring'); h.hidden = false; P.dir = 3; keys.clear(); const f = $('#hiringFrame'); if (!f.src) f.src = HIRING; f.hidden = false; sfx.door(); }
  function closeHiring() { $('#hiring').hidden = true; }
  $('#hiringX').onclick = closeHiring; $('#hiring').addEventListener('pointerdown', e => { if (e.target.id === 'hiring') closeHiring(); });
  /* ---------- Hank's desk: the partnership work ---------- */
  const PARTNER = 'https://openarcade.lol/partnerships/';
  function openPartner() { const h = $('#partner'); h.hidden = false; P.dir = 3; keys.clear(); const f = $('#partnerFrame'); if (!f.src) f.src = PARTNER; f.hidden = false; sfx.door(); }
  function closePartner() { $('#partner').hidden = true; }
  $('#partnerX').onclick = closePartner; $('#partner').addEventListener('pointerdown', e => { if (e.target.id === 'partner') closePartner(); });
  /* ---------- The desk browser: one big window the desks share ---------- */
  function openDesk(title, url) { const h = $('#deskOv'); h.hidden = false; P.dir = 3; keys.clear(); $('#deskTitle').textContent = title; const lk = $('#deskLink'); lk.href = url; const nk = $('#deskNoteLink'); nk.href = url; nk.textContent = url.replace('https://', ''); const f = $('#deskFrame'); let src = url, tok = ''; try { tok = localStorage.getItem('oa_token') || ''; } catch (e) {} if (tok && (url.indexOf('llamachat.lol') >= 0 || url.indexOf('e2.life') >= 0)) src = url + '#t=' + encodeURIComponent(tok); /* first-party pages take the game's login in the fragment, so the desk opens already signed in (Dave, Nov 22 2026) */ if (f.dataset.u !== src) { f.dataset.u = src; f.src = src; } f.hidden = false; sfx.door(); }
  function closeDesk() { $('#deskOv').hidden = true; }
  $('#deskX').onclick = closeDesk; $('#deskOv').addEventListener('pointerdown', e => { if (e.target.id === 'deskOv') closeDesk(); });
  /* The Orange Store script is heavy (it carries the product photos), so
     it loads on first use instead of at boot (review item E). */
  const orangeWaiters = [];
  let orangeLoading = false;
  function loadOrange(cb) {
    if (window.OrangeStore) { if (cb) cb(); return; }
    if (cb) orangeWaiters.push(cb);
    if (orangeLoading) return;
    orangeLoading = true;
    const sc = document.createElement('script'); sc.src = 'orangestore.js?v=2';
    sc.onload = () => { orangeLoading = false; const ws = orangeWaiters.splice(0); for (const f of ws) f(); };
    sc.onerror = () => { orangeLoading = false; orangeWaiters.length = 0; };
    document.head.append(sc);
  }
  /* ---------- E2 Customs: the Customize Truck button (Harsh, Nov 22 2026) ---------- */
  const customsBtn = $('#bCustoms');
  if (customsBtn) {
    customsBtn.onclick = () => {
      if (window.E2Customs) {
        const ov = $('#e2-customs-overlay');
        const bov = $('#e2-customs-bill-overlay');
        if (bov && !bov.hidden) { E2Customs.closeInvoice(); return; }
        if (ov && !ov.hidden) { E2Customs.close(); return; }
        E2Customs.open();
      }
    };
  }

  /* ---------- Clothes Store: the Pick Clothes button ---------- */
  const clothesBtn = $('#bClothes');
  if (clothesBtn) {
    clothesBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (window.E2Clothes) {
        const ov = $('#wardrobe-modal') || $('#clothes-modal');
        if (ov && (ov.classList.contains('open') || ov.classList.contains('active'))) return;
        window.E2Clothes.open('clothes_all');
      }
    });
  }

  /* ---------- team meetings in La Oficina: call one and the office crew gather round the rug ---------- */
  const MEET_SPOTS = { mike: [395, 128], dinesh: [426, 128], sam: [457, 128], sally: [395, 232], chadwick: [426, 232], henri: [457, 232] };
  const MEET_PATHS = { mike: [[600, 320], [600, 128]], dinesh: [[915, 255], [645, 255], [645, 128]], sam: [[640, 322], [640, 128]], sally: [[350, 245]], chadwick: [[500, 120], [500, 245]], henri: [[185, 125], [300, 125], [300, 250]] };
  let meeting = false;
  const meetBtn = document.createElement('button');
  meetBtn.type = 'button'; meetBtn.id = 'bMeet'; meetBtn.className = 'pill'; meetBtn.textContent = 'Call a team meeting'; meetBtn.hidden = true;
  meetBtn.style.pointerEvents = 'auto'; meetBtn.style.cursor = 'pointer'; meetBtn.style.fontFamily = 'var(--ui)'; meetBtn.style.fontWeight = '800'; meetBtn.style.fontSize = '12px'; meetBtn.style.color = '#fff'; meetBtn.style.padding = '5px 11px';
  $('#hudL').append(meetBtn);
  function syncMeetBtn() { meetBtn.textContent = meeting ? 'End meeting' : 'Call a team meeting'; }
  meetBtn.onclick = () => { if (meeting) endMeeting(false); else startMeeting(); };
  function meetFace(n) { const dx = 180 - n.x, dy = 205 - n.y; return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0); }
  function startMeeting() {
    if (!room || room.id !== 'oficina') return;
    meeting = true; syncMeetBtn(); sfx.meet(); banner('Team meeting', 'La Oficina', 2000);
    for (const n of npcs) {
      const spot = MEET_SPOTS[n.id]; if (!spot || n.room !== W.ROOMS.oficina) continue;
      if (blocked(n.x, n.y - 2, 5, 3, 0)) { const p = freeSpot(n.x, n.y, 5, 3, 0, null, 60); if (p) { n.x = p[0]; n.y = p[1]; } }
      n.hold = false; n.working = false; n.mpose = null; n.after = 'meet'; n.pl = undefined; n.stuck = 0; n.path = (MEET_PATHS[n.id] || []).concat([spot]).map(p => [p[0], p[1]]);
    }
  }
  function endMeeting(snap) {
    meeting = false; syncMeetBtn();
    for (const n of npcs) {
      if (!MEET_SPOTS[n.id]) continue;
      n.hold = false;
      if (snap) { n.path = null; n.x = n.hx; n.y = n.hy; n.mv = 0; }
      else if (n.room === W.ROOMS.oficina) { n.after = 'home'; n.pl = undefined; n.stuck = 0; n.path = (MEET_PATHS[n.id] || []).slice().reverse().concat([[n.hx, n.hy]]).map(p => [p[0], p[1]]); }
    }
    if (!snap) banner('Back to work', 'Meeting over', 1600);
    applyMission();
  }
  function meetArrive(n) {
    n.path = null; n.mv = 0;
    if (n.after === 'home') { n.x = n.hx; n.y = n.hy; }
    else if (n.after === 'work' || n.after === 'ready' || n.after === 'review') { n.hold = true; n.working = n.after === 'work'; n.dir = n.face !== undefined ? n.face : n.dir; }
    else { n.hold = true; n.face = meetFace(n); n.dir = n.face; }
    n.after = null;
  }

  /* ---------- real missions: Dave hands Mike a job in La Oficina, the agentcraft-room pipe runs it
     for real (same pipe and watcher as the 3D office), and this room mirrors the work live ---------- */
  const PIPE = 'https://agentcraft-room.dlaneycreative.workers.dev';
  /* owner id -> [stand x, stand y, waypoints]: standing at their laptop, facing up at it. Steve is not a mission owner: his desk is the bottom-row middle computer desk (room 780,315), placed by steve.js, hands off. */
  const DESKS = { mike: [648, 282, []], dinesh: [908, 212, []], chadwick: [425, 120, []], sam: [736, 288, []], sally: [350, 180, []], henri: [185, 100, [[190, 120]]] };
  const OWNERS = { mike: 'Mike', sally: 'Sally', dinesh: 'Dinesh', sam: 'Sam', chadwick: 'Chadwick', harsh: 'Harsh', henri: 'Henri', haddie: 'Haddie', hank: 'Hank', ermalieh: 'Ermalieh' };
  const STWORD = { todo: ['waiting', 'rgba(255,255,255,.55)'], doing: ['working', '#ffd23f'], review: ['in review', '#ffb35c'], done: ['done', '#7ce0a0'] };
  let mission = null, missionPollT = 0, missionDoneKey = '', assignOpen = false;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* the Assign button, beside the meeting button in the left HUD */
  const assignBtn = document.createElement('button');
  assignBtn.type = 'button'; assignBtn.id = 'bAssign'; assignBtn.className = 'pill'; assignBtn.textContent = 'Assign Mike a task'; assignBtn.hidden = true;
  assignBtn.style.pointerEvents = 'auto'; assignBtn.style.cursor = 'pointer'; assignBtn.style.fontFamily = 'var(--ui)'; assignBtn.style.fontWeight = '800'; assignBtn.style.fontSize = '12px'; assignBtn.style.color = '#fff'; assignBtn.style.padding = '5px 11px';
  $('#hudL').append(assignBtn);
  assignBtn.onclick = () => openAssign();

  /* Return to desk: one tap sends the whole office back to their desks */
  const deskBtn = document.createElement('button');
  deskBtn.type = 'button'; deskBtn.id = 'bDesk'; deskBtn.className = 'pill'; deskBtn.textContent = 'Return to desk'; deskBtn.hidden = true;
  deskBtn.style.pointerEvents = 'auto'; deskBtn.style.cursor = 'pointer'; deskBtn.style.fontFamily = 'var(--ui)'; deskBtn.style.fontWeight = '800'; deskBtn.style.fontSize = '12px'; deskBtn.style.color = '#fff'; deskBtn.style.padding = '5px 11px';
  $('#hudL').append(deskBtn);
  const DESK_FACE = { mike: 2, sam: 2, dinesh: 1, henri: 1, chadwick: 3, sally: 2 };
  function returnToDesks() {
    if (!room || room.id !== 'oficina') return;
    if (meeting) { meeting = false; syncMeetBtn(); }
    for (const n of npcs) {
      if (n.room !== W.ROOMS.oficina || !DESKS[n.id]) continue;
      const d = DESKS[n.id]; n.mpose = 'work';
      const back = (MEET_PATHS[n.id] || []).slice().reverse().map(p => [p[0], p[1]]);
      if (n.id === 'sam') back.push([690, 330]);
      sendNpc(n, [d[0], d[1]], DESK_FACE[n.id] === undefined ? 3 : DESK_FACE[n.id], 'work', back);
    }
    banner('Back to desks', 'La Oficina', 1600);
  }
  deskBtn.onclick = () => returnToDesks();

  /* the assignment box: Dave types the job, Mike answers, the pipe gets it */
  const assignBox = document.createElement('div');
  assignBox.id = 'assignBox';
  assignBox.hidden = true;
  assignBox.style.cssText = 'position:absolute;inset:0;background:rgba(8,18,40,.72);display:grid;place-items:center;z-index:6';
  assignBox.innerHTML = `<div style="width:min(94vw,520px);box-sizing:border-box;background:rgba(16,34,70,.95);border:1px solid rgba(255,255,255,.16);border-radius:20px;padding:18px 20px;box-shadow:0 20px 60px rgba(0,0,0,.5);font-family:var(--ui);color:#fff">
    <div style="font-weight:900;font-size:25px">Give <span style="color:#ffd23f">Mike</span> a job</div>
    <p style="margin:8px 0 12px;font-size:15px;line-height:1.45;opacity:.85">Tell Mike what the team should work on. It really runs.</p>
    <textarea id="aText" rows="3" placeholder="What should the team work on?" style="width:100%;box-sizing:border-box;background:rgba(255,255,255,.1);border:2px solid #3a7bd5;border-radius:14px;color:#fff;padding:10px 12px;font:inherit;font-size:15px;resize:vertical"></textarea>
    <div id="aMsg" style="min-height:1.5em;font-size:13.5px;line-height:1.45;margin:8px 0 4px;color:#cfe3ff"></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px">
      <button id="aCancel" type="button" style="background:transparent;border:1px solid rgba(255,255,255,.35);color:#fff;border-radius:999px;padding:12px 22px;font:inherit;font-weight:700;cursor:pointer">Cancel</button>
      <button id="aGo" type="button" style="background:#ffd23f;border:0;color:#0f1e3c;border-radius:999px;padding:12px 22px;font:inherit;font-weight:800;cursor:pointer">Hand it to Mike</button>
    </div></div>`;
  $('#wrap').append(assignBox);
  const aText = assignBox.querySelector('#aText'), aMsg = assignBox.querySelector('#aMsg'), aGo = assignBox.querySelector('#aGo');
  function openAssign() { assignOpen = true; assignBox.hidden = false; aGo.disabled = false; aGo.style.opacity = ''; aMsg.textContent = ''; aMsg.style.color = '#cfe3ff'; setTimeout(() => { try { aText.focus(); } catch (e) {} }, 30); }
  function closeAssign() { assignOpen = false; assignBox.hidden = true; }
  assignBox.querySelector('#aCancel').onclick = closeAssign;
  assignBox.addEventListener('pointerdown', e => { if (e.target === assignBox) closeAssign(); });
  assignBox.addEventListener('keydown', e => { if (e.key === 'Escape') closeAssign(); });
  aGo.onclick = () => {
    const text = aText.value.trim();
    if (!text) { aMsg.style.color = '#ffb35c'; aMsg.textContent = 'Write the job first, then hand it over.'; return; }
    aGo.disabled = true; aGo.style.opacity = '.55'; aMsg.style.color = '#cfe3ff';
    aMsg.textContent = 'Mike: On it. I will break that into tasks and share it out with the team.';
    fetch(PIPE + '/assign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, tasks: [], ts: Date.now() }) })
      .then(r => r.json()).then(j => {
        if (!j || !j.ok) throw new Error('pipe');
        aMsg.style.color = '#7ce0a0'; aMsg.textContent = 'Sent. Mike has it for real. Once he picks it up, the mission appears right here in the office.';
        aText.value = '';
        setTimeout(() => { closeAssign(); pollMissions(); }, 2600);
      })
      .catch(() => { aGo.disabled = false; aGo.style.opacity = ''; aMsg.style.color = '#ffb35c'; aMsg.textContent = 'That did not send. The pipe did not answer, so nothing was assigned. Your words are still here, try again.'; });
  };

  /* who should be where: an owner's strongest live task decides their pose */
  function ownerPose(m, id) {
    if (!m || !m.active || !m.tasks) return null;
    let pose = null;
    for (const t of m.tasks) { if (t.owner !== id) continue; if (t.status === 'doing') return 'work'; if (t.status === 'review') pose = 'review'; else if (t.status === 'todo' && !pose) pose = 'ready'; }
    return pose;
  }
  function sendNpc(n, spot, faceDir, after, path) {
    n.working = false; n.hold = false; n.after = after; n.face = faceDir; n.pl = undefined; n.stuck = 0;
    n.path = (path || []).concat([spot]).map(p => [p[0], p[1]]);
  }
  function applyMission() {
    if (!room || room.id !== 'oficina' || meeting) return; // a meeting wins while it runs; poses resume when it ends
    for (const n of npcs) {
      if (n.room !== W.ROOMS.oficina || !DESKS[n.id]) continue;
      const want = ownerPose(mission, n.id);
      if (want === (n.mpose || null)) continue;
      n.mpose = want;
      const d = DESKS[n.id];
      if (want === 'work') sendNpc(n, [d[0], d[1]], 3, 'work', d[2]);
      else if (want === 'review') sendNpc(n, [d[0], d[1]], 0, 'review', d[2]);
      else if (want === 'ready') sendNpc(n, [d[0], d[1] + 16], 0, 'ready', d[2]);
      else { n.path = null; n.hold = false; n.working = false; n.after = null; n.t = 0; }
    }
  }
  function checkComplete(m) {
    if (!m || !m.active || !m.tasks || !m.tasks.length) return;
    const allDone = m.tasks.every(t => t.status === 'done'), ev = (m.event || '').indexOf('Goal complete') === 0;
    if (!allDone && !ev) return;
    const key = (m.goal || '') + '|' + m.tasks.map(t => t.id + ':' + t.status).join(',');
    if (key === missionDoneKey) return;
    missionDoneKey = key;
    if (!room || room.id !== 'oficina') return;
    sfx.win(); banner('Goal complete', m.goal || 'Mission done', 4200);
    const mk = npcs.find(n => n.id === 'mike' && n.room === room);
    if (mk && !dlg) say(mk, 'Goal complete: ' + (m.goal || 'the mission') + '. Nice work, team.');
  }
  function pollMissions() {
    fetch(PIPE + '/missions').then(r => r.json()).then(j => { mission = j && typeof j === 'object' ? j : null; checkComplete(mission); applyMission(); }).catch(() => {});
  }
  /* talk.js reads this same cached mission state for state-aware NPC chat:
     one poller only, this is just a shared window onto its cache */
  window.E2Room = { pipe: PIPE, mission: () => mission };

  function spawnCast() {
    npcs = [];
    for (const id in W.CREW) { if (id === S.id) continue; const c = W.CREW[id], p = freeSpot(c.home[0], c.home[1], 5, 3, 0) || c.home; npcs.push({ id, name: C.CAST[id].name, x: p[0], y: p[1], hx: p[0], hy: p[1], dir: 0, t: Math.random() * 3, mv: 0, tx: p[0], ty: p[1], lines: c.lines, li: 0, room: null, range: c.wander || 44, crew: MAIN.includes(id) }); }
    for (const c of W.CRITTERS) { const p = freeSpot(c.home[0], c.home[1], 8, 4, 0) || c.home; npcs.push({ id: c.id, kind: c.kind, name: c.name, x: p[0], y: p[1], hx: p[0], hy: p[1], dir: 0, t: Math.random() * 3, mv: 0, tx: p[0], ty: p[1], lines: c.lines, li: 0, room: c.room ? W.ROOMS[c.room] : null, range: c.range, slow: !!c.slow }); }
    for (const t of W.TOWNSFOLK || []) { if (t.id === S.id) continue; const p = freeSpot(t.home[0], t.home[1], 5, 3, 0) || t.home; npcs.push({ id: t.id, name: t.name, x: p[0], y: p[1], hx: p[0], hy: p[1], dir: 0, t: Math.random() * 3, mv: 0, tx: p[0], ty: p[1], lines: t.lines, li: 0, room: null, range: 30, blocky: true, look: t.look, street: t.street, job: t.job, fact: t.fact }); }
    for (const rid in W.ROOMS) for (const [id, x, y, lines, still] of W.ROOMS[rid].npcs) if (id !== S.id) npcs.push({ id, name: C.CAST[id].name, x, y, hx: x, hy: y, dir: 0, t: 1, mv: 0, tx: x, ty: y, lines, li: 0, room: W.ROOMS[rid], range: still ? 0 : 24 });
  }

  /* ---------- input ---------- */
  const keys = new Set(); let stick = { x: 0, y: 0 }, actQ = false;
  addEventListener('keydown', e => { if (e.repeat) return; if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) return; const k = e.key.toLowerCase(); if ((e.metaKey || e.ctrlKey) && (e.key === '=' || e.key === '+' || e.key === '-' || e.key === '0')) { e.preventDefault(); zoomF = e.key === '0' ? 1 : Math.min(2, Math.max(.5, Math.round((zoomF + (e.key === '-' ? -.25 : .25)) * 4) / 4)); try { localStorage.setItem('e2w2d-zoom', zoomF); } catch (_) {} resize(); banner('Zoom ' + Math.round(zoomF * 100) + '%', '', 1200); return; } if (playing && window.E2Ski && E2Ski.active()) { if (k === 'escape' || (k === 'e' && true)) { /* ski.js also listens; E/Esc leave except we let E through mid-run via ski.js */ } if (k === 'escape') { E2Ski.close(); e.preventDefault(); return; } if (k === 'e' || k === 'arrowleft' || k === 'arrowright' || k === 'a' || k === 'd' || k === ' ' || k === 'enter') { e.preventDefault(); return; } } if (playing && (($('#clothes-modal') && $('#clothes-modal').classList.contains('active')) || ($('#wardrobe-modal') && $('#wardrobe-modal').classList.contains('open')))) { if (k === 'escape' || k === 'e') { if (window.E2Clothes) window.E2Clothes.close(); return; } } if (playing && window.E2Delivery && E2Delivery.panelOpen && E2Delivery.panelOpen()) { if (k === 'escape' || k === 'e') { E2Delivery.close(); return; } } if (playing && $('#orange-store-overlay') && $('#orange-store-overlay').classList.contains('active')) { if (k === 'escape') { if (window.OrangeStore) window.OrangeStore.close(); return; } } if (playing && $('#lookout') && !$('#lookout').hidden) { if (k === 'escape' || k === 'e') closeLookout(); return; } if (playing && !$('#hub').hidden) { if (k === 'escape' || k === 'e') closeHub(); return; } if (playing && !$('#pong').hidden) { if (k === 'escape' || k === 'e') closePong(); return; } if (playing && !$('#tippy').hidden) { if (k === 'escape' || k === 'e') closeTippy(); return; } if (playing && !$('#atmOv').hidden) { if (k === 'escape' || k === 'e') closeAtm(); return; } if (playing && !$('#hiring').hidden) { if (k === 'escape' || k === 'e') closeHiring(); return; } if (playing && !$('#partner').hidden) { if (k === 'escape' || k === 'e') closePartner(); return; } if (playing && !$('#deskOv').hidden) { if (k === 'escape' || k === 'e') closeDesk(); return; } if (playing && !$('#design').hidden) { if (k === 'escape' || k === 'e') closeDesign(); return; } if (playing && !$('#pmenu').hidden) { if (k === 'escape' || k === 'e') { $('#pmenu').hidden = true; $('#bFace').setAttribute('aria-expanded', 'false'); return; } } if (playing && !$('#profilePop').hidden) { if (k === 'escape' || k === 'e') { $('#profilePop').hidden = true; return; } } if (playing && window.E2Missions && E2Missions.isOpen()) { if (k === 'escape' || k === 'e') { E2Missions.close(); return; } } if (playing && piano) { const i = PKEYS.indexOf(k); if (i >= 0) note(i); else if (k === 'e' || k === 'escape' || k === ' ' || k === 'enter') closePiano(); e.preventDefault(); return; } if (k === 'c' || k === 't') {
      const wardrobeRooms = { clothes: 1, dave: 1, harsh: 1, asif: 1, raj: 1, tony: 1, ermalieh: 1, subhadeep: 1 };
      const inWardrobe = room && wardrobeRooms[room.id];
      if (inWardrobe && k === 'c') {
        if (window.E2Clothes) {
          const ov = $('#wardrobe-modal') || $('#clothes-modal');
          if (ov && (ov.classList.contains('open') || ov.classList.contains('active'))) { window.E2Clothes.close(); return; }
          window.E2Clothes.open(room.id === 'clothes' ? 'clothes_all' : 'clothes_closet');
          e.preventDefault();
          return;
        }
      }
      const inCustoms = room && room.id === 'customs';
      if (inCustoms) {
        if (window.E2Customs) {
          const ov = $('#e2-customs-overlay');
          const bov = $('#e2-customs-bill-overlay');
          if (bov && !bov.hidden) { E2Customs.closeInvoice(); return; }
          if (ov && !ov.hidden) { E2Customs.close(); return; }
          E2Customs.open();
          e.preventDefault();
          return;
        }
      }
    }
    keys.add(k); if (!playing) return; if (k === 'e' || k === ' ' || k === 'enter') { actQ = true; e.preventDefault(); } if (k === 'm') toggleMap(); if (k === 'escape') { $('#map').hidden = true; } if (k.startsWith('arrow')) e.preventDefault(); });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  const js = $('#stick'), knob = $('#knob'); let jsId = null;
  const jsMove = e => { const r = js.getBoundingClientRect(), R = r.width / 2, dx = e.clientX - r.left - R, dy = e.clientY - r.top - R, l = Math.hypot(dx, dy) || 1, m = Math.min(l, R - 8); knob.style.transform = `translate(${dx / l * m}px,${dy / l * m}px)`; const v = Math.min(1, l / Math.max(R - 8, 46)); stick = v < .18 ? { x: 0, y: 0 } : { x: dx / l * v, y: dy / l * v }; };
  js.addEventListener('pointerdown', e => { jsId = e.pointerId; js.setPointerCapture(jsId); jsMove(e); e.preventDefault(); });
  js.addEventListener('pointermove', e => { if (e.pointerId === jsId) jsMove(e); });
  const jsEnd = e => { if (e.pointerId === jsId) { jsId = null; stick = { x: 0, y: 0 }; knob.style.transform = ''; } };
  /* Pinch to zoom on touch screens (Dave, Nov 19 2026): two fingers on the game zoom the view,
     same percentages as Cmd +/- on desktop (50% to 200%), snapping to the nearest quarter. */
  let pinch = null;
  const tDist = ts => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
  cv.addEventListener('touchstart', e => { if (e.touches.length === 2) { pinch = { d: Math.max(40, tDist(e.touches)), z: zoomF }; e.preventDefault(); } }, { passive: false });
  cv.addEventListener('touchmove', e => { if (pinch && e.touches.length === 2) { zoomF = Math.min(2, Math.max(.5, pinch.z * tDist(e.touches) / pinch.d)); queuePinchResize(); e.preventDefault(); } }, { passive: false });
  const pinchEnd = e => { if (pinch && e.touches.length < 2) { pinch = null; zoomF = Math.min(2, Math.max(.5, Math.round(zoomF * 4) / 4)); try { localStorage.setItem('e2w2d-zoom', zoomF); } catch (_) {} resize(); banner('Zoom ' + Math.round(zoomF * 100) + '%', '', 1200); } };
  cv.addEventListener('touchend', pinchEnd); cv.addEventListener('touchcancel', pinchEnd);
  js.addEventListener('pointerup', jsEnd); js.addEventListener('pointercancel', jsEnd);
  let actHeld = false;
  $('#bAct').addEventListener('pointerdown', e => { actQ = true; actHeld = true; e.preventDefault(); });
  addEventListener('pointerup', () => { actHeld = false; }); addEventListener('pointercancel', () => { actHeld = false; });
  $('#dialog').addEventListener('pointerdown', e => { actQ = true; e.preventDefault(); });
  $('#prompt').addEventListener('pointerdown', e => { actQ = true; e.preventDefault(); });
  if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

  /* ---------- state ---------- */
  const P = { x: 0, y: 0, dir: 0, t: 0, mv: false, car: null, train: false, mount: null };
  /* Ermalieh's empanada cart: parked at the far east end of Second Street
     (Dave, Nov 22 2026: the Main Street strip below the Gym and Kain Tayo
     got too busy), and only Ermalieh, Dave and Harsh can push it around */
  const cart = { x: 4080, y: 1548, t: 0 }; // Nov 23 2026: the old home (3942,1498) sat in the opening at the east end of Second Street; now on the grass verge east of the pavement, out of the way (Dave)
  try { const cs = JSON.parse(localStorage.getItem('e2w2d-cart') || 'null'); if (cs && cs.x > 0) { cart.x = cs.x; cart.y = cs.y; cart.t = cs.t || 0; } } catch (e) {}
  if ((cart.x > 300 && cart.x < 2600 && cart.y > 1200 && cart.y < 1290) || (cart.x > 1450 && cart.x < 2350 && cart.y > 1250 && cart.y < 1400) || (cart.x > 3880 && cart.x < 4010 && cart.y > 1440 && cart.y < 1560)) { cart.x = 4080; cart.y = 1548; cart.t = Date.now(); }
  let cartDirty = false;
  function cartKeeper() { if (S.id === 'dave' || S.id === 'harsh') return true; let nk = ''; try { nk = new URLSearchParams(location.search).get('name') || localStorage.getItem('e2w2d-nick') || ''; } catch (e) {} return /erm/i.test(nk); }
  function cartHit(x, y) { return Math.abs(x - cart.x) < 27 && Math.abs(y - (cart.y - 2)) < 8; }
  /* Squish (Dave, Nov 22 2026): run somebody over with the monster truck or
     on Rex (Deeno) and they pancake flat for five seconds, then pop back up
     with a spring. Cartoon physics: nobody is hurt, they just need a second. */
  function squishCheck() {
    if (room) return;
    let R = 0;
    if (P.car && P.car.kind === 'monster' && Math.abs(P.car.v) > 20) R = 34;
    else if (P.mount && P.mv) R = 30;
    if (!R) return;
    squishAt(P.x, P.y, R);
    flattenTrees(P.x, P.y, R + 4);
    flattenCarsAt(P.x, P.y, R);
  }
  /* squishAt is shared: net.js calls it when a PEER's monster truck rolls over an NPC, so the flattening shows on every screen, not just the driver's (Dave, Nov 22 2026) */
  function squishAt(x, y, R) {
    if (room) return;
    for (const n of npcs) {
      if (n.room || n.kind || n.sqT !== undefined || n.sqCd) continue;
      if (Math.abs(n.x - x) < R && Math.abs(n.y - y) < R * .8) {
        n.sqT = 0; n.sqPop = 0; n.mv = 0; n.path = null;
        if (Math.hypot(n.x - P.x, n.y - P.y) < 230) { tone(150, .14, 'sine', .2, -70); setTimeout(() => tone(90, .16, 'sine', .13), 45); }
      }
    }
  }
  /* Run-over cars (Dave, Nov 22 2026): the monster truck and Rex flatten
     other cars flat too; a flattened car pops back up after 10 seconds.
     Only parked cars flatten: never the one you are driving or riding,
     never one a peer is driving, and never boats, the ferry or the
     balloon. Shared like squishAt: net.js calls carAt for peer trucks. */
  const carDown = new Map(); // cars index -> Date.now() when flattened
  function carIsDown(c) { const t = carDown.get(cars.indexOf(c)); return t !== undefined && Date.now() - t < 10000; }
  function flattenCarsAt(x, y, R) {
    if (room) return;
    const now = Date.now();
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c === P.car || c === P.ride || c.remote || c.boat || c.balloon || c.kind === 'ferry' || c.room) continue;
      if (Math.hypot(c.x - x, c.y - y) < 10) continue; // the flattener itself
      if (Math.abs(c.x - x) < R + 14 && Math.abs(c.y - y) < (R + 14) * .8 && !carIsDown(c)) {
        carDown.set(i, now);
        if (Math.hypot(c.x - P.x, c.y - P.y) < 230) { tone(90, .16, 'triangle', .16, -40); setTimeout(() => tone(65, .14, 'sine', .12), 50); }
      }
    }
  }
  function sqScaleOf(n) {
    if (n.sqT === undefined) return null;
    const t = n.sqT;
    if (t < 0.12) { const u = t / 0.12; return [1 + 0.3 * u, 1 - 0.78 * u]; }
    if (t < 5) return [1.3, 0.22];
    if (t < 5.5) { const u = (t - 5) / 0.5, w = Math.sin(u * Math.PI); return [1.3 - 0.3 * u - 0.1 * w * (1 - u), 0.22 + 0.78 * u + 0.17 * w]; }
    return null;
  }
  const CORN_CART = [[-24, -7], [24, -7], [-24, 7], [24, 7], [0, -7], [0, 7], [-24, 0], [24, 0]];
  function cartBlocked(nx, ny) { const was = swimOK; swimOK = false; let hit = false; for (let i = 0; i < 8; i++) if (solid(nx + CORN_CART[i][0], ny - 2 + CORN_CART[i][1], 0)) { hit = true; break; } swimOK = was; if (!hit && carAt(nx, ny - 2, null)) hit = true; return hit; }
  function tryPushCart(dx, dy) { if (room || !cartKeeper()) return; const nx = P.x + dx, ny = P.y + dy; if (Math.abs(nx - cart.x) < 32 && Math.abs(ny - cart.y) < 12) { const cx = cart.x + dx, cy = cart.y + dy; if (!cartBlocked(cx, cy)) { cart.x = cx; cart.y = cy; cart.t = Date.now(); cartDirty = true; } } }
  const cam = { x: 0, y: 0 }; let playing = false, wf = 0, clock = 0, dlg = null, back = null, banT = 0, lastPlace = ''; let frameDt = 1 / 60;
  const elMap = $('#map'), elHub = $('#hub'), elPrompt = $('#prompt'), elPlace = $('#place'), elLookout = $('#lookout'), elDText = $('#dText');   // cached once: update() used to query these every frame (review item 16)
  const others = () => MAIN.filter(id => id !== S.id);
  const roomSize = () => room ? [room.w * T, room.h * T] : [WW, WH];
  const viewDims = () => { if (!room) return [VW, VH, Z]; const [rw, rh] = roomSize(); if (room.fit === 'contain') { const ze2 = Math.min(cv.width / Math.max(1, rw), cv.height / Math.max(1, rh)); return [Math.ceil(cv.width / ze2), Math.ceil(cv.height / ze2), ze2]; } if (room.side) { const ze2 = Math.max(Z, Math.min(cv.width / Math.max(1, rw), cv.height / Math.max(1, rh))); return [Math.ceil(cv.width / ze2), Math.ceil(cv.height / ze2), ze2]; } const ze = Math.max(Z, cv.width / Math.max(1, rw), cv.height / Math.max(1, rh)); return [Math.ceil(cv.width / ze), Math.ceil(cv.height / ze), ze]; };
  /* Room camera (Dave, Nov 23 2026): side rooms used to fit the whole painting on screen, which
     made the player tiny. Now they frame a window of the room at world zoom (or the tightest fit
     that still shows the floor and the platform, on short screens) and the camera follows the
     player, clamped to the room, so walking left or right pans the room with you. */

  function hud() {
    const f = $('#bFace'); const u = face(S.id); if (u) f.style.backgroundImage = `url(${u})`;
  }
  const faceCache = {};
  function face(id) { if (!atlas) return ''; if (!faceCache[id]) { const hat = id === 'harsh' || id === 'ray', n = hat ? 136 : 108, [c, cg] = A.mk(n, n); cg.fillStyle = '#8fd0f6'; cg.fillRect(0, 0, n, n); cg.fillStyle = '#6fc24e'; cg.fillRect(0, n * .72, n, n); cg.drawImage(atlas, 72 - n / 2, CAST_ROW[id] * 196 + (hat ? 0 : 4), n, n, 0, 0, n, n); faceCache[id] = c.toDataURL(); } return faceCache[id]; }
  const HEAD_CROP = { harsh: [12, 8, 120] };
  function drawHead(id, dir, X, Y, s) { if (!atlas || CAST_ROW[id] === undefined) return; const col = dir === 0 ? 0 : dir === 3 ? 2 : 1; const hc = HEAD_CROP[id]; let sx, ss; if (hc) { sx = col * 144 + hc[0]; ss = hc[2]; } else if (col === 1) { sx = col * 144 + 19; ss = 104; s = Math.round(s * 1.18); } else { sx = col * 144 + 29; ss = 86; } const sy = CAST_ROW[id] * 196 + (hc ? hc[1] : 2); if (dir === 2) { g.save(); g.translate(X, Y); g.scale(-1, 1); g.drawImage(atlas, sx, sy, ss, ss, -s / 2, -s / 2, s, s); g.restore(); } else g.drawImage(atlas, sx, sy, ss, ss, X - s / 2, Y - s / 2, s, s); }
  const mowed = new Set(); let mowDoneAt = 0; window.E2MowDbg = () => mowed.size;
  /* Shared mowing (Dave, Nov 22 2026: "I can't see when Harsh is mowing the
     field"). Each player who is on a tractor publishes the bit-mask of
     mowed cells in their presence (net.js), and everyone
     merges the same field. Grid size follows W.FARM_FIELD (20x12 after the 1.5x plot). */
  const FARM_FIELD = W.FARM_FIELD || { x: 1732, y: 1604, w: 200, h: 120 };
  const MOW_TW = 10, MOW_COLS = Math.max(1, (FARM_FIELD.w / MOW_TW) | 0), MOW_ROWS = Math.max(1, (FARM_FIELD.h / MOW_TW) | 0);
  const MOW_CELLS = MOW_COLS * MOW_ROWS, MOW_BYTES = Math.ceil(MOW_CELLS / 8);
  let mowRound = 1; const mowShared = new Set(); let mowSharedRound = 1;
  const mowMaskOf = set => { const b = new Uint8Array(MOW_BYTES); for (const k of set) { const q = k.split(','); const i = (+q[1]) * MOW_COLS + (+q[0]); if (i >= 0 && i < MOW_CELLS) b[i >> 3] |= 1 << (i & 7); } let out = ''; for (const v of b) out += String.fromCharCode(v); return btoa(out); };
  window.E2MowGet = () => ({ m: mowMaskOf(mowed), e: mowRound });
  window.E2MowSync = (m, e) => { if (typeof m !== 'string' || !(e >= 1)) return; if (e < mowSharedRound) return; if (e > mowSharedRound) { mowShared.clear(); mowSharedRound = e; } let bin = ''; try { bin = atob(m); } catch (err) { return; } const cols = bin.length <= 13 ? 13 : MOW_COLS; const cells = bin.length <= 13 ? 104 : MOW_CELLS; for (let i = 0; i < cells; i++) if ((bin.charCodeAt(i >> 3) >> (i & 7)) & 1) mowShared.add((i % cols) + ',' + ((i / cols) | 0)); };
  function banner(big, small, ms = 2600) { const coin = '<img class="ban-coin" src="coin.webp?v=2" alt="">'; const fix = s => String(s == null ? '' : s).replace(/\u{1FA99}/gu, coin); const b = $('#banner'); b.innerHTML = `<small>${fix(small)}</small><b>${fix(big)}</b>`; b.classList.add('on'); clearTimeout(banT); banT = setTimeout(() => b.classList.remove('on'), ms); }
  function skyCount() { return (S.skyTalk && S.skyTalk.length) || 0; }
  function skyOpen() { return true; }
  function noteSkyTalk(n) {
    if (!n || n.kind || !n.id || n.id === S.id) return;
    S.skyTalk = S.skyTalk || [];
    if (S.skyTalk.includes(n.id)) return;
    S.skyTalk.push(n.id);
    const c = S.skyTalk.length;
    if (c < 4) banner('Sky Hello ' + c + '/4', 'Achievement: talk to 4 people', 2200);
    else if (!S.skyOpen) { S.skyOpen = true; sfx.found(); banner('Achievement: Sky Hello!', 'You talked to 4 people', 3600); }
    save(); achCheck();
  }
  function enterSky() { back = { x: W.PORTAL[0], y: W.PORTAL[1] + 16 }; room = W.ROOMS.sky; P.x = room.dx; P.y = room.dy; P.dir = 0; sfx.door(); banner(room.name, 'Now entering', 1800); fade(); }
  /* Fly the balloon off the top-left corner of the island and you drift up
     into Sky World (Dave, Nov 22 2026). Your balloon stays parked at the
     corner, and the sky balloon brings you back to it. */
  function enterSkyBalloon() { const c = P.car; back = { x: Math.round(c.x), y: Math.round(c.y) + 24 }; c.v = 0; P.car = null; room = W.ROOMS.sky; P.x = room.dx; P.y = room.dy; P.dir = 0; sfx.door(); banner(room.name, 'Now entering', 1800); fade(); }
  function enterSkyRide(x, y) { P.ride = null; back = { x: Math.round(x), y: Math.round(y) + 24 }; room = W.ROOMS.sky; P.x = room.dx; P.y = room.dy; P.dir = 0; sfx.door(); banner(room.name, 'Now entering', 1800); fade(); }
  let skyNightOn = false; const skyNight = () => !!skyNightOn;
  function say(n, text) { dlg = { n, text, i: 0, t: 0 }; const d = $('#dialog'); d.hidden = false; $('#dName').textContent = n.name; $('#dText').textContent = ''; const im = $('#dFace'); im.src = n.face || (n.kind ? critterFace(n.kind) : face(n.id)); }
  function checkWin() { if (!S.done && S.found.length >= W.PLACES.length && others().every(id => S.met.includes(id))) { S.done = true; save(); setTimeout(() => { sfx.win(); banner('You found the whole island!', 'Every place, every friend', 6000); }, 900); } }

  const RESTAURANTS = ['kaintayo', 'dhaba', 'coffee'];
  let gateAt = 0;
  function foodGate(d) {
    if (!d || !d.b || !RESTAURANTS.includes(d.b.enter) || S.foodie || myInv().includes('empanada')) return false;
    const now = performance.now();
    if (now - gateAt > 3600) { gateAt = now; banner('Restaurants are for cart customers', "Buy a snack from Ermalieh's empanada cart first!", 3200); tone(180, .08, 'square', .05); }
    return true;
  }
  function enterRoom(d) { back = { x: d.x, y: d.y + 10 }; room = W.ROOMS[d.b.enter]; room._bgTries = 0; room._bgNext = 0; ensureRoomBg(room); P.x = room.dx || room.w * 8; P.y = room.h * T - 14; P.dir = 3; sfx.door(); banner(room.name, 'Now entering', 1800); fade(); if (room.id === 'oficina') pollMissions(); if (room.id === 'orangestore') loadOrange(); }

  function leaveRoom() { const b = back; if (b.room) { room = b.room; back = b.prev; } else room = null; P.x = b.x; P.y = b.y; P.dir = 0; sfx.door(); fade(); }
  function enterDoor(x, id) { const retY = (room && room.id === 'sky') ? 180 : (room && room.doorY ? room.doorY + 8 : (P ? P.y + 6 : 50)); back = { x, y: retY, room, prev: back }; room = W.ROOMS[id]; room._bgTries = 0; room._bgNext = 0; ensureRoomBg(room); P.x = room.dx || room.w * 8; P.y = room.h * T - 14; P.dir = 3; sfx.door(); banner(room.name, 'Now entering', 1800); fade(); if (id === 'skycastle' && window.E2ZeldaCastle) window.E2ZeldaCastle.syncVisuals(); }
  function fade() { if (fadeMuted) { fadeMuted = false; return; } const f = $('#fade'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
  /* Smooth door transitions (Dave, Nov 19 2026): walking through a door fades the screen to
     black, swaps the room under the black, then fades back in, so you never see yourself
     standing on top of the door art. */
  let doorFade = 0, doorDir = 0, doorSwap = null, fadeMuted = false;
  function goThrough(fn) { if (doorSwap || doorDir) return; doorSwap = fn; doorDir = 1; }
  function doorTick(dt) { if (!doorDir) return; doorFade += doorDir * dt / (doorDir > 0 ? .12 : .22); if (doorDir > 0 && doorFade >= 1) { doorFade = 1; const f = doorSwap; doorSwap = null; fadeMuted = true; if (f) f(); doorDir = -1; } else if (doorDir < 0 && doorFade <= 0) { doorFade = 0; doorDir = 0; } }

  /* ---------- update ---------- */
  function ftHead(c) { const diag = c.ix !== undefined && c.v > 2 && Math.abs(c.ix) > .25 && Math.abs(c.iy) > .25, k = diag ? (c.iy > 0 ? 'd' : 'u') + (c.ix > 0 ? 'r' : 'l') : DIRNAMES[c.dir]; return { left: [-48, 50], right: [48, 50], up: [-14, 113], down: [14, 11], ul: [-46, 100], ur: [46, 100], dl: [-27, 28], dr: [27, 28] }[k] || [-48, 50]; }
  // Seat positions in (forward, starboard) vehicle-local coords, rotated by
  // the vehicle's current heading (same sprite key logic as drawCar) and
  // centred on the drawn sprite, whose bottom edge sits at c.y + 8 (c.y + 5
  // for the side sprites). The Cigarette Boat's seats come from Dave's art:
  // driver front starboard, three passenger seats behind and beside.
  const CIG_DRIVER = [3, 3.5], CIG_SEATS = [[3, -3.5], [-7, 3.5], [-7, -3.5]]; // the side art draws the cockpit seats a touch behind centre, and sideTop lifts side-view heads up into the seat (Dave, Nov 22 2026: his face sat too far forward and too low heading left)
  const CIG_DRIVER_V = [-10, 3.5], CIG_SEATS_V = [[-10, -3.5], [-17, 3.5], [-17, -3.5]]; // up/down/diagonal headings: the cockpit in Dave's art sits at the stern, so vertical seats use back-set forward offsets; the side values above put heads out on the foredeck (Dave, Nov 23 2026: "face is messed up on the cigarette boat")
  function cigSeat(c, pair, pairV) { const diag = c.ix !== undefined && c.v > 2 && Math.abs(c.ix) > .25 && Math.abs(c.iy) > .25, p = (diag || (c.dir !== 1 && c.dir !== 2)) ? pairV : pair; return seatOff(c, p[0], p[1], true); }
  function cigSeatAt(c) { const o = cigSeat(c, CIG_DRIVER, CIG_DRIVER_V); return [c.x + o[0], c.y + o[1]]; } // absolute driver seat for net.js remote rendering
  // The ferry's bridge in Dave's side art sits toward the bow and the deck faces one side;
  // rotated up/down the old centred offsets threw the driver's head off the hull into the
  // water (Dave, Nov 23 2026). Measured on the rotated art: up o [13,-95], down o [-8,-21].
  const ferryDiag = c => c.ix !== undefined && c.v > 2 && Math.abs(c.ix) > .25 && Math.abs(c.iy) > .25;
  const ferryVert = c => ferryDiag(c) ? Math.abs(c.iy) >= Math.abs(c.ix) : (c.dir !== 1 && c.dir !== 2);
  const ferryOff = c => { if (ferryDiag(c) && Math.abs(c.ix) > Math.abs(c.iy)) return c.ix > 0 ? [30, -34] : [-30, -34]; if (ferryDiag(c)) return c.iy < 0 ? [13, -95] : [-8, -21]; return c.dir === 3 ? [13, -95] : [-8, -21]; };
  const FERRY_SEATS_UP = [[13, -78], [13, -52], [13, -26], [13, 0]], FERRY_SEATS_DOWN = [[-8, -104], [-8, -78], [-8, -52], [-8, -26]];
  function ferrySeatAt(c) { if (!ferryVert(c)) return [c.x + (c.dir === 2 ? 30 : -30), c.y - 34]; const o = ferryOff(c); return [c.x + o[0], c.y + o[1]]; } // absolute driver seat for net.js remote rendering
  const PLANE_DRIVER = [3, 0]; // the RC plane's cockpit: measured on Dave's sheet, the canopy center sits 3px behind the sprite center; at 12 the pilot's face rode on the nose (Dave, Nov 23 2026)
  const TRACTOR_DRIVER = [-4, 0]; // on the yellow seat of Dave's tractor art, just behind the wheel
  function seatOff(c, f, s, sideTop) { const diag = c.ix !== undefined && c.v > 2 && Math.abs(c.ix) > .25 && Math.abs(c.iy) > .25, k = diag ? (c.iy > 0 ? 'd' : 'u') + (c.ix > 0 ? 'r' : 'l') : DIRNAMES[c.dir], spr = c.spr[k] || c.spr.down, side = k === 'left' || k === 'right'; let hx, hy; if (diag) { const m = Math.hypot(c.ix, c.iy) || 1; hx = c.ix / m; hy = c.iy / m; } else { const dv = [[0, 1], [-1, 0], [1, 0], [0, -1]][c.dir] || [0, 1]; hx = dv[0]; hy = dv[1]; } const cy = (side ? 5 : 8) - (spr ? spr.height : 0) / 2; return [Math.round(f * hx - s * hy), Math.round(sideTop && side ? 5 - (spr ? spr.height : 0) + (sideTop === 'bed' ? 14 : 3) : cy + f * hy + s * hx)]; }
  function seatAt(c, f, s, st) { const o = seatOff(c, f, s, st); return [c.x + o[0], c.y + o[1]]; }
  function rideSeats(c) { if (c.kind === 'cigarette') return CIG_SEATS.map((pr, i) => cigSeat(c, pr, CIG_SEATS_V[i])); if (c.fly) { const st = []; for (let i = 0; i < 12; i++) st.push(seatOff(c, 3 - ((i / 2) | 0) * 5, i % 2 ? 4 : -4)); return st; } if (c.kind === 'foodtruck') return [[20, 2], [-20, 2], [20, 16], [-20, 16], [0, 18]]; if (c.kind === 'ferry') return ferryVert(c) ? ((ferryDiag(c) ? c.iy < 0 : c.dir === 3) ? FERRY_SEATS_UP : FERRY_SEATS_DOWN) : [[36, -4], [12, -4], [-12, -4], [-36, -4]]; if (c.kind === 'monster') return [[-13, -7], [-13, 7], [-21, 0]].map(([f, s2]) => seatOff(c, f, s2, 'bed')); if (c.kind === 'rickshaw') return [[11, 4], [-11, 4]]; if (c.kind === 'tractor') return [seatOff(c, -10, 11)]; if (c.boat) return [[13, -3], [-13, -3], [0, -6]]; if (c.balloon) return [[8, -11], [-8, -11]]; return [[12, -2], [-12, -2], [0, 12]]; }
  /* A character played by a real person right now (or by me) is not an NPC:
     no talk panel for them, and their NPC twin stays offstage while they are
     in the world. (Dave, Nov 22 2026, after the Harsh panel popped up at the
     dock while the real Harsh was playing.) */
  function realHere(id) { if (!id) return false; if (id === S.id) return true; try { return !!(window.E2LiveChars && E2LiveChars().has(id)); } catch (e) { return false; } }
  window.E2RealHere = realHere;
  function nearest() { // what would ACTION do right now?
    if (P.train) return { t: 'offtrain', label: 'Hop off the', what: 'E2 Express' };
    if (P.car && P.car.scripted) return { t: 'ferryskip', label: 'Skip', what: 'the crossing' };
    if (P.car) return P.car.fly ? { t: 'exit', label: 'Land', what: 'Plane' } : { t: 'exit', label: (P.car.kind === 'monster' && room && room.id === 'customs') ? 'Hop out &bull; <kbd style="background:rgba(255,255,255,0.25);padding:1px 5px;border-radius:3px;margin:0 4px;">C</kbd>Customize Truck' : 'Hop out', what: '' };
    if (P.ride) return { t: 'exitride', label: 'Hop out', what: '' };
    if (P.mount) return { t: 'dismount', label: 'Hop off', what: P.mount.name };
    let best = null, bd = 1e9;
    for (const n of npcs) if (n.room === room && n.sqT === undefined && !realHere(n.id)) { const d = Math.hypot(n.x - P.x, n.y - P.y); if (d < 50 && d < bd) { bd = d; best = n.kind === 'llama' ? { t: 'llamaopen', n, label: 'Open', what: 'LlamaChat' } : n.kind === 'dino' ? { t: 'mount', n, label: 'Ride', what: n.name } : { t: 'talk', n, label: n.panel ? 'Open' : 'Talk to', what: n.panel ? "Steve's desk" : n.name }; } }
    for (const sp of spots) if (sp.room === room && sp.meet !== S.id && !realHere(sp.meet)) { const d = Math.hypot(sp.x - P.x, sp.y - P.y); if (d < sp.r && d < bd) { bd = d; best = { t: 'spot', sp, label: sp.label, what: sp.what }; } }
    if (!room && window.E2Euro && E2Euro.ferryBoardAt) { const fb = E2Euro.ferryBoardAt(P.x, P.y); if (fb && 12 < bd) { bd = 12; best = { t: 'spot', sp: fb, label: fb.label, what: fb.what }; } }
    if (!room && window.E2Fish) { const fs = E2Fish.spotAt(P.x, P.y); if (fs && (fs.force || 11 < bd)) { bd = fs.force ? 0 : 11; best = { t: 'spot', sp: fs, label: fs.label, what: fs.what }; } } // Dock Fishing at the E2 Marina pier (fishing.js)
    if (room) {
      if (room.id === 'sky') { const pd = Math.hypot(room.px - P.x, room.py - P.y); if (pd < 36 && pd < bd) { bd = pd; best = { t: 'skyleave', label: 'Return to', what: 'the island' }; } if (room.bx != null) { const bd2 = Math.hypot(room.bx - P.x, room.by - P.y); if (bd2 < 44 && bd2 < bd) { bd = bd2; best = { t: 'skyballoon', label: 'Fly back in the', what: 'Hot Air Balloon' }; } } if (room.lx != null) { const ld = Math.hypot(room.lx - P.x, room.ly - P.y); if (ld < 42 && ld < bd) { bd = ld; best = { t: 'lookout', label: 'Look out over', what: 'E2 Island' }; } } for (const it of room.items) if (it.name === 'chime') { const d = Math.hypot(it.x + 9 - P.x, it.y + 32 - P.y); if (d < 32 && d < bd) { bd = d; best = { t: 'chime', label: 'Ring the', what: 'wind chime' }; } } for (const it of room.items) if (it.name === 'picnicBlanket') { const d = Math.hypot(it.x + (it.spr.width >> 1) - P.x, it.y + (it.spr.height >> 1) - P.y); if (d < 30 && d < bd + 4) { bd = d; best = { t: 'picnic', it, label: 'Sit for a', what: 'picnic' }; } } }
      if (room.doors) { for (const [dx_, id] of room.doors) { const d = Math.hypot(dx_ - P.x, (room.doorY || 32) - P.y); if (d < 40 && d < bd) { bd = d; best = { t: 'roomDoor', dx: dx_, id, label: 'Enter', what: (W.ROOMS[id] && W.ROOMS[id].name) || id }; } } }
      for (const it of room.items) if (it.name === 'piano') { const d = Math.hypot(it.x + 16 - P.x, it.y + 24 - P.y); if (d < 34 && d < bd + 6) { bd = d; best = { t: 'piano', it, label: 'Play the', what: 'piano' }; } }
      for (const it of room.items) if (it.name === 'tv') { const d = Math.hypot(it.x + 82 - P.x, it.y + 84 - P.y); if (d < 56 && d < bd + 6) { bd = d; best = { t: 'tv', label: 'Open the', what: 'E2 Hub' }; } }
      for (const it of room.items) if (it.name === 'board') { const d = Math.hypot(it.x + 38 - P.x, it.y + 46 - P.y); if (d < 52 && d < bd + 6) { bd = d; best = { t: 'board', label: 'Open the', what: 'Design Board' }; } }
      for (const it of room.items) if (it.name === 'desk' && room.id === 'oficina' && it.y === 258) { const d = Math.hypot(it.x + 15 - P.x, it.y + 32 - P.y); if (d < 48 && d < bd + 6) { if (it.x === 44) { bd = d; best = { t: 'hiring', label: 'Open', what: "Haddie's Hiring HQ" }; } else if (it.x === 108) { bd = d; best = { t: 'partner', label: 'Open', what: "Hank's Partnerships" }; } else if (it.x === 172) { bd = d; best = { t: 'commerce', label: 'Open', what: "Tippy's Commerce" }; } } }
      for (const it of room.items) if (it.name === 'bigdesk' && room.id === 'oficina') { const d = Math.hypot(it.x + 32 - P.x, it.y + 30 - P.y); if (d < 54 && d < bd + 6) { if (it.x === 32) { bd = d; best = { t: 'davedesk', label: 'Open', what: "Dave's Dashboard" }; } else if (it.x === 112) { bd = d; best = { t: 'harshdesk', label: 'Open', what: "Harsh's Games" }; } } }
      for (const it of room.items) if (it.name === 'atm' && room.id === 'oficina') { const d = Math.hypot(it.x + 8 - P.x, it.y + 28 - P.y); if (d < 44 && d < bd + 6) { bd = d; best = { t: 'ofatm', label: 'Use', what: 'ATM' }; } }
      if (room.id === 'comedy' && !best && P.y < 80 && Math.abs(P.x - 156) < 30) best = { t: 'joke', label: 'Tell a', what: 'joke' };
    }
    if (!room) {
      if (TR.v < 14) for (const c of TR.cars) { const d = Math.hypot(c.x - P.x, c.y - P.y); if (d < 40 && d < bd) { bd = d; best = { t: 'train', label: 'Board the', what: 'E2 Express' }; } }
      for (const d of doors) { const dd = Math.hypot(d.x - P.x, d.y + 6 - P.y); if (dd < 32 && dd < bd) { bd = dd; best = d.closed ? { t: 'closed', d, label: 'Knock', what: '' } : { t: 'door', d, label: 'Enter', what: d.b.label }; } }
      const cd = Math.hypot(cart.x - P.x, cart.y - P.y); if (cd < 36 && cd < bd) { bd = cd; best = { t: 'cartbuy', label: 'Take', what: 'an empanada \u00B7 Free' }; }
      /* Grape juice at the Corner Grocery (Dave, Nov 22 2026): the spot
         sits just outside the grocery door (door at 1638,1462). The
         prompt already renders <kbd>E</kbd> for every action and E
         queues act(), so E buys when this is the nearest action. */
      const jd = Math.hypot(1638 - P.x, 1482 - P.y); if (jd < 36 && jd < bd) { bd = jd; best = { t: 'juicebuy', label: 'Buy', what: 'a grape juice \u00B7 \u20B10.25' }; }
      { const [px, py] = W.PORTAL; const pd = Math.hypot(px - P.x, py - P.y); if (pd < 36 && pd < bd) { bd = pd; best = { t: 'skyportal', label: skyOpen() ? 'Enter' : 'Inspect', what: skyOpen() ? 'the Sky Islands' : 'the Sky Portal' }; } }
    }
    try { const DBG = window.E2NetDbg; if (DBG && DBG.peers) { const pw = room ? '2d:' + room.id : ''; for (const p of DBG.peers.values()) { if ((p.w || '') !== pw || p.cv >= 0 || p.pr >= 0) continue; const d = Math.hypot(p.x - P.x, p.y - P.y); if (d < 48 && d < bd) { bd = d; best = { t: 'ptalk', p, label: 'Talk to', what: p.nm || (C.CAST[p.c] || {}).name || 'player' }; } } } } catch (e) {}
    for (const c of cars) { if (c.room !== room) continue; if (c.scripted) continue; if (c.remote && c.kind === 'bike') continue; const cspr = c.spr[DIRNAMES[c.dir]] || c.spr.down, crad = c.kind === 'ferry' ? 64 : c.kind === 'sailboat' ? 56 : c.boat ? 48 : Math.max(30, Math.max(9, (cspr.width >> 1) - 3) + 12); const d = Math.hypot(c.x - P.x, c.y - 5 - P.y); if (d < crad && d < bd) { bd = d; best = c.remote ? { t: 'ride', c, label: 'Ride in the', what: c.name } : { t: 'car', c, label: (c.kind === 'monster' && room && room.id === 'customs') ? 'Drive &bull; <kbd style="background:rgba(255,255,255,0.25);padding:1px 5px;border-radius:3px;margin:0 4px;">C</kbd>Customize the' : c.boat ? 'Sail the' : (c.balloon || c.fly) ? 'Fly the' : 'Drive the', what: c.name }; } }
    return best;
  }
  let jokeI = 0;
  function act(a) {
    if (!a) return;
    if (a.t === 'talk' && a.n.panel && window.E2Steve) { noteSkyTalk(a.n); E2Steve.open(a.n); return; }
    if (a.t === 'talk') { const n = a.n; noteSkyTalk(n); n.dir = Math.abs(P.x - n.x) > Math.abs(P.y - n.y) ? (P.x < n.x ? 1 : 2) : (P.y < n.y ? 3 : 0); P.dir = [3, 2, 1, 0][n.dir]; const first = n.crew && !S.met.includes(n.id); if (window.E2Talk) E2Talk.open(n); else say(n, n.lines[n.li++ % n.lines.length]); noteTalked(n.id); if (first) { S.met.push(n.id); sfx.meet(); hud(); save(); checkWin(); } }

    else if (a.t === 'ptalk') { const p = a.p; P.dir = Math.abs(p.x - P.x) > Math.abs(p.y - P.y) ? (p.x < P.x ? 1 : 2) : (p.y < P.y ? 3 : 0); if (window.E2NetDbg && E2NetDbg.openChat) E2NetDbg.openChat(); }
    else if (a.t === 'llamaopen') { openDesk('LlamaChat', 'https://llamachat.lol/'); }
    else if (a.t === 'mount') { const n = a.n; P.mount = n; n.mv = 0; P.x = n.x; P.y = n.y; P.dir = n.dir; banner(n.name, 'Giddyup! You are riding Rex', 1800); tone(392, .09, 'square', .05, 60); setTimeout(() => tone(523, .12, 'square', .05, 80), 110); }
    else if (a.t === 'dismount') { const n = P.mount; P.mount = null; const p = freeSpot(Math.round(n.x), Math.round(n.y + 22), 5, 3, 0, null, 120); if (p) { P.x = p[0]; P.y = p[1]; } P.dir = 0; n.tx = n.x; n.ty = n.y; n.t = 2.5; sfx.out(); }
    else if (a.t === 'car') { carDown.delete(cars.indexOf(a.c)); if (a.c.remote) { P.ride = a.c; sfx.car(); banner(a.c.name, 'Riding along', 1400); } else { P.car = a.c; a.c.v = 0; sfx.car(); banner(a.c.name, a.c.boat ? 'All aboard' : 'Buckle up', 1600); } }
    else if (a.t === 'ride') { carDown.delete(cars.indexOf(a.c)); P.ride = a.c; sfx.car(); banner(a.c.name, 'Riding along', 1400); }
    else if (a.t === 'ferryskip') { if (window.E2Euro && E2Euro.ferrySkip) E2Euro.ferrySkip(); }
    else if (a.t === 'exitride') { const c = P.ride; P.ride = null; swimOK = true; const p = freeSpot(Math.round(c.x), Math.round(c.y + 22), 5, 3, 0, null, 150); swimOK = false; if (p) { P.x = p[0]; P.y = p[1]; } sfx.out(); }
    else if (a.t === 'exit') { const c = P.car, side = c.dir === 1 || c.dir === 2; const espr = c.spr[DIRNAMES[c.dir]] || c.spr.down, ehw = Math.max(9, (espr.width >> 1) - 3), ehh = Math.max(7, (espr.height >> 1) - 5); let p = null; swimOK = true; for (const [dx, dy] of side ? [[0, ehh + 16], [0, -ehh - 24], [-(ehw + 18), 0], [ehw + 18, 0]] : [[-(ehw + 14), 0], [ehw + 14, 0], [0, ehh + 18], [0, -ehh - 24]]) if (!blocked(c.x + dx, c.y + dy, 5, 3, 0)) { p = [c.x + dx, c.y + dy]; break; } if (!p) { for (let r = 24; r <= 104 && !p; r += 8) for (let k = 0; k < 16; k++) { const x = c.x + Math.cos(k * Math.PI / 8) * r, y = c.y + Math.sin(k * Math.PI / 8) * r; if (!blocked(x, y, 5, 3, 0)) { p = [x, y]; break; } } } swimOK = false; if (!p) { banner(c.boat ? 'Get closer to the shore' : c.balloon ? 'No clear spot to land below' : 'No room to hop out here', 'Hmm', 1500); return; } P.car = null; c.v = 0; P.x = p[0]; P.y = p[1]; sfx.out(); }
    else if (a.t === 'spot') { const sp = a.sp; if (sp.snd && sp.snd.startsWith('fish_') && window.E2Fish) { E2Fish.interact(sp.snd); return; } if (sp.snd === 'ski_open' && window.E2Ski) { E2Ski.open(); return; } if (sp.snd && sp.snd.startsWith('ferry_') && window.E2Euro && E2Euro.startFerry) { E2Euro.startFerry(sp.snd === 'ferry_to_e2' ? 'e2' : 'euro'); return; } if (sp.snd === 'enter_skycastle') { goThrough(() => enterDoor(960, 'skycastle')); return; } if (room && room.id === 'eiffel' && /stairs/.test(sp.what || '')) { const ent = (room.doors || []).find(dd => dd[1] === 'eiffel-top'); goThrough(() => enterDoor((ent && ent[0]) || 384, 'eiffel-top')); return; }
    if (sp.snd && sp.snd.startsWith('zelda_') && window.E2ZeldaCastle) { E2ZeldaCastle.interact(sp.snd, sp); return; }
    if (sp.snd && (sp.snd.startsWith('clothes_') || sp.snd === 'clothes') && window.E2Clothes) { E2Clothes.interact(sp.snd, sp); return; }
    if (sp.snd && (sp.snd.startsWith('delivery_') || sp.snd === 'missions_board' || sp.snd.startsWith('missions_')) && window.E2Delivery) { if (E2Delivery.interact(sp.snd, sp)) return; }
    if (sp.snd && sp.snd.startsWith('orange_')) { if (window.OrangeStore) { OrangeStore.interact(sp.snd, sp); return; } loadOrange(() => { if (window.OrangeStore) OrangeStore.interact(sp.snd, sp); }); return; }
    if (sp.snd && sp.snd.startsWith('customs_') && window.E2Customs) { E2Customs.open(sp.snd); return; } if (sp.snd && sp.snd.startsWith('cab:')) { const cn = { ast: 'Asteroids', brk: 'Breakout', rail: 'Rail Runner', snk: 'Snake', flp: 'Flappy Flight', e2: 'E2 World' }[sp.snd.slice(4)]; if (cn) { openDesk(cn, 'https://openarcade.lol/cabinetgames/?g=' + sp.snd.slice(4) + '&v=2'); setTimeout(() => { const fr = $('#deskFrame'); if (fr) { try { fr.focus(); } catch (e) {} } }, 400); return; } } if (sp.snd === 'beachrun') { openDesk('Beach Run!', 'https://e2.life/BeachRun/'); return; } if (sp.snd === 'ridgerunner') { openDesk('Ridge Runner', 'https://openarcade.lol/ridgerunner/'); return; } if (sp.snd === 'pong') { openPong(); return; } if (sp.snd === 'atm') { openAtm(); return; } if (sp.snd === 'hub') { openHub(); return; } if (sp.snd === 'design') { openDesign(); return; } if (sp.snd === 'hiring') { openHiring(); return; } if (sp.snd === 'partner') { openPartner(); return; } if (sp.snd === 'commerce') { openDesk('Commerce', 'https://e2.life/commerce'); return; } if (sp.snd === 'davedesk') { openDesk("Dave's Dashboard", 'https://e2.life/d/'); return; } if (sp.snd === 'harshdesk') { openDesk("Harsh's Games", 'https://openarcade.lol/harshgames/'); return; } if (sp.snd === 'davepage') { openDesk("Dave's Computer", 'https://e2.life/DaveComputer/'); return; } if (sp.snd === 'dhpage') { openDesk("Harsh's Computer", 'https://e2.life/dh/'); return; } if (sp.snd === 'harshvid') { openDesk('Harsh From India', 'https://youboob.lol/watch/up-mwjgvgvty42g'); return; } if (sp.snd === 'analytics') { openDesk('Analytics', 'https://e2.life/analytics/'); return; } if (sp.snd === 'goals') { openDesk('Goals', 'https://e2.life/goals/'); return; } if (sp.snd === 'llama') { openDesk('LlamaChat', 'https://llamachat.lol/'); return; } if (sp.snd === 'studio') { openDesk('The Studio', 'https://www.thestudio.io/'); return; }

        if (sp.snd === 'glove') { noteTalked('glove'); if (window.E2Talk) E2Talk.open({ id: 'glove', name: 'G Love', x: sp.x, y: sp.y, lines: ['You are on E2 Radio, baby. I take requests, so ask me for a song and the whole island hears it.', 'Funk, soul, and the classics. That is the format, and the format is forever.', 'See a record you like in the crates? Point me at it and I will spin it.'] }); return; } if (sp.snd === 'scoreboard') { openDesk('E2 Scoreboard', 'https://e2.life/scoreboard/'); return; } if (sp.snd === 'dineshdesk') { openDesk('Servers', 'https://e2.life/servers/'); return; } if (sp.snd === 'mikedesk') { openDesk("Mike's Computer: Tasks", 'https://openarcade.lol/mike/'); return; } if (sp.snd === 'samdesk') { openDesk("Sam's Computer: Community Scoreboard", 'https://openarcade.lol/sam/scoreboard/'); return; } if (sp.snd === 'quezzastore') { openDesk("Quezza's Store", 'https://tenerr.net/quezza'); return; } if (sp.snd === 'sallydesk') { openDesk("Sally's Computer: Music", 'https://openarcade.lol/sally/'); return; } if (sp.snd === 'chadwickdesk') { openDesk("Chadwick's Computer: Gym", 'https://openarcade.lol/chadwick/'); return; } if (sp.snd === 'stevedesk') { openDesk("Steve's Computer: Incentives", 'https://e2.life/bounties/'); return; } const me = sp.name === 'me'; say({ id: me ? S.id : null, name: me ? C.CAST[S.id].name : sp.name, face: spotFace(sp) }, sp.lines[sp.li++ % sp.lines.length]); if (sp.snd === 'woof') { tone(300, .09, 'square', .06, -80); setTimeout(() => tone(340, .1, 'square', .06, -90), 170); } if (sp.meet && sp.meet !== S.id && !S.met.includes(sp.meet)) { S.met.push(sp.meet); sfx.meet(); hud(); save(); checkWin(); } }
    else if (a.t === 'roomDoor') goThrough(() => enterDoor(a.dx, a.id));
    else if (a.t === 'door') { if (!foodGate(a.d)) goThrough(() => enterRoom(a.d)); }
    else if (a.t === 'train') { P.train = true; sfx.door(); banner('E2 Express', TR.at ? 'All aboard' : 'Hold on', 1800); }
    else if (a.t === 'offtrain') { const c = TR.cars[1], p = freeSpot(Math.round(c.x), Math.round(c.y + 20), 5, 3, 0, null, 120); if (!p) { banner('No room to hop off here', 'Hmm', 1400); return; } P.train = false; P.x = p[0]; P.y = p[1]; P.dir = 0; sfx.out(); }
    else if (a.t === 'piano') openPiano(a.it);
    else if (a.t === 'tv') openHub();
    else if (a.t === 'board') openDesign(); else if (a.t === 'hiring') openHiring(); else if (a.t === 'partner') openPartner(); else if (a.t === 'commerce') openDesk('Commerce', 'https://e2.life/commerce'); else if (a.t === 'davedesk') openDesk("Dave's Dashboard", 'https://e2.life/d/'); else if (a.t === 'harshdesk') openDesk("Harsh's Games", 'https://openarcade.lol/harshgames/'); else if (a.t === 'ofatm') openAtm();
    else if (a.t === 'joke') { P.dir = 0; say({ id: S.id, name: C.CAST[S.id].name }, W.JOKES[(jokeI++) % W.JOKES.length]); setTimeout(() => { for (let i = 0; i < 9; i++) setTimeout(() => tone(500 + Math.random() * 500, .07, 'triangle', .04), i * 70 + Math.random() * 40); }, 1900); }
    else if (a.t === 'cartbuy') {
      const was = !!S.foodie;
      // Empanadas are free now (Dave, Nov 23 2026: "Don't charge 20P"). No wallet touch.
      if (!was) { S.foodie = true; save(); }
      grantItem('empanada');
      if (window.E2PaintTippy) E2PaintTippy();
      sfx.found();
      banner(was ? 'Another empanada! Free' : 'Empanada! Restaurants unlocked', "Ermalieh's empanada cart", 2600);
    }
    else if (a.t === 'juicebuy') {
      let paid = false;
      if (window.E2WalletSpend) paid = E2WalletSpend(0.25);
      else { const v = parseFloat(localStorage.getItem('e2w2d-wallet') || ''); const bal = isNaN(v) ? 0 : v; if (bal >= 0.25) { try { localStorage.setItem('e2w2d-wallet', String(bal - 0.25)); } catch (e) {} paid = true; } }
      if (!paid) { banner('Not enough pesos', 'A grape juice is \u20B10.25. Friends can $tip you in chat!', 2800); tone(180, .08, 'square', .05); return; }
      grantItem('grapejuice');
      if (window.E2PaintTippy) E2PaintTippy();
      sfx.found();
      banner('Grape juice! \uD83C\uDF47 \u20B10.25', 'Corner Grocery', 2600);
    }
    else if (a.t === 'closed') { tone(180, .06, 'square', .05); setTimeout(() => tone(180, .06, 'square', .05), 120); banner(a.d.b.house ? 'Nobody home' : 'Closed today', 'Knock knock', 1300); }
    else if (a.t === 'skyportal') { if (!skyOpen()) { banner('Talk to 4 people on the island to open the Sky Portal (' + skyCount() + '/4)', 'Sky Portal', 2800); tone(180, .08, 'square', .05); } else goThrough(enterSky); }
    else if (a.t === 'skyleave' || a.t === 'skyballoon') goThrough(leaveRoom);
    else if (a.t === 'picnic') { P.x = a.it.x + (a.it.spr.width >> 1); P.y = a.it.y + a.it.spr.height - 8; P.dir = 0; P.mv = false; banner('You sit for a picnic', 'Sky Islands', 2200); }
    else if (a.t === 'lookout') openLookout();
    else if (a.t === 'chime') { tone(784, .12, 'sine', .06); setTimeout(() => tone(988, .16, 'sine', .05), 90); setTimeout(() => tone(1174, .22, 'sine', .04), 200); banner('The chime rings out over the clouds', 'Wind Chime', 1800); }
  }
  /* Side-scroller mode (the Welcome Center, Dave Nov 22 2026): inside, you
     walk left to the coin and Space jumps, with Super E2's own physics
     copied number for number: jump velocity 690 + 30% of your run speed,
     gravity 1650 while rising with jump held and 3400 otherwise, terminal
     fall 860, walk 130 / run 210, plus its coyote time and jump buffer. */
  let sideVy = 0, sideCoyote = 0, sideBuffer = 0, sideJumpWas = false;
  function sideMove(dt) {
    if (dlg || piano || assignOpen || !elMap.hidden || !elHub.hidden || (window.E2Delivery && E2Delivery.panelOpen && E2Delivery.panelOpen())) { P.mv = false; return; }
    const k = room.pw / room.ref[0], floorY = room.side.floor * k;
    const plats = (room.side.plats || []).map(([px, tp, pw2]) => [px * k, tp * k, pw2 * k]);
    if (P.dir === 3 || P.dir === 0) P.dir = 1;
    /* ACTION jumps too (Dave, Nov 22 2026, on his phone in the Welcome
       Center: "Make action button jump here!"): the touch ACTION button and
       the E key are jump inputs in side rooms, held for a full jump, tapped
       for a hop. If an interaction is in reach (the island map), ACTION
       still talks instead of jumping. */
    const actKey = actHeld || keys.has('e');
    const jumpKey = keys.has(' ') || keys.has('w') || keys.has('arrowup') || stick.y < -.55 || actKey;
    if (jumpKey && !sideJumpWas) { if (actKey && nearest()) { /* interaction wins this press */ } else { sideBuffer = .12; actQ = false; } }
    sideJumpWas = jumpKey;
    const run = keys.has('shift'), maxV = run ? 210 : 130;
    let dir = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    if (!dir && Math.abs(stick.x) > .2) dir = Math.sign(stick.x);
    const vx = dir * maxV;
    P.mv = !!dir;
    if (dir) { P.dir = dir < 0 ? 1 : 2; P.t += dt * (run ? 12 : 9); }
    let nx = P.x + vx * dt;
    for (const [px, top, pw2] of plats) {
      if (P.y > top + 10 && P.x <= px - 8 && nx > px - 8) nx = px - 8;
      if (P.y > top + 10 && P.x >= px + pw2 + 8 && nx < px + pw2 + 8) nx = px + pw2 + 8;
    }
    P.x = Math.max(16, Math.min(room.pw - 12, nx));
    sideBuffer -= dt;
    if (sideBuffer > 0 && sideCoyote > 0) { sideVy = -(690 + Math.abs(vx) * .3); sideBuffer = 0; sideCoyote = 0; tone(500, .09, 'square', .045, 180); }
    const grav = sideVy < 0 && jumpKey ? 1650 : 3400;
    sideVy = Math.min(sideVy + grav * dt, 860);
    const prevY = P.y;
    P.y += sideVy * dt;
    let g = floorY;
    for (const [px, top, pw2] of plats) if (P.x >= px - 6 && P.x <= px + pw2 + 6 && prevY <= top + 1 && P.y >= top) g = Math.min(g, top);
    let landed = false;
    if (sideVy >= 0 && P.y >= g) { P.y = g; sideVy = 0; landed = true; }
    sideCoyote = landed ? .09 : Math.max(0, sideCoyote - dt);
    if (P.x >= room.pw - 14) { sideVy = 0; goThrough(leaveRoom); return; }
    coinTick();
  }
  function update(dt) { frameDt = dt;
    if (window.E2Ski && E2Ski.active()) { E2Ski.step(dt); return; }
    if (settleAt.length && clock >= settleAt[0]) { settleAt.shift(); teleportSettle(); }
    doorTick(dt);
    clock += dt; wf = (clock * 2 | 0) % 2;
    if (room && room.id === 'sky') { ensureSkyFauna(); updateSkyFauna(dt); }
    if (dlg) { dlg.t += dt; const n = Math.min(dlg.text.length, dlg.t * 68 | 0); if (n !== dlg.i) { dlg.i = n; elDText.textContent = dlg.text.slice(0, n); if (n % 3 === 0) sfx.talk(); } if (actQ) { actQ = false; if (dlg.i < dlg.text.length) dlg.t = 99; else { dlg = null; $('#dialog').hidden = true; } } }
    let ix = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + stick.x, iy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0) + stick.y;
    const il = Math.hypot(ix, iy); if (il > 1) { ix /= il; iy /= il; }
    const hubOn = !elHub.hidden; if (hubOn) actQ = false;
    if (dlg || piano || hubOn || assignOpen || !elMap.hidden) ix = iy = 0;
    trainUpdate(dt); if (!elMap.hidden) mapLive(); miniLive();
    const run = keys.has('shift') || Math.hypot(stick.x, stick.y) > .92, moving = Math.hypot(ix, iy) > .1;
    if (P.train) { const c = TR.cars[1]; P.x = c.x; P.y = c.y; P.mv = false; }
    else if (P.car && P.car.scripted && window.E2Euro && E2Euro.ferryTick) {
      if (actQ || keys.has('escape')) { actQ = false; E2Euro.ferrySkip(); }
      else E2Euro.ferryTick(dt);
    } else if (P.car) {
      const c = P.car, mode = c.fly || c.balloon ? 3 : c.boat ? 2 : 1, tc = tileAt(c.x, c.y), road = tc === K.PATH || M.decals.some(d => c.x >= d.x && c.x < d.x + d.w && c.y >= d.y && c.y < d.y + d.h);
      c.t = Date.now();   // newest-moved stamp: parked-car positions ride the heartbeat (review item 4)
      const top = room ? 110 : c.kind === 'cigarette' ? 320 : c.kind === 'plane' ? 300 : c.kind === 'ferry' ? 120 : c.boat ? 170 : c.balloon ? 135 : c.kind === 'tractor' ? 95 : road ? 215 : tc === K.SAND ? 150 : 135; c.v += ((moving ? top : 0) - c.v) * Math.min(1, dt * (moving ? 2.2 : 4));
      if (moving) { c.ix = ix; c.iy = iy; c.dir = Math.abs(ix) >= Math.abs(iy) ? (ix < 0 ? 1 : 2) : (iy < 0 ? 3 : 0); }
      if (c.v > 2 && c.ix !== undefined) { const sx = c.ix * c.v * dt, sy = c.iy * c.v * dt; let hit = 0; if (!blocked(c.x + sx, c.y - 5, 9, 7, mode, c)) c.x += sx; else hit++; if (!blocked(c.x, c.y - 5 + sy, 9, 7, mode, c)) c.y += sy; else hit++; if (hit === 2 || (hit && (Math.abs(c.ix) < .2 || Math.abs(c.iy) < .2))) c.v *= .5; }
      P.x = c.x; P.y = c.y; P.dir = c.dir;
      if ((c.balloon || c.fly) && !room) { if (P.x < 1322 && P.y < 170) goThrough(enterSkyBalloon); else if (P.x < 1632 && P.y < 480 && clock - (enterSkyBalloon.hintAt || -99) > 30) { enterSkyBalloon.hintAt = clock; banner('Sky World', 'Fly to the very top-left corner', 2000); } }
      if (c.kind === 'tractor' && !room) {
        const FX = FARM_FIELD.x, FY = FARM_FIELD.y, FW = FARM_FIELD.w, FH = FARM_FIELD.h;
        if (window.E2Delivery && E2Delivery.mowTick) E2Delivery.mowTick(P, c);
        if (P.x > FX - 20 && P.x < FX + FW + 20 && P.y > FY - 16 && P.y < FY + FH + 16) {
          for (let gx = Math.max(0, ((P.x - 15 - FX) / MOW_TW) | 0); gx <= Math.min(MOW_COLS - 1, ((P.x + 15 - FX) / MOW_TW) | 0); gx++)
            for (let gy = Math.max(0, ((P.y - 11 - FY) / MOW_TW) | 0); gy <= Math.min(MOW_ROWS - 1, ((P.y + 11 - FY) / MOW_TW) | 0); gy++) {
              const k = gx + ',' + gy;
              if (!mowed.has(k)) {
                mowed.add(k);
                const done = mowed.size >= Math.ceil(MOW_CELLS * 0.95);
                const missionCut = window.E2Delivery && E2Delivery.mowing && E2Delivery.mowing();
                if (done && !mowDoneAt && !missionCut) { mowDoneAt = performance.now(); try { localStorage.setItem('e2w2d-farm-mowed', '1'); } catch (e) {} grantItem('haybale'); banner('Field mowed! Golden Hay Bale earned', 'E2 Farm', 3400); sfx.win(); }
              }
            }
        }
      }
      if (c.kind === 'monster') {
        if (room) {
          if (room.id === 'customs' && !room.noExit && P.y > room.h * T - 6 && (c.dir === 0 || iy > .2)) {
            leaveRoom(); c.x = P.x; c.y = P.y + 14; c.room = null; c.v = 20; c.dir = 0; P.y = c.y;
          }
        } else if (moving && iy < -.3) for (const d of doors) if (!d.closed && d.b && d.b.enter === 'customs' && Math.abs(P.x - d.x) < 65 && P.y - d.y >= 0 && P.y - d.y <= 42) {
          enterRoom(d);
          c.x = room.dx || (room.w * 8);
          c.y = room.h * T - 70;
          P.x = c.x;
          P.y = c.y;
          c.room = room;
          c.v = 30;
          c.dir = 3;
          break;
        }
      }
      if (c.kind === 'bike') { if (room) { if (!room.noExit && P.y > room.h * T - 3) { leaveRoom(); c.x = P.x; c.y = P.y; c.room = room; c.v = 0; } } else if (moving && iy < -.3) for (const d of doors) if (!d.closed && Math.abs(P.x - d.x) < 28 && P.y - d.y >= 4 && P.y - d.y <= 30) { if (foodGate(d)) break; enterRoom(d); c.x = P.x; c.y = P.y; c.room = room; c.v = 0; break; } }
      if (!c.boat && !c.balloon && !c.fly && c.kind !== 'bike') { // land cars drive out of rooms, and into the Garage / Customs (Dave, Nov 23 2026: drive them all)
        if (room) { if (!room.noExit && P.y > room.h * T - 3 && (c.dir === 0 || iy > .2)) { leaveRoom(); c.x = P.x; c.y = P.y + 14; c.room = null; c.v = 20; c.dir = 0; P.y = c.y; } }
        else if (moving && iy < -.3) for (const d of doors) if (!d.closed && d.b && (d.b.enter === 'garage' || d.b.enter === 'customs') && Math.abs(P.x - d.x) < 40 && P.y - d.y >= 0 && P.y - d.y <= 42) { enterRoom(d); c.x = room.dx || (room.w * 8); c.y = room.h * T - 70; P.x = c.x; P.y = c.y; c.room = room; c.v = 0; c.dir = 3; break; }
      }
    } else if (P.ride) {
      const c = P.ride;
      if (!c.remote) { swimOK = true; const p = freeSpot(Math.round(c.x), Math.round(c.y + 22), 5, 3, 0, null, 150); swimOK = false; if (p) { P.x = p[0]; P.y = p[1]; } P.ride = null; }
      else { const st = rideSeats(c); let si = 0; try { const mine = (window.E2NetDbg && E2NetDbg.myId) || ''; for (const [pid, pp] of E2NetDbg.peers) if (pp.pr === cars.indexOf(c) && pid < mine) si++; } catch (e) {} si = Math.min(si, st.length - 1); P.x = c.x + st[si][0]; P.y = c.y + st[si][1]; P.dir = c.dir; P.mv = false; }
    } else if (P.mount) {
      const n = P.mount, sp = run ? 152 : 98; P.mv = moving; n.mv = 0;
      if (moving) { n.dir = Math.abs(ix) >= Math.abs(iy) ? (ix < 0 ? 1 : 2) : (iy < 0 ? 3 : 0); P.dir = n.dir; n.at = (n.at || 0) + dt * (run ? 11 : 8); const sx = ix * sp * dt, sy = iy * sp * dt; carOK = !!carAt(n.x, n.y - 2, null); if (!blocked(n.x + sx, n.y - 2, 5, 3, 0, n)) n.x += sx; if (!blocked(n.x, n.y - 2 + sy, 5, 3, 0, n)) n.y += sy; carOK = false; }
      P.x = n.x; P.y = n.y;
    } else if (room && room.side) { sideMove(dt);
    } else {
      const swimming = room ? inWater(P.x, P.y) : (tileAt(P.x, P.y) <= K.LAKE && !inWalk(P.x, P.y));
      const sp = (run ? 128 : 76) * (document.body.classList.contains('touch') ? 1.2 : 1) * (swimming ? .42 : 1); P.mv = moving;
      if (moving) { P.dir = Math.abs(ix) >= Math.abs(iy) ? (ix < 0 ? 1 : 2) : (iy < 0 ? 3 : 0); P.t += dt * (run ? 13 : 9); const sx = ix * sp * dt, sy = iy * sp * dt, ox = P.x, oy = P.y; swimOK = true; carOK = !room && !!carAt(P.x, P.y - 2, null); tryPushCart(sx, 0); if (!blocked(P.x + sx, P.y - 2, 5, 3, 0)) P.x += sx; tryPushCart(0, sy); if (!blocked(P.x, P.y - 2 + sy, 5, 3, 0)) P.y += sy; swimOK = false; carOK = false; if (!room && P.x === ox && P.y === oy) { P.stuckT = (P.stuckT || 0) + dt; if (P.stuckT > 1 && blocked(P.x + 9, P.y - 2, 5, 3, 0) && blocked(P.x - 9, P.y - 2, 5, 3, 0) && blocked(P.x, P.y - 2 + 9, 5, 3, 0) && blocked(P.x, P.y - 2 - 9, 5, 3, 0)) { const p = freeSpot(P.x, P.y, 5, 3, 0, null, 170); if (p) { P.x = p[0]; P.y = p[1]; banner('You wiggle free', 'Stuck spot', 1400); } P.stuckT = 0; } } else P.stuckT = 0; } else { P.t = 0; P.stuckT = 0; }
      coinTick();
      if (room && room.id === 'sky' && Math.hypot(P.x - 960, P.y - 165) < 28 && moving && iy < -.3) { goThrough(() => enterDoor(960, 'skycastle')); }
      if (room && room.id === 'skycastle' && window.E2ZeldaCastle) E2ZeldaCastle.checkStepOnSwitch(P.x, P.y);
      if (room) { if (!room.noExit && P.y > room.h * T - 3) goThrough(leaveRoom); else if (moving && iy < -.3 && room.doors) for (const [dx_, id] of room.doors) if (Math.abs(P.x - dx_) < 28 && P.y < (room.doorY || 60)) { goThrough(() => enterDoor(dx_, id)); break; } }
      else if (moving && iy < -.3) for (const d of doors) if (!d.closed && Math.abs(P.x - d.x) < 30 && P.y - d.y > -4 && P.y - d.y < 16) { if (!foodGate(d)) goThrough(() => enterRoom(d)); break; }
    }
    if (piano && actQ) { actQ = false; closePiano(); }
    const near = dlg || piano || hubOn || assignOpen || !elMap.hidden || (elLookout && !elLookout.hidden) || ($('#orange-store-overlay') && $('#orange-store-overlay').classList.contains('active')) || (window.E2Delivery && E2Delivery.panelOpen && E2Delivery.panelOpen()) ? null : nearest(), pr = elPrompt;
    if (near) { pr.hidden = false; const h = `<kbd>E</kbd>${near.label} <b>${near.what}</b>`; if (pr.dataset.h !== h) { pr.dataset.h = h; pr.innerHTML = h; } } else pr.hidden = true;
    if (actQ) { actQ = false; act(near); }
    /* team meeting housekeeping: the button only lives in La Oficina, and leaving mid-meeting ends it cleanly */
    const inOfi = room && room.id === 'oficina';
    if (meetBtn.hidden === !!inOfi) meetBtn.hidden = !inOfi;
    if (assignBtn.hidden === !!inOfi) assignBtn.hidden = !inOfi;
    if (deskBtn.hidden === !!inOfi) deskBtn.hidden = !inOfi;
    const inCustoms = room && room.id === 'customs';
    if (customsBtn) {
      if (customsBtn.hidden !== !inCustoms) {
        customsBtn.hidden = !inCustoms;
        customsBtn.style.display = inCustoms ? 'inline-flex' : 'none';
      }
    }
    const inClothes = room && room.id === 'clothes';
    if (clothesBtn) {
      if (clothesBtn.hidden !== !inClothes) {
        clothesBtn.hidden = !inClothes;
        clothesBtn.style.display = inClothes ? 'inline-flex' : 'none';
      }
    }
    if (window.E2Delivery && window.E2Delivery.update) window.E2Delivery.update(dt);
    if (window.E2Fish) E2Fish.update(dt);
    if (window.E2Marina) E2Marina.update(dt);
    if (window.E2Clothes && window.E2Clothes.updateHUD) {
      window.E2Clothes.updateHUD();
    }
    missionPollT -= dt; if (missionPollT <= 0) { missionPollT = 25; if (inOfi) pollMissions(); }
    if (meeting && !inOfi) endMeeting(true);
    squishCheck();
    /* the cast wander near home and turn to face you */
    for (const n of npcs) {
      if (n.room !== room || n === P.mount) continue; const d = Math.hypot(P.x - n.x, P.y - n.y);
      if (n.sqT !== undefined) { n.sqT += dt; n.mv = 0; if (n.sqT >= 5 && !n.sqPop) { n.sqPop = 1; tone(240, .12, 'square', .05, 220); } if (n.sqT >= 5.5) { n.sqT = undefined; n.sqPop = 0; n.sqCd = 1; } continue; }
      if (n.sqCd) { n.sqCd -= dt; if (n.sqCd <= 0) n.sqCd = undefined; }
      if (n.path) { /* walking to (or from) the meeting: follow the waypoint list, sliding along anything in the way */
        const tgt = n.path[0], dx = tgt[0] - n.x, dy = tgt[1] - n.y, l = Math.hypot(dx, dy), lastLeg = n.path.length === 1;
        if (l < (lastLeg ? 5 : 7)) { n.path.shift(); n.pl = undefined; if (!n.path.length) meetArrive(n); }
        else {
          const sx = dx / l * 48 * dt, sy = dy / l * 48 * dt; let moved = false;
          carOK = !!carAt(n.x, n.y - 2, null);
          if (!blocked(n.x + sx, n.y - 2 + sy, 5, 3, 0)) { n.x += sx; n.y += sy; moved = true; }
          else if (Math.abs(sx) > .01 && !blocked(n.x + sx, n.y - 2, 5, 3, 0)) { n.x += sx; moved = true; }
          else if (Math.abs(sy) > .01 && !blocked(n.x, n.y - 2 + sy, 5, 3, 0)) { n.y += sy; moved = true; }
          carOK = false;
          if (moved) { n.mv = 1; n.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0); n.at = (n.at || 0) + dt * 7; } else n.mv = 0;
          if (n.pl === undefined || l < n.pl - 0.25) { n.pl = l; n.stuck = 0; }
          else if ((n.stuck = (n.stuck || 0) + dt) > 1.5) { n.stuck = 0; n.pl = undefined; n.path.shift(); if (!n.path.length) meetArrive(n); }
        }
        continue;
      }
      if (n.hold) { n.mv = 0; if (n.working) { n.dir = n.face !== undefined ? n.face : n.dir; continue; } n.dir = d < 34 && !P.car ? (Math.abs(P.x - n.x) > Math.abs(P.y - n.y) ? (P.x < n.x ? 1 : 2) : (P.y < n.y ? 3 : 0)) : (n.face !== undefined ? n.face : n.dir); continue; }
      if (d < 34 && !P.car) { n.mv = 0; n.dir = Math.abs(P.x - n.x) > Math.abs(P.y - n.y) ? (P.x < n.x ? 1 : 2) : (P.y < n.y ? 3 : 0); continue; }
      n.t -= dt;
      if (n.mv) { const dx = n.tx - n.x, dy = n.ty - n.y, l = Math.hypot(dx, dy); if (l < 2 || n.t < -4) { n.mv = 0; n.t = n.slow ? 2.5 + Math.random() * 4 : 1.5 + Math.random() * 3.5; } else { const wsp = n.slow ? 12 : 30; const sx = dx / l * wsp * dt, sy = dy / l * wsp * dt; carOK = !!carAt(n.x, n.y - 2, null); if (blocked(n.x + sx, n.y - 2 + sy, 5, 3, 0)) { n.mv = 0; n.t = 1 + Math.random() * 2; } else { n.x += sx; n.y += sy; if (n.room) { const rw2 = n.room.w * T, rh2 = n.room.h * T; n.x = Math.max(14, Math.min(rw2 - 14, n.x)); n.y = Math.max(20, Math.min(rh2 - 8, n.y)); } n.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0); n.at = (n.at || 0) + dt * (n.slow ? 4 : 7); } carOK = false; } }
      else if (n.t <= 0 && n.range) { if (n.street) { n.tx = n.street[0] + Math.random() * (n.street[1] - n.street[0]); n.ty = n.hy + (Math.random() * 2 - 1) * 12; } else { n.tx = n.hx + (Math.random() * 2 - 1) * n.range; n.ty = n.hy + (Math.random() * 2 - 1) * n.range * .7; } n.mv = 1; n.t = 0; }
    }
    /* places */
    if (!room) {
      let here = (window.E2Euro && E2Euro.inEuro(P.x, P.y)) ? 'Euroville' : ((P.x >= 4992 || P.y >= 2560) ? 'Open Sea' : 'E2 Island'), hd = 1e9;
      for (const [id, name, x, y, r] of W.PLACES) {
        let inside, d = Math.hypot(P.x - x, P.y - y);
        const onE2 = P.x < 4992 && P.y < 2560;
        if (id === 'mountains') { inside = onE2 && P.y < 640 && [[0, -24], [-24, 0], [24, 0], [0, -40]].some(([a, b]) => tileAt(P.x + a, P.y + b) >= K.ROCK); d = 0; }
        else if (id === 'beach') { inside = onE2 && tileAt(P.x, P.y) === K.SAND && P.y > 1900; d = 500; }
        else if (id === 'lake') inside = onE2 && ([[0, -30], [-30, 0], [30, 0], [0, 30]].some(([a, b]) => tileAt(P.x + a, P.y + b) === K.LAKE) || (P.car && P.car.boat && tileAt(P.x, P.y) === K.LAKE));
        else inside = d < r;
        if (!inside) continue; if (d < hd) { hd = d; here = name; }
        if (!S.found.includes(id)) { S.found.push(id); sfx.found(); banner(name, 'Discovered', 3000); hud(); save(); checkWin(); }
      }
      if (here !== lastPlace) { lastPlace = here; elPlace.textContent = here; }
    } else { let nm = room.name; if (room.zones) for (const [zx, zy, zw, zh, zn] of room.zones) if (P.x >= zx && P.x < zx + zw && P.y >= zy && P.y < zy + zh) nm = zn; if (lastPlace !== nm) { lastPlace = nm; elPlace.textContent = nm; } }
    const [rw, rh] = roomSize(); const [cvw, cvh] = viewDims(); cam.x = rw <= cvw ? (rw - cvw) / 2 : Math.max(0, Math.min(rw - cvw, P.x - cvw / 2)); cam.y = rh <= cvh ? (rh - cvh) / 2 : Math.max(0, Math.min(rh - cvh, P.y - 8 - cvh / 2)); cam.x = Math.round(cam.x); cam.y = Math.round(cam.y);
  }

  /* ---------- draw ---------- */
  /* the cast: cut from the character sheet (cast.webp), 144x196 cells, feet at the bottom centre. Columns: front, side, back, back three-quarter.
     The sheet has one pose per view, so walking is animated here: legs lift in turn for front and back, and step open and closed for the side. */
  const CAST_ROW = { dave: 0, harsh: 1, sam: 2, sally: 3, dinesh: 4, chadwick: 5, marty: 6, jen: 7, jah: 8, ray: 9, mike: 10, henri: 11, glove: 12, jishal: 13 }, SC = 34 / 178, CUT = 160;
  let atlas = null;
  /* each walk frame is put together once, at the sheet's own resolution with whole-pixel moves, then drawn as a single image (no seams) */
  const frames = new Map();
  function frameOf(id, col, f, customOutfit) {
    const lookId = (customOutfit !== undefined) ? customOutfit : ((window.E2Clothes && window.E2Clothes.getLookId && (id === S.id || (S && S.id === id))) ? window.E2Clothes.getLookId() : null);
    const key = id + (lookId ? ('_' + lookId) : '') + col + f;
    let cv = frames.get(key); if (cv) return cv;
    const m = A.mk(144, 196), cg = m[1];
    const look = (lookId && window.E2Clothes && window.E2Clothes.parseLook) ? window.E2Clothes.parseLook(lookId, id) : null;
    const outfitId = look && look.outfit ? look.outfit : null;
    const outfitSheet = (outfitId && window.E2Clothes) ? window.E2Clothes.getOutfitSheet(id, outfitId) : null;
    const srcAtlas = outfitSheet || atlas;
    const sx = col * 144;
    const sy = outfitSheet ? 0 : CAST_ROW[id] * 196;
    cv = m[0];
    const D = (x, y, w, h, dx, dy, dw) => cg.drawImage(srcAtlas, sx + x, sy + y, w, h, Math.round(dx), dy, Math.round(dw === undefined ? w : dw), h);
    if (col !== 1) { D(0, CUT, 72, 36, 0, CUT + (f === 1 ? -9 : 0)); D(72, CUT, 72, 36, 72, CUT + (f === 3 ? -9 : 0)); D(0, 0, 144, CUT, 0, 0); }
    else if (f === 1) D(0, 0, 144, 196, 0, 0);
    else { const w = 90; D(0, CUT, 144, 36, 72 - w / 2, CUT, w); D(0, 0, 144, CUT, 0, 0); }
    if (lookId && window.E2Clothes && window.E2Clothes.paintAccessories) window.E2Clothes.paintAccessories(cv, id, col, lookId);
    frames.set(key, cv); return cv;
  }
  function pose(c, id, dir, fr, X, Y, k, moving, customOutfit) { // k = output pixels per source pixel
    const col = dir === 0 ? 0 : dir === 3 ? 2 : 1, f = col !== 1 ? fr % 4 : (moving && fr % 2 === 1 ? 1 : 0), img = frameOf(id, col, f, customOutfit);
    c.save(); c.translate(X, Y - (moving && fr % 2 === 1 ? .6 * k / SC : 0)); if (dir === 2) c.scale(-1, 1);
    c.drawImage(img, 0, 0, 144, 196, -72 * k, -192 * k, 144 * k, 196 * k); c.restore();
  }
  function drawChar(id, x, y, dir, fr, mark, moving, customOutfit) {
    const X = Math.round(x) - cam.x, Y = Math.round(y) - cam.y, csf = room ? (room.charScale || 1) : 1, csc = SC * csf;
    if (room ? inWater(x, y) : (tileAt(x, y) <= K.LAKE && !inWalk(x, y))) { // swimming: head above the water, ripples at the shoulders
      const wob = Math.sin(clock * 3 + x * .1) * 1.2;
      g.strokeStyle = 'rgba(233,247,255,.75)'; g.lineWidth = 1; g.beginPath(); g.ellipse(X, Y - 19, 11 + wob, 3, 0, 0, 7); g.stroke(); g.strokeStyle = 'rgba(43,108,196,.85)'; g.beginPath(); g.ellipse(X, Y - 18, 14 + wob, 4, 0, 0, 7); g.stroke();
      g.save(); g.beginPath(); g.rect(X - 14, Y - 48, 28, 29); g.clip();
      if (atlas) { g.imageSmoothingEnabled = csc * Z < 1; pose(g, id, dir, fr, X, Y - 5, csc, moving, customOutfit); g.imageSmoothingEnabled = false; }
      else g.drawImage(C.sheet(id), fr * 24, dir * 32, 24, 32, X - 12, Y - 36, 24, 32);
      g.restore();
      if (mark) { const b = Math.round(Math.sin(clock * 5) * 1.5), t = (id === 'harsh' || id === 'ray' ? 49 : 47) * (room ? (room.charScale || 1) : 1); g.fillStyle = '#231a2e'; g.fillRect(X - 2, Y - t + b, 5, 10); g.fillStyle = '#ffd23f'; g.fillRect(X - 1, Y - t + 1 + b, 3, 5); g.fillRect(X - 1, Y - t + 7 + b, 3, 2); }
      return;
    }
    g.fillStyle = 'rgba(20,30,50,.26)'; g.fillRect(X - 8, Y - 2, 16, 4); g.fillRect(X - 6, Y - 3, 12, 6);
    if (atlas) { g.imageSmoothingEnabled = csc * Z < 1; pose(g, id, dir, fr, X, Y + 1, csc, moving, customOutfit); g.imageSmoothingEnabled = false; }
    else g.drawImage(C.sheet(id), fr * 24, dir * 32, 24, 32, X - 12, Y - 30, 24, 32);
    if (mark) { const b = Math.round(Math.sin(clock * 5) * 1.5), t = (id === 'harsh' || id === 'ray' ? 49 : 47) * (room ? (room.charScale || 1) : 1); g.fillStyle = '#231a2e'; g.fillRect(X - 2, Y - t + b, 5, 10); g.fillStyle = '#ffd23f'; g.fillRect(X - 1, Y - t + 1 + b, 3, 5); g.fillRect(X - 1, Y - t + 7 + b, 3, 2); }
  }
  /* you, seen through the coach window (or up through the roof hatch when the train runs north or south) */
  function rider(c, X, Y) {
    const side = c.o === 'r' || c.o === 'l', k = SC * .52, row = CAST_ROW[S.id] * 196, hat = S.id === 'harsh' || S.id === 'ray', col = side ? 1 : c.o === 'd' ? 0 : 2;
    let wx, wy, ww, wh; if (side) { wx = X - 25 + (c.o === 'r' ? 25 : 17); wy = Y - 19 + 10; ww = 8; wh = 10; } else { wx = X - 6; wy = Y - 8; ww = 12; wh = 13; g.fillStyle = '#231a2e'; g.fillRect(wx - 1, wy - 1, ww + 2, wh + 2); g.fillStyle = '#3a4a6a'; g.fillRect(wx, wy, ww, wh); }
    if (side) { g.fillStyle = '#bfe6f4'; g.fillRect(wx, wy, ww, wh); g.fillStyle = '#fff'; g.fillRect(wx, wy, ww, 1); }
    g.save(); g.beginPath(); g.rect(wx, wy, ww, wh); g.clip(); g.translate(wx + ww / 2, wy + wh / 2 + 1); if (c.o === 'r') g.scale(-1, 1);
    g.imageSmoothingEnabled = true; g.drawImage(atlas, col * 144, row, 144, 124, -72 * k, -(hat ? 78 : 70) * k, 144 * k, 124 * k); g.imageSmoothingEnabled = false; g.restore();
  }
  function drawBlockyS(n) { if (room && room.charScale) { const X = n.x - cam.x, Y = n.y - cam.y; g.save(); g.translate(X, Y); g.scale(room.charScale, room.charScale); g.translate(-X, -Y); drawBlocky(n); g.restore(); } else drawBlocky(n); }
  function drawBlocky(n) {
    const X = Math.round(n.x) - cam.x, Y = Math.round(n.y) - cam.y, L = n.look || {};
    const skin = L.skin || '#e8b48c', hair = L.hair || '#2a1c12', shirt = L.shirt || '#2b5ea7', pants = L.pants || '#33526e';
    const ph = n.mv ? ((n.at || 0) | 0) % 2 : 0, bob = n.mv && ph ? -1 : 0;
    const l1 = n.mv ? (ph ? 3 : 0) : 0, l2 = n.mv ? (ph ? 0 : 3) : 0;
    g.fillStyle = 'rgba(20,30,50,.26)'; g.fillRect(X - 8, Y - 2, 16, 4);
    g.fillStyle = pants; g.fillRect(X - 6, Y - 9 + l1, 5, 9 - l1); g.fillRect(X + 1, Y - 9 + l2, 5, 9 - l2);
    g.fillStyle = shirt; g.fillRect(X - 10, Y - 21 + bob + (n.mv ? l2 : 0), 3, 10); g.fillRect(X + 7, Y - 21 + bob + (n.mv ? l1 : 0), 3, 10); g.fillRect(X - 7, Y - 21 + bob, 14, 12);
    g.fillStyle = skin; g.fillRect(X - 6, Y - 34 + bob, 12, 12);
    g.fillStyle = hair;
    if (n.dir === 3) g.fillRect(X - 6, Y - 34 + bob, 12, 12);
    else { g.fillRect(X - 6, Y - 34 + bob, 12, 4); g.fillRect(X - 6, Y - 34 + bob, 2, 7); g.fillRect(X + 4, Y - 34 + bob, 2, 7); }
    if (n.dir === 0) { g.fillStyle = '#221a14'; g.fillRect(X - 4, Y - 27 + bob, 2, 3); g.fillRect(X + 2, Y - 27 + bob, 2, 3); g.fillRect(X - 2, Y - 23 + bob, 4, 1); }
    else if (n.dir === 1) { g.fillStyle = '#221a14'; g.fillRect(X - 4, Y - 27 + bob, 2, 3); }
    else if (n.dir === 2) { g.fillStyle = '#221a14'; g.fillRect(X + 2, Y - 27 + bob, 2, 3); }
  }
  const llamaSpr = [null, null, null, null];   // the Oficina llama's frames, cut from the art.js llama prop (Dave, Nov 23 2026)
  function drawLlamaW(n) { const f = n.mv ? (((n.at || 0) | 0) % 2) + 1 : 0; if (!llamaSpr[f]) llamaSpr[f] = A.prop('llama', f); const spr = llamaSpr[f]; if (!spr || !spr.width) return; const X = Math.round(n.x) - cam.x, Y = Math.round(n.y) - cam.y; g.fillStyle = 'rgba(20,30,50,.26)'; g.fillRect(X - 16, Y - 3, 32, 5); g.save(); g.translate(X, Y); if (n.dir === 1) g.scale(-1, 1); g.imageSmoothingEnabled = false; g.drawImage(spr, -17, -34, 34, 34); g.restore(); }
  function drawCritter(n) { if (n.kind === 'llama') { drawLlamaW(n); return; } if (n.kind !== 'dino' && FARMROW[n.kind] !== undefined) { if (!ok(animals)) return; const X = Math.round(n.x) - cam.x, Y = Math.round(n.y) - cam.y, f = n.mv ? ((n.at || 0) | 0) % 4 : 0, sw = n.kind === 'cow' ? 40 : 28; g.fillStyle = 'rgba(20,30,50,.26)'; g.fillRect(X - sw / 2, Y - 3, sw, 5); g.save(); g.translate(X, Y); if (n.dir === 2) g.scale(-1, 1); g.drawImage(animals, f * 32, FARMROW[n.kind] * 32, 32, 32, -32, -60, 64, 64); g.restore(); return; } if (!ok(extras)) return; const X = Math.round(n.x) - cam.x, Y = Math.round(n.y) - cam.y, f = n.mv ? ((n.at || 0) | 0) % 4 : 0, side = n.dir === 1 || n.dir === 2; g.fillStyle = 'rgba(20,30,50,.26)'; g.fillRect(X - (side ? 32 : 20), Y - 3, side ? 64 : 40, 5); g.save(); g.translate(X, Y); if (n.dir === 2) g.scale(-1, 1); const DS = 2.0; g.drawImage(extras, (side ? 4 + f : f) * EW, (n.dir === 3 ? 2 : 1) * EH, EW, EH, -EW * DS / 2, -EH * DS + 4, EW * DS, EH * DS); g.restore(); }
  function drawPile(d) {
    const X = Math.round(d.x) - cam.x, Y = Math.round(d.y) - cam.y, now = Date.now();
    const left = Math.max(0, (d.endsAt - now) / 75000), claimed = !!d.claimedByMe;
    /* The pile (Dave, Nov 22 2026, his design): standing coins, one for P1,
       overlapping and spreading left and right as the amount grows. No coin
       stack, and the time left is a thin gold arc under the coins, never the
       old white donut ring. */
    const SPREAD = [[-3.3, 0, .86], [3.3, 0, .86], [-2.5, -.04, .9], [2.5, -.04, .9], [-1.68, -.14, .94], [1.68, -.14, .94], [-.85, -.08, .97], [.85, -.08, .97], [0, .04, 1]];
    const nCoin = d.pesos <= 1 ? 1 : d.pesos <= 5 ? 3 : d.pesos <= 10 ? 5 : d.pesos <= 20 ? 7 : d.pesos < 100 ? 9 : 11;
    const coins = nCoin > 9 ? [[-4.1, .02, .82], [4.1, .02, .82]].concat(SPREAD) : SPREAD.slice(SPREAD.length - nCoin);
    const R = 11, pileW = (Math.max(...coins.map(c => Math.abs(c[0]))) + 1) * R;
    g.fillStyle = 'rgba(20,16,8,.3)'; g.beginPath(); g.ellipse(X, Y + 5, pileW * .92, 5, 0, 0, 7); g.fill();
    if (!claimed && !d.mine && now < d.endsAt) { const pr = (now % 1600) / 1600; g.strokeStyle = 'rgba(255,210,63,' + (0.55 * (1 - pr)).toFixed(2) + ')'; g.lineWidth = 2; g.beginPath(); g.ellipse(X, Y + 3, pileW * .92 + pr * 16, 5 + pr * 6, 0, 0, 7); g.stroke(); }
    g.strokeStyle = 'rgba(255,210,63,.28)'; g.lineWidth = 2; g.beginPath(); g.ellipse(X, Y + 5, pileW * .92, 5, 0, 0, 7); g.stroke();
    if (left > 0) { g.strokeStyle = '#ffd23f'; g.beginPath(); g.ellipse(X, Y + 5, pileW * .92, 5, 0, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2); g.stroke(); }
    g.textAlign = 'center';
    for (const [ox, oy, sc] of coins) { const cx = X + ox * R, cy = Y - 6 + oy * R, r = R * sc; g.fillStyle = '#f2c12e'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.strokeStyle = '#a87e14'; g.lineWidth = 1.5; g.stroke(); g.strokeStyle = '#d9a41f'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, r * .72, 0, 7); g.stroke(); g.fillStyle = '#7a5a00'; g.font = 'bold ' + Math.round(r * 1.05) + 'px sans-serif'; g.fillText('\u20B1', cx, cy + r * .38); }
    if (claimed) { g.fillStyle = '#2fbf71'; g.beginPath(); g.arc(X + 10, Y - 16, 5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 8px sans-serif'; g.fillText('\u2713', X + 10, Y - 13.5); }
    g.font = 'bold 10px sans-serif'; const lbl = '\u20B1' + d.pesos; const wdt = g.measureText(lbl).width + 8; g.fillStyle = 'rgba(10,14,26,.75)'; g.beginPath(); g.roundRect(X - wdt / 2, Y - 41, wdt, 13, 6); g.fill(); g.fillStyle = '#ffd23f'; g.fillText(lbl, X, Y - 31);
    g.font = '7px sans-serif'; g.fillStyle = 'rgba(255,255,255,.9)'; g.fillText(d.mine ? 'your airdrop' : d.fromName + "'s airdrop", X, Y + 16);
    if (!claimed && !d.mine && now < d.endsAt && Math.hypot(P.x - d.x, P.y - d.y) < 110) { g.font = 'bold 8px sans-serif'; g.fillStyle = '#fff'; g.fillText(auth ? 'walk over to claim' : 'log in to claim', X, Y - 47 - Math.sin(now / 300) * 1.5); }
    g.textAlign = 'start';
  }
  function drawCar(c) { if (c.kind === 'bike' && c === P.car && S.id === 'dave' && ok(extras)) { const a = c.ix === undefined ? Math.PI / 2 : Math.atan2(c.iy, c.ix), i = ((Math.round((a - Math.PI / 2) / (Math.PI / 4)) % 8) + 8) % 8, X = Math.round(c.x) - cam.x, Y = Math.round(c.y) - cam.y; g.fillStyle = 'rgba(20,30,50,.25)'; g.fillRect(X - 12, Y - 1, 24, 5); g.drawImage(extras, i * EW, 0, EW, EH, X - EW / 2, Y - EH + 8, EW, EH); return; }
    const diag = c.ix !== undefined && c.v > 2 && Math.abs(c.ix) > .25 && Math.abs(c.iy) > .25, k = diag ? (c.iy > 0 ? 'd' : 'u') + (c.ix > 0 ? 'r' : 'l') : DIRNAMES[c.dir], s = c.spr[k] || c.spr[DIRNAMES[c.dir]], X = Math.round(c.x) - cam.x, Y = Math.round(c.y) - cam.y, side = !diag && (c.dir === 1 || c.dir === 2), bob = (c.boat ? Math.round(Math.sin(clock * 3 + c.x) * 1) : (c.balloon || c.fly) ? (() => { const occ = c === P.car || c.remote || P.ride === c; const tgt = occ ? (c.fly ? 24 : 30) : 0; c.alt = (c.alt || 0) + (tgt - (c.alt || 0)) * (1 - Math.exp(-frameDt * 2.4)); c._lift = c.alt + Math.sin(clock * .8) * 1.6 * (c.alt / 30); return -c._lift; })() : 0), yShift = c.kind === 'sailboat' && !side ? (s.height >> 1) - 8 : 0; if (!c.boat) { g.fillStyle = 'rgba(20,30,50,.25)'; if (side) g.fillRect(X - (s.width >> 1) + 2, Y - 1, s.width - 4, 4); else if (c.kind === 'monster' || c.kind === 'rickshaw' || c.kind === 'foodtruck' || c.kind === 'tractor' || c.balloon || c.fly) { g.beginPath(); g.ellipse(X, Y + 3, Math.max(8, (s.width >> 1) * .68), 3.2, 0, 0, 6.3); g.fill(); } else g.fillRect(X - (s.width >> 1) + 3, Y + 10 - s.height, s.width - 6, s.height - 8); } else if (c.kind !== 'sailboat') { g.fillStyle = 'rgba(233,247,255,.7)'; if (side) g.fillRect(X - 16, Y + 1, 32, 2); else g.fillRect(X - (s.width >> 1) + 2, Y + 6 + yShift, s.width - 4, 2); } const ffT = carIsDown(c) ? 0.3 : 1; c._ff = c._ff === undefined ? ffT : c._ff + (ffT - c._ff) * 0.3; if (Math.abs(c._ff - ffT) < 0.02) c._ff = ffT; if (c._ff < 0.99) { const dw = s.width * (1 + (1 - c._ff) * 0.35), dh = Math.max(4, s.height * c._ff), base = side ? Y + 5 + bob : Y + 8 + yShift + bob; g.drawImage(s, Math.round(X - dw / 2), Math.round(base - dh), Math.round(dw), Math.round(dh)); } else if (side) g.drawImage(s, X - (s.width >> 1), Y + 5 - s.height + bob); else g.drawImage(s, X - (s.width >> 1), Y + 8 + yShift - s.height + bob); }
  let lgCache = null, lgKey = ''; const glowCache = {};
  function drawTreeO(o) { const t = o.t, sp = o.sp; if (treeIsDown(t)) { g.save(); g.translate(t[0] - cam.x, t[1] + 4 - cam.y); g.scale(1.35, .2); g.drawImage(sp, -(sp.width >> 1), -sp.height); g.restore(); } else g.drawImage(sp, t[0] - (sp.width >> 1) - cam.x, t[1] - sp.height + 4 - cam.y); }
  function draw() {
    if (window.E2Ski && E2Ski.active()) { E2Ski.draw(); return; }
    const list = []; const ZE = viewDims()[2];
    // Supersample the world buffer on big screens (Dave, Nov 23 2026: the room
    // paintings looked low res, crushed to unit size then blown back up). Sprites
    // stay nearest-neighbor crisp; the paintings get real resolution to sample.
    const SS = Math.min(3, Math.max(1, Math.round(ZE / 3)));
    const fvx = Math.ceil(cv.width / ZE) * SS, fvy = Math.ceil(cv.height / ZE) * SS;
    if (wcv.width !== fvx || wcv.height !== fvy) { wcv.width = fvx; wcv.height = fvy; }
    g = wg; g.setTransform(SS, 0, 0, SS, 0, 0); g.imageSmoothingEnabled = false;
    if (!room) {
      const fr = wf, c0 = Math.floor(cam.x / 256), c1 = Math.floor((cam.x + VW) / 256), r0 = Math.floor(cam.y / 256), r1 = Math.floor((cam.y + VH) / 256);
      for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) { if (cx < 0 || cy < 0 || cx * 16 >= M.w || cy * 16 >= M.h) { g.fillStyle = '#2b6cc4'; g.fillRect(cx * 256 - cam.x, cy * 256 - cam.y, 256, 256); continue; } g.drawImage(A.chunk(cx, cy, fr), cx * 256 - cam.x, cy * 256 - cam.y); }
      for (const s of grounds) if (ok(s.im) && s.x < cam.x + VW && s.x + s.w > cam.x && s.y < cam.y + VH && s.y + s.h > cam.y) { g.imageSmoothingEnabled = true; g.drawImage(s.im, s.x - cam.x, s.y - cam.y, s.w, s.h); g.imageSmoothingEnabled = false; }
      if (window.E2Euro) { E2Euro.drawRail(g, cam, VW, VH); E2Euro.drawClouds(g, cam, VW, VH, clock); E2Euro.drawJet(g, cam, VW, VH, clock); }
      if (mowDoneAt && performance.now() - mowDoneAt > 180000) { mowed.clear(); mowDoneAt = 0; mowRound++; mowShared.clear(); mowSharedRound = mowRound; }
      if (window.E2Delivery && E2Delivery.drawMow && E2Delivery.drawMow(g, cam)) { /* mission grass overlay owns the plot */ }
      else if (mowed.size || mowShared.size) {
        const FX = FARM_FIELD.x, FY = FARM_FIELD.y;
        g.fillStyle = '#c9b96a';
        for (const set of [mowed, mowShared]) for (const k of set) { const p = k.split(','); g.fillRect(FX + (+p[0]) * MOW_TW - cam.x, FY + (+p[1]) * MOW_TW - cam.y, MOW_TW, MOW_TW); }
        g.fillStyle = 'rgba(90,70,30,.35)';
        for (const set of [mowed, mowShared]) for (const k of set) { const p = k.split(','); g.fillRect(FX + (+p[0]) * MOW_TW - cam.x, FY + (+p[1]) * MOW_TW + 7 - cam.y, MOW_TW, 1); }
      }
      for (const s of statics) if (s.x1 > cam.x - 8 && s.x0 < cam.x + VW + 8 && s.y > cam.y - 8 && s.y0 < cam.y + VH + 8) list.push(s);
      const TS = A.trees();
      for (let cy = (cam.y >> 5) - 1; cy <= ((cam.y + VH + 40) >> 5); cy++) for (let cx = (cam.x >> 5) - 1; cx <= ((cam.x + VW) >> 5) + 1; cx++) { const a = treeGrid.get(cellKey(cx, cy)); if (a) for (const t of a) { const sp = TS[t[2]]; list.push({ y: t[1], kind: 'tree', t, sp }); } }
      for (const c of TR.cars) if (Math.abs(c.x - cam.x - VW / 2) < VW / 2 + 60 && Math.abs(c.y - cam.y - VH / 2) < VH / 2 + 60) list.push({ y: c.y + (c.o === 'r' || c.o === 'l' ? 12 : 22), draw: () => { const sp = c.spr[c.o], X = Math.round(c.x) - cam.x, Y = Math.round(c.y) - cam.y; g.fillStyle = 'rgba(20,30,50,.22)'; if (c.o === 'r' || c.o === 'l') { g.fillRect(X - 24, Y + 9, 48, 4); g.drawImage(sp, X - 25, Y - 19); } else { g.fillRect(X - 12, Y - 22, 26, 48); g.drawImage(sp, X - 13, Y - 26); } if (P.train && c === TR.cars[1] && atlas) rider(c, X, Y); } });
      for (const c of cars) if (!c.room && Math.abs(c.x - cam.x - VW / 2) < VW / 2 + 40 && Math.abs(c.y - cam.y - VH / 2) < VH / 2 + 40) list.push({ y: (c.balloon || c.fly) ? 99999 : c.y + 6, draw: () => { drawCar(c); if (c === P.car && !c.boat && c.kind === 'buggy') { } } });
      { const ec = A.prop('empcart'); if (ec.width) list.push({ y: cart.y + 6, draw: () => { const X = Math.round(cart.x) - cam.x, Y = Math.round(cart.y) - cam.y, w = 64, h = Math.round(64 * ec.height / ec.width); g.fillStyle = 'rgba(20,30,50,.25)'; g.fillRect(X - 24, Y + 2, 48, 5); g.imageSmoothingEnabled = true; g.drawImage(ec, X - (w >> 1), Y + 8 - h, w, h); g.imageSmoothingEnabled = false; g.font = 'bold ' + Math.round(6 * Math.min(3, Math.max(1, 3 / Z))) + 'px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#231a2e'; g.fillText("Ermalieh's Empanadas", X + 1, Y - h + 3); g.fillStyle = '#ffe9a0'; g.fillText("Ermalieh's Empanadas", X, Y - h + 2); g.textAlign = 'start'; } }); }
    } else {
      g.fillStyle = '#14101c'; { const [fvx, fvy] = viewDims(); g.fillRect(0, 0, fvx, fvy); }
      if (room.bg) { ensureRoomBg(room); if (ok(room.im)) { g.imageSmoothingEnabled = true; g.drawImage(room.im, -cam.x, -cam.y, room.pw, room.ph); g.imageSmoothingEnabled = false; } } else if (room.style === 'sky') { g.drawImage(A.skyMap(room, skyNight(), wf), -cam.x, -cam.y); A.skyFalls(g, room, skyNight(), clock, cam.x, cam.y); } else {
      for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) g.drawImage(A.floorTile(room.style, y < 2, (x * 3 + y * 5) % 4), x * T - cam.x, y * T - cam.y);
      g.fillStyle = '#231a2e'; g.fillRect(-cam.x - 2, -cam.y - 2, room.w * T + 4, 2); g.fillRect(-cam.x - 2, -cam.y, 2, room.h * T); g.fillRect(room.w * T - cam.x, -cam.y, 2, room.h * T); g.fillRect(-cam.x - 2, room.h * T - cam.y, room.w * T + 4, 2);
      if (room.carpet) { const [cx0, cy0, cx1, ch] = room.carpet, rx0 = cx0 - cam.x, rx1 = cx1 - cam.x, ry = cy0 - cam.y, rw = rx1 - rx0; g.fillStyle = 'rgba(20,30,50,.22)'; g.fillRect(rx0, ry + ch, rw, 2); g.fillStyle = '#f2c12e'; g.fillRect(rx0, ry, rw, ch); g.fillStyle = '#6e1422'; g.fillRect(rx0 + 2, ry + 2, rw - 4, ch - 4); g.fillStyle = '#a8243a'; g.fillRect(rx0 + 3, ry + 3, rw - 6, ch - 6); g.fillStyle = '#bc2e44'; g.fillRect(rx0 + 4, ry + 7, rw - 8, ch - 14); g.fillStyle = '#f2c12e'; g.fillRect(rx0 + 4, ry + 4, rw - 8, 1); g.fillRect(rx0 + 4, ry + ch - 5, rw - 8, 1); for (let fy = ry + 4; fy <= ry + ch - 4; fy += 4) { g.fillStyle = '#ffd85c'; g.fillRect(rx0 - 2, fy, 2, 2); g.fillRect(rx1, fy, 2, 2); } }
      g.fillStyle = '#ffd23f'; g.fillRect((room.dx || room.w * 8) - 20 - cam.x, room.h * T - 5 - cam.y, 40, 5); g.fillStyle = '#c8384a'; g.fillRect((room.dx || room.w * 8) - 18 - cam.x, room.h * T - 4 - cam.y, 36, 4);
      for (const dd of (room.hideDoors ? [] : (room.doors || []))) { const X = dd[0] - cam.x, Y = 8 - cam.y; g.fillStyle = '#231a2e'; g.fillRect(X - 12, Y - 2, 24, 28); g.fillStyle = '#8a5a3a'; g.fillRect(X - 10, Y, 20, 26); g.fillStyle = '#74482c'; g.fillRect(X - 8, Y + 2, 7, 22); g.fillRect(X + 1, Y + 2, 7, 22); g.fillStyle = '#ffd23f'; g.fillRect(X - 3, Y - 6, 6, 3); g.fillRect(X + 5, Y + 13, 2, 2); const tr = W.ROOMS[dd[1]]; if (tr && tr.name) { g.font = 'bold ' + Math.round(7 * Math.min(3, Math.max(1, 3 / ZE))) + 'px sans-serif'; g.textAlign = 'center'; const lbl = tr.name.replace(/['’]s Room$/, ''); g.fillStyle = '#231a2e'; g.fillText(lbl, X + 1, Y - 7); g.fillStyle = '#ffd23f'; g.fillText(lbl, X, Y - 8); g.textAlign = 'start'; } }
      }
      for (const it of room.items) list.push({ y: it.flat ? -1 : it.top ? 9999 : it.y + it.spr.height - 3, draw: () => g.drawImage(it.anim ? it.anim[wf] : it.spr, it.x - cam.x, it.y - cam.y) });
      if (room.id === 'welcome' && !coinClaimed()) { const cp = coinPos(); if (cp) list.push({ y: cp[1] + 8, draw: () => drawCoin(cp[0], cp[1]) }); }
      if (room.id === 'sky') { const spr = A.prop('portal', 1 + wf); list.push({ y: room.py + 8, draw: () => g.drawImage(spr, room.px - (spr.width >> 1) - cam.x, room.py - spr.height + 10 - cam.y) }); if (room.bx != null) list.push({ y: room.by + 8, draw: () => { const spr = A.prop('skyBalloon'), X = room.bx - cam.x, Y = room.by - cam.y, bob = Math.round(Math.sin(clock * 1.6) * 1.5); g.fillStyle = 'rgba(20,30,50,.25)'; g.beginPath(); g.ellipse(X, Y + 3, 16, 3.2, 0, 0, 6.3); g.fill(); g.drawImage(spr, X - (spr.width >> 1), Y - spr.height + 10 + bob); } }); ensureSkyFauna(); drawSkyFauna(list); }
      for (const c of cars) if (c.room === room) list.push({ y: c.y + 6, draw: () => drawCar(c) });
      if (room.walls) for (const [wx, wy, ww, wh] of room.walls) list.push({ y: wy + wh + 3, draw: () => { const X = wx - cam.x, Y = wy - cam.y; g.fillStyle = '#231a2e'; g.fillRect(X - 1, Y - 13, ww + 2, wh + 18); g.fillStyle = '#e6f0f6'; g.fillRect(X, Y - 12, ww, wh); g.fillStyle = '#a9c6d6'; g.fillRect(X, Y - 12 + wh, ww, 16); g.fillStyle = '#7fa4b8'; g.fillRect(X, Y + wh, ww, 4); } });
    }
    for (const n of npcs) if (n.room === room && !realHere(n.id)) list.push({ y: n.y, draw: () => { const sq = sqScaleOf(n); if (!sq) { n.blocky ? drawBlockyS(n) : n.kind ? drawCritter(n) : drawChar(n.id, n.x, n.y, n.dir, n.mv ? ((n.at || 0) | 0) % 4 : 0, false, !!n.mv); return; } const X = Math.round(n.x) - cam.x, Y = Math.round(n.y) - cam.y; g.save(); g.translate(X, Y + 2); g.scale(sq[0], sq[1]); g.translate(-X, -(Y + 2)); n.blocky ? drawBlockyS(n) : n.kind ? drawCritter(n) : drawChar(n.id, n.x, n.y, n.dir, 0, false, false); g.restore(); } });
    if (P.train) { }
    else if (P.ride) list.push({ y: (P.ride.balloon || P.ride.fly) ? 99999 : P.ride.y + 7, draw: () => drawHead(S.id, P.dir, Math.round(P.x) - cam.x, Math.round(P.y) - cam.y - (P.ride.kind === 'plane' ? 2 + (P.ride._lift || 0) : (P.ride.balloon || P.ride.fly) ? 18 + (P.ride._lift || 0) : P.ride.kind === 'rickshaw' ? 24 : P.ride.kind === 'cigarette' ? 2 : P.ride.kind === 'tractor' ? 2 : P.ride.kind === 'monster' ? 2 : 13), 19) });
    else if (!P.car) list.push({ y: P.y + (P.mount ? 1 : 0), draw: () => P.mount ? drawChar(S.id, P.x, P.y - 46, P.dir, 0, false, false) : drawChar(S.id, P.x, P.y, P.dir, P.mv ? (P.t | 0) % 4 : 0, false, P.mv) });
    else if (P.car.kind === 'bike' && S.id === 'dave') { /* Dave's rendered bike sprite already includes him: no extra head (Dave) */ } else if (P.car.kind === 'buggy' || P.car.kind === 'bike') list.push({ y: P.car.y + 7, draw: () => { const c = P.car, col = c.dir === 0 ? 0 : c.dir === 3 ? 2 : 1, X = Math.round(c.x) - cam.x, Y = Math.round(c.y) - cam.y - 8; if (!atlas) return; g.save(); g.translate(X, Y); if (c.dir === 2) g.scale(-1, 1); g.imageSmoothingEnabled = SC * Z < 1; g.drawImage(atlas, col * 144, CAST_ROW[S.id] * 196, 144, 118, -72 * SC, -192 * SC + 14, 144 * SC, 118 * SC); g.imageSmoothingEnabled = false; g.restore(); } });
    else list.push({ y: (P.car.balloon || P.car.fly) ? 99999 : P.car.y + 7, draw: () => { const c = P.car, bal = !!c.balloon || !!c.fly, rk = c.kind === 'rickshaw', ft = c.kind === 'foodtruck', fy = c.kind === 'ferry', fys = c.kind === 'ferry' && ferryVert(c) ? ferryOff(c) : null, mt = c.kind === 'monster', cig = c.kind === 'cigarette' ? cigSeat(c, CIG_DRIVER, CIG_DRIVER_V) : null, pln = c.kind === 'plane' ? seatOff(c, PLANE_DRIVER[0], PLANE_DRIVER[1]) : null, trc = c.kind === 'tractor' ? seatOff(c, TRACTOR_DRIVER[0], TRACTOR_DRIVER[1]) : null, dk = (c.ix !== undefined && Math.abs(c.ix) > .25) ? (c.ix > 0 ? 2 : 1) : c.dir; drawHead(S.id, P.dir, Math.round(c.x) - cam.x + (pln ? pln[0] : trc ? trc[0] : cig ? cig[0] : rk ? (c.dir === 1 ? 10 : c.dir === 2 ? -10 : 0) : ft ? ftHead(c)[0] : fys ? fys[0] : fy ? (dk === 2 ? 30 : -30) : mt ? 0 : 0), Math.round(c.y) - cam.y - (pln ? -pln[1] + (c._lift || 0) : trc ? -trc[1] + (c.dir === 0 ? 13 : 7) : bal ? 18 + (c._lift || 0) : cig ? -cig[1] : ft ? ftHead(c)[1] : fys ? -fys[1] : fy ? 34 : mt ? (c.dir === 0 || c.dir === 3 ? 47 : 52) : rk ? 26 : 13), bal ? 17 : mt ? 13 : 19); } });

    if (window.E2Drops) for (const d of E2Drops()) { const dw = d.w || ''; if (room ? dw === '2d:' + room.id : dw === '') list.push({ y: d.y + 8, draw: () => drawPile(d) }); }
    if (window.E2Delivery && E2Delivery.collect) E2Delivery.collect(list, g, cam);
    if (window.E2Fish) E2Fish.collect(list, g, cam);
    if (window.E2Marina) E2Marina.collect(list, g, cam);
    if (window.E2Net) E2Net.collect(list, drawChar, g, cam);
    list.sort((a, b) => a.y - b.y); for (const o of list) { if (o.kind === 'tree') drawTreeO(o); else o.draw(); }
    if (window.E2Delivery && E2Delivery.draw) E2Delivery.draw(g, cam);
    if (window.E2Fish) E2Fish.draw(g, cam);
    if (lightMode !== 'day') {
      const dusk = lightMode === 'dusk';
      g.save();
      g.globalCompositeOperation = 'multiply';
      const lk = lightMode + ':' + VH;
      if (lk !== lgKey) { lgKey = lk; lgCache = g.createLinearGradient(0, 0, 0, VH); if (dusk) { lgCache.addColorStop(0, '#ffe3b3'); lgCache.addColorStop(.55, '#ffc98a'); lgCache.addColorStop(1, '#ffab5e'); } else { lgCache.addColorStop(0, '#42539c'); lgCache.addColorStop(.55, '#5168ad'); lgCache.addColorStop(1, '#6178bd'); } }
      g.fillStyle = lgCache; g.fillRect(0, 0, VW, VH);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = dusk ? 'rgba(255,110,25,.08)' : 'rgba(2,5,24,.20)';
      g.fillRect(0, 0, VW, VH);
      if (!room) {
        g.globalCompositeOperation = 'lighter';
        const gk = dusk ? 'dusk' : 'night';
        if (!glowCache[gk]) { const gr2 = wg.createRadialGradient(0, 0, 2, 0, 0, 56); gr2.addColorStop(0, dusk ? 'rgba(255,190,90,.30)' : 'rgba(255,196,96,.45)'); gr2.addColorStop(1, 'rgba(255,180,80,0)'); glowCache[gk] = gr2; }
        const glow = glowCache[gk];
        for (const d of doors) {
          const X = d.x - cam.x, Y = d.y - cam.y - 6, R = dusk ? 42 : 56;
          if (X < -70 || Y < -70 || X > VW + 70 || Y > VH + 70) continue;
          g.save(); g.translate(X, Y); g.scale(R / 56, R / 56); g.fillStyle = glow; g.beginPath(); g.arc(0, 0, 56, 0, 7); g.fill(); g.restore();
        }
      }
      g.restore();
    }
    if (!room && window.E2Euro && lightMode === 'night') E2Euro.drawAurora(g, cam, VW, VH, clock, true);
    if (window.E2Delivery && E2Delivery.drawHud) E2Delivery.drawHud(g, cam);
    g = sg; g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(wcv, 0, 0, cv.width, cv.height);
    if (window.E2Net && E2Net.flushTags) { g.setTransform(cv.width / wcv.width * SS, 0, 0, cv.height / wcv.height * SS, 0, 0); E2Net.flushTags(g); g.setTransform(1, 0, 0, 1, 0, 0); }   // tags are queued in view units: the world buffer is supersampled SSx, so the tag scale is the composite scale times SS or every name plate and chat bubble lands shrunk toward the top-left corner (Dave, Nov 23 2026)
    if (doorFade > 0) { g.fillStyle = 'rgba(4,6,14,' + doorFade.toFixed(3) + ')'; g.fillRect(0, 0, cv.width, cv.height); }
  }

  /* ---------- sky fauna (ambient, not NPCs) and lookout ---------- */
  let skySpirit = null, skyFauna = [];
  function skyWalkAt(x, y) {
    const r = W.ROOMS.sky; if (!r) return false;
    const tx = x >> 4, ty = y >> 4, v = (tx < 0 || ty < 0 || tx >= r.w || ty >= r.h) ? 0 : r.walk[ty * r.w + tx];
    return !!v && v !== 4;
  }
  function ensureSkyFauna() {
    if (skySpirit) return;
    const r = W.ROOMS.sky, hx = r.sx || 248, hy = r.sy || 220;
    skySpirit = { x: hx, y: hy, hx, hy, tx: hx, ty: hy, t: 0, close: false };
    const bunnies = [[1280, 400], [1388, 360], [1240, 420], [816, 360], [240, 230], [350, 800], [1008, 560], [432, 330]];
    const butters = [[1260, 300], [820, 310], [600, 160], [400, 500], [1100, 780], [200, 200], [1040, 520], [1288, 260]];
    for (const [x, y] of bunnies) if (skyWalkAt(x, y)) skyFauna.push({ kind: 'bunny', x, y, hx: x, hy: y, tx: x, ty: y, t: Math.random() * 3, hop: 0 });
    for (const [x, y] of butters) skyFauna.push({ kind: 'butter', x, y, hx: x, hy: y, a: Math.random() * 6, t: Math.random(), tint: (x + y) & 3 });
  }
  function updateSkyFauna(dt) {
    if (!skySpirit) return;
    const near = Math.hypot(skySpirit.x - P.x, skySpirit.y - P.y) < 56;
    skySpirit.close = near;
    skySpirit.t += dt;
    if (skySpirit.t > (near ? 1.2 : 2.4)) {
      skySpirit.t = 0;
      for (let k = 0; k < 8; k++) {
        const a = Math.random() * 6.3, d = 20 + Math.random() * (near ? 30 : 50);
        const x = skySpirit.hx + Math.cos(a) * d, y = skySpirit.hy + Math.sin(a) * d;
        if (skyWalkAt(x, y)) { skySpirit.tx = x; skySpirit.ty = y; break; }
      }
    }
    const spd = (near ? 28 : 16) * dt;
    const dx = skySpirit.tx - skySpirit.x, dy = skySpirit.ty - skySpirit.y, dist = Math.hypot(dx, dy);
    if (dist > 2) { skySpirit.x += dx / dist * Math.min(spd, dist); skySpirit.y += dy / dist * Math.min(spd, dist); }
    for (const f of skyFauna) {
      f.t += dt;
      if (f.kind === 'bunny') {
        if (f.t > 2.8) {
          f.t = 0;
          const a = Math.random() * 6.3, d = 12 + Math.random() * 28;
          const x = f.hx + Math.cos(a) * d, y = f.hy + Math.sin(a) * d;
          if (skyWalkAt(x, y)) { f.tx = x; f.ty = y; f.hop = .25; }
        }
        if (f.hop > 0) f.hop -= dt;
        const bx = f.tx - f.x, by = f.ty - f.y, bd = Math.hypot(bx, by);
        if (bd > 1) { f.x += bx / bd * Math.min(22 * dt, bd); f.y += by / bd * Math.min(22 * dt, bd); }
      } else {
        f.a += dt * 1.4; f.x = f.hx + Math.cos(f.a) * 18; f.y = f.hy + Math.sin(f.a * 1.7) * 10;
      }
    }
  }
  function drawSkyFauna(list) {
    if (!skySpirit) return;
    const bob = Math.round(Math.sin(clock * (skySpirit.close ? 7 : 3)) * (skySpirit.close ? 3 : 1.5));
    list.push({ y: skySpirit.y, draw: () => {
      const spr = A.cloudSpirit(wf, skySpirit.close), X = Math.round(skySpirit.x) - cam.x, Y = Math.round(skySpirit.y) - cam.y + bob;
      g.fillStyle = 'rgba(20,30,50,.18)'; g.beginPath(); g.ellipse(X, Y + 4, 10, 3, 0, 0, 6.3); g.fill();
      g.drawImage(spr, X - (spr.width >> 1), Y - spr.height + 8);
      if (skySpirit.close) { g.fillStyle = '#fff6c8'; for (let i = 0; i < 5; i++) { const a = clock * 4 + i * 1.2; g.fillRect(X + Math.cos(a) * 16 - 1, Y - 18 + Math.sin(a * 1.3) * 8, 2, 2); } }
    } });
    for (const f of skyFauna) list.push({ y: f.y, draw: () => {
      if (f.kind === 'bunny') { const spr = A.skyBunny(f.hop > 0 ? 1 : wf); g.drawImage(spr, f.x - (spr.width >> 1) - cam.x, f.y - spr.height + 4 - cam.y - (f.hop > 0 ? 3 : 0)); }
      else { const spr = A.skyButterfly(wf, f.tint); g.drawImage(spr, f.x - (spr.width >> 1) - cam.x, f.y - spr.height - cam.y); }
    } });
  }
  function openLookout() {
    const ov = $('#lookout'); if (!ov) return; ov.hidden = false; keys.clear(); if ($('#prompt')) $('#prompt').hidden = true;
    const c = $('#lookoutCv'), q = c.getContext('2d'), W = c.width, H = c.height, cx = W / 2, cy = H / 2, R = W / 2 - 6;
    const paint = () => {
      q.clearRect(0, 0, W, H);
      q.fillStyle = '#4ecaf8'; q.beginPath(); q.arc(cx, cy, R, 0, 7); q.fill();
      const img = $('#mapImg');
      q.save(); q.beginPath(); q.arc(cx, cy, R - 16, 0, 7); q.clip();
      if (img && img.naturalWidth) {
        const s = Math.min((R - 22) * 2 / img.naturalWidth, (R - 22) * 2 / img.naturalHeight);
        const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
        q.imageSmoothingEnabled = true; q.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
      }
      q.restore();
      const puff = (px, py, rx, ry) => { q.fillStyle = '#fff'; q.beginPath(); q.ellipse(px, py, rx, ry, 0, 0, 7); q.fill(); };
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + .2; puff(cx + Math.cos(a) * (R - 8), cy + Math.sin(a) * (R - 8), 16 + (i % 3) * 6, 8 + (i % 2) * 3); }
      q.strokeStyle = '#c9a26a'; q.lineWidth = 14; q.beginPath(); q.arc(cx, cy, R - 4, 0, 7); q.stroke();
      q.strokeStyle = '#8a6238'; q.lineWidth = 4; q.beginPath(); q.arc(cx, cy, R - 12, 0, 7); q.stroke();
      q.font = '800 28px sans-serif'; q.textAlign = 'center'; q.fillStyle = '#0f1e3c'; q.fillText('E2 World', cx + 1, 48); q.fillStyle = '#fff'; q.fillText('E2 World', cx, 46);
      q.textAlign = 'start';
    };
    paint();
    if ($('#mapImg') && !$('#mapImg').complete) $('#mapImg').addEventListener('load', paint, { once: true });
    sfx.door();
  }
  function closeLookout() { const ov = $('#lookout'); if (ov) ov.hidden = true; if ($('#prompt')) $('#prompt').hidden = false; }
  if ($('#lookout')) { $('#lookout').addEventListener('click', e => { if (e.target.id === 'lookout' || e.target.id === 'lookoutX') closeLookout(); }); }

  /* ---------- map screen ---------- */
  let railDrawn = false;
  const MAP_HINT = $('#mapHint').innerHTML;
  function inSkyMap() { return !!(room && room.id === 'sky'); }
  function mapLive() {
    const sky = inSkyMap(), t = $('#mapTrain'), dot = $('#mapDot'), here = $('#mapHere');
    if (sky) { // Dave, Nov 23 2026: no separate sky map; on the normal map the dot sits at the Sky Portal
      t.style.display = '';
      const c = TR.cars[0]; t.style.left = (c.x / WW * 100) + '%'; t.style.top = (c.y / WH * 100) + '%';
      dot.style.left = (W.PORTAL[0] / WW * 100) + '%'; dot.style.top = (W.PORTAL[1] / WH * 100) + '%';
    } else {
      t.style.display = '';
      const c = TR.cars[0]; t.style.left = (c.x / WW * 100) + '%'; t.style.top = (c.y / WH * 100) + '%';
      let rb = back; while (rb && rb.prev) rb = rb.prev;
      const x = room ? rb.x : P.x, y = room ? rb.y : P.y;
      dot.style.left = (x / WW * 100) + '%'; dot.style.top = (y / WH * 100) + '%';
    }
    if (here) { here.style.left = dot.style.left; here.style.top = dot.style.top; }
  }
  function miniLive() {
    const box = $('#minimap'); if (box) box.hidden = true;
  }
  function toggleMap() {
    const m = $('#map'); m.hidden = !m.hidden; if (m.hidden) return;
    const sky = false; // Dave, Nov 23 2026: the Sky Islands get the normal map too; a separate sky map may return if Euroville lands
    $('#mapImg').hidden = sky; $('#mapRail').hidden = sky; $('#mapPins').hidden = sky; $('#mapSky').hidden = !sky;
    $('#mapSkyBox').hidden = true;
    $('#mapHomeBox').hidden = !sky;
    if (sky) {
      const c = $('#mapSky'), q = c.getContext('2d');
      q.imageSmoothingEnabled = false;
      q.clearRect(0, 0, c.width, c.height);
      q.drawImage(A.skyMap(room, skyNight(), 0), 0, 0, c.width, c.height);
      q.imageSmoothingEnabled = true; q.font = '800 40px sans-serif'; q.textAlign = 'center';
      q.fillStyle = '#0f1e3c'; q.fillText('Sky Islands', 721, 48); q.fillStyle = '#fff'; q.fillText('Sky Islands', 720, 46);
      q.textAlign = 'start';
      { const hi = $('#mapHomeImg'); if (hi && !hi.getAttribute('src')) hi.src = 'map.webp?v=4'; }
      $('#mapPins').innerHTML = '';
      $('#mapHint').textContent = 'You are in the Sky Islands';
    } else {
    { const mi = $('#mapImg'); if (mi && mi.dataset.src) { mi.src = mi.dataset.src; delete mi.dataset.src; } } // the real island render loads on first open, not on page load
    if (!railDrawn) {
      railDrawn = true;
      const c = $('#mapRail'), q = c.getContext('2d'), k = c.width / WW, r = M.rail;
      const strokeLoop = (pts, close) => {
        if (!pts || pts.length < 2) return;
        const path = () => { q.beginPath(); pts.forEach((p, i) => i ? q.lineTo(p[0] * k, p[1] * k) : q.moveTo(p[0] * k, p[1] * k)); if (close) q.closePath(); };
        q.lineJoin = 'round'; q.strokeStyle = '#3a2a1e'; q.lineWidth = 7; path(); q.stroke();
        q.strokeStyle = '#d8c9a8'; q.lineWidth = 4; path(); q.stroke();
        q.strokeStyle = '#3a2a1e'; q.lineWidth = 4; q.setLineDash([2, 7]); path(); q.stroke(); q.setLineDash([]);
      };
      strokeLoop(r, true);
      if (window.E2Euro && E2Euro.LOOP && E2Euro.Z) strokeLoop(E2Euro.LOOP.map(n => E2Euro.Z[n]), false);
      for (const st of TR.stops) { q.fillStyle = '#fff'; q.strokeStyle = '#7a1c2a'; q.lineWidth = 3; q.beginPath(); q.arc(st.x * k, st.y * k, 7, 0, 7); q.fill(); q.stroke(); }
    }
    mapLive();
    const MT1 = new Set(['mountains', 'lake', 'starvard', 'studio', 'french', 'tugboat', 'bank', 'welcome', 'farm', 'beach', 'euro-paris', 'euro-london', 'euro-rome', 'euro-venice', 'euro-alps', 'euro-dutch', 'euro-barcelona', 'euro-berlin', 'euro-tuscany', 'euro-beaches', 'euro-observatory', 'euro-geneva', 'euro-greek', 'euro-village', 'euro-lighthouse']);
    const MT2 = new Set(['tawny', 'rue', 'arcade', 'theater', 'grocery', 'garden', 'radio', 'rail-station', 'marina', 'park', 'town', 'raj', 'comedy', 'customs', 'amph', 'lookout', 'lighthouse', 'westdock', 'forest', 'biggym', 'coffee', 'euro-provence', 'euro-station', 'euro-blackforest', 'euro-castle-w', 'euro-castle-e', 'euro-pine', 'euro-tunnel', 'euro-pantheon', 'ferry-e2', 'ferry-euro']);
    const MAPN = { 'euro-paris': 'Paris', 'euro-london': 'London', 'euro-rome': 'Rome', 'euro-venice': 'Venice', 'euro-alps': 'Swiss Alps', 'euro-dutch': 'Dutch Tulip Fields', 'euro-barcelona': 'Barcelona', 'euro-berlin': 'Town Square', 'euro-tuscany': 'Pisa', 'euro-beaches': 'Golden Beaches', 'euro-observatory': 'Observatory', 'euro-geneva': 'Great Lake', 'euro-greek': 'Greek Ruins', 'euro-village': 'Alpine Village', 'euro-lighthouse': 'Island Lighthouse', 'euro-station': 'Express Station', 'euro-provence': 'Provence', 'ferry-e2': 'E2 Ferry', 'ferry-euro': 'Euroville Ferry' };
    const skipPin = new Set(['euroville']);
    let pins = W.PLACES.filter(([id]) => !skipPin.has(id)).map(([id, name, px, py]) => `<i class="${MT1.has(id) ? 't1' : MT2.has(id) ? 't2' : 't3'}" style="left:${px / WW * 100}%;top:${py / WH * 100}%"><b></b><span>${MAPN[id] || name}</span></i>`).join('');
    pins += `<i class="area" style="left:${(2496) / WW * 100}%;top:${(1280) / WH * 100}%"><b></b><span>E2 Island</span></i>`;
    pins += `<i class="area" style="left:${(9344) / WW * 100}%;top:${(5120) / WH * 100}%"><b></b><span>Euroville</span></i>`;
    $('#mapPins').innerHTML = pins;
    const skyBtn = $('#mapSkyBtn');
    if (skyBtn) {
      skyBtn.hidden = false;
      if (inSkyMap()) { skyBtn.className = 'homepin'; skyBtn.textContent = '☁ Sky Islands (click to go back)'; skyBtn.title = 'Back to E2 Island'; }
      else { skyBtn.className = 'skypin'; skyBtn.textContent = '☁ Sky Islands (click)'; skyBtn.title = 'Go to the Sky Islands'; }
    }
    $('#mapHint').innerHTML = MAP_HINT; if (inSkyMap()) $('#mapHint').textContent = 'You are in the Sky Islands';
    }
    mapLive();
    if (window.__mapFrame) window.__mapFrame((window.E2Euro && E2Euro.inEuro(P.x, P.y)) ? 'euro' : 'e2');
  }
  $('#mapPins').addEventListener('pointerdown', e => { const pin = e.target.closest && e.target.closest('i'); document.querySelectorAll('#mapPins i.sel').forEach(p => p.classList.remove('sel')); if (pin) pin.classList.add('sel'); });
  $('#bMap').onclick = toggleMap; $('#map').onclick = e => { if (e.target === $('#map') || e.target.id === 'mapX') $('#map').hidden = true; };
  { let lt = 0, lx = 0, ly = 0; $('#mapBox').addEventListener('pointerup', e => { if (e.target.closest && e.target.closest('.mapzb')) return; if (e.target.closest && e.target.closest('.skypin')) { e.stopPropagation(); P.train = false; if (P.car) { P.car.v = 0; P.car = null; } P.ride = null; P.mount = null; closePiano(); $('#map').hidden = true; goThrough(enterSky); return; } if (e.target.closest && e.target.closest('.homepin')) { e.stopPropagation(); P.train = false; if (P.car) { P.car.v = 0; P.car = null; } P.ride = null; P.mount = null; closePiano(); $('#map').hidden = true; goThrough(leaveRoom); return; } const now = performance.now(), b = $('#mapImg').getBoundingClientRect(); if (now - lt < 420 && Math.hypot(e.clientX - lx, e.clientY - ly) < 28) { lt = 0; const tx = (e.clientX - b.left) / b.width * WW, ty = (e.clientY - b.top) / b.height * WH; if (inSkyMap()) { $('#map').hidden = true; goThrough(() => { leaveRoom(); teleport(tx, ty); }); return; } teleport(tx, ty); } else { lt = now; lx = e.clientX; ly = e.clientY; } }); }
  $('#bSound').onclick = () => setSound(!S.sound);
  { let mz = 1, mtx = 0, mty = 0; const zw = $('#mapZoom'), zb = $('#mapBox');
    const E2W = 4992, E2H = 2560, EU = { x: 5760, y: 3328, w: 7168, h: 3584 };
    const mzMin = () => Math.min(E2W / WW, E2H / WH);
    const sizeZoom = () => {
      const w = zb.clientWidth, h = zb.clientHeight;
      if (!w || !h) return;
      zw.style.width = (w * WW / E2W) + 'px';
      zw.style.height = (h * WH / E2H) + 'px';
    };
    const applyZ = () => {
      zw.style.transform = 'translate(' + mtx + 'px,' + mty + 'px) scale(' + mz + ')';
      zw.style.setProperty('--mzi', (1 / mz).toFixed(3));
      const pn = $('#mapPins');
      if (pn) pn.className = mz < 0.55 ? 'zv0' : mz < 1.7 ? 'zv1' : mz < 2.5 ? 'zv2' : 'zv3';
    };
    const clampZ = () => {
      const w = zb.clientWidth, h = zb.clientHeight, zwW = zw.offsetWidth * mz, zwH = zw.offsetHeight * mz;
      mtx = Math.min(0, Math.max(w - zwW, mtx));
      mty = Math.min(0, Math.max(h - zwH, mty));
    };
    const setZ = (nz, cx, cy) => {
      nz = Math.min(3, Math.max(mzMin(), nz));
      if (Math.abs(nz - mz) < 0.0001) return;
      const w = zb.clientWidth, h = zb.clientHeight;
      const px = cx === undefined ? w / 2 : cx, py = cy === undefined ? h / 2 : cy;
      mtx = px - (px - mtx) * (nz / mz); mty = py - (py - mty) * (nz / mz);
      mz = nz; clampZ(); applyZ();
    };
    const frame = (which) => {
      sizeZoom();
      const w = zb.clientWidth, h = zb.clientHeight;
      if (!w || !h) return;
      if (which === 'euro') {
        const zoomW = w * WW / E2W, zoomH = h * WH / E2H;
        const ex = EU.x / WW * zoomW, ey = EU.y / WH * zoomH, ew = EU.w / WW * zoomW, eh = EU.h / WH * zoomH;
        mz = Math.min(w / ew, h / eh);
        mtx = -ex * mz - (ew * mz - w) / 2;
        mty = -ey * mz - (eh * mz - h) / 2;
      } else {
        mz = 1; mtx = 0; mty = 0;
      }
      clampZ(); applyZ();
    };
    zb.addEventListener('wheel', e => { e.preventDefault(); const r = zb.getBoundingClientRect(); setZ(mz * (e.deltaY < 0 ? 1.18 : 1 / 1.18), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    let drag = null;
    zb.addEventListener('pointerdown', e => { if (mz > mzMin() + 0.02 && e.target.id !== 'mapX' && e.target.id !== 'mapSkyBtn' && !(e.target.closest && e.target.closest('.mapzb'))) drag = { x: e.clientX - mtx, y: e.clientY - mty }; });
    addEventListener('pointermove', e => { if (drag) { mtx = e.clientX - drag.x; mty = e.clientY - drag.y; clampZ(); applyZ(); } });
    addEventListener('pointerup', () => { drag = null; });
    let pinch = null;
    zb.addEventListener('touchstart', e => {
      if (e.touches.length === 2) {
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        const r = zb.getBoundingClientRect();
        pinch = { d, mz, cx: (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, cy: (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top };
      }
    }, { passive: true });
    zb.addEventListener('touchmove', e => {
      if (pinch && e.touches.length === 2) {
        e.preventDefault();
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        if (pinch.d) setZ(pinch.mz * (d / pinch.d), pinch.cx, pinch.cy);
      }
    }, { passive: false });
    zb.addEventListener('touchend', () => { pinch = null; });
    $('#mapZi').onclick = e => { e.stopPropagation(); setZ(mz * 1.35); };
    $('#mapZo').onclick = e => { e.stopPropagation(); setZ(mz / 1.35); };
    window.__mapZoom = () => mz;
    window.__mapSetZ = setZ;
    window.__mapFrame = frame;
    window.__mapFocus = (wx, wy, nz) => {
      sizeZoom();
      const w = zb.clientWidth, h = zb.clientHeight;
      if (!w || !h) return;
      const zoomW = w * WW / E2W, zoomH = h * WH / E2H;
      const px = wx / WW * zoomW, py = wy / WH * zoomH;
      mz = Math.min(3, Math.max(mzMin(), nz == null ? 2 : nz));
      mtx = w / 2 - px * mz;
      mty = h / 2 - py * mz;
      clampZ(); applyZ();
    };
  }
  const pm = $('#pmenu');
  function pmRender() {
    const nm = (new URLSearchParams(location.search).get('name') || localStorage.getItem('e2w2d-nick') || '').trim();
    { const pmn = $('#pmName'); if (pmn && document.activeElement !== pmn) pmn.value = nm || discName() || C.CAST[S.id].name; }
    $('#pmSub').textContent = 'Playing as ' + C.CAST[S.id].name + (auth && auth.charId === S.id ? ' · logged in as ' + auth.name : ' · guest');
    const pl = $('#pmLogin'); if (pl) pl.hidden = !!auth;
    const pw = $('#pmWorld'); if (pw) pw.hidden = !(auth && (auth.charId === 'dave' || auth.charId === 'harsh')); /* Test World: Dave and Harsh only (Dave, Nov 22 2026) */
    const f = face(S.id); if (f) $('#pmFace').src = f;
    if (window.E2PaintTippy) window.E2PaintTippy();
    lightPaint();
    const mt = $('#pmMuteTxt'); if (mt) mt.textContent = S.sound ? 'Mute' : 'Unmute'; const mi = $('#pmMuteIco'); if (mi) mi.textContent = S.sound ? '\uD83D\uDD0A' : '\uD83D\uDD07';
    const pfn = $('#pfName'); if (pfn) { pfn.textContent = nm || C.CAST[S.id].name; $('#pfSub').textContent = 'Playing as ' + C.CAST[S.id].name; const f2 = face(S.id); if (f2) $('#pfFace').src = f2; }
  }
  function pmToggle(open) {
    const show = open !== undefined ? open : pm.hidden;
    pm.hidden = !show;
    $('#bFace').setAttribute('aria-expanded', show ? 'true' : 'false');
    if (show) { pmRender(); keys.clear(); if (window.E2Missions) E2Missions.paintCount(); }
  }
  $('#bFace').onclick = () => pmToggle();
  /* Edit your in-game name (Dave, Nov 22 2026): the little pencil on the
     pause card. The nick was always supported (localStorage e2w2d-nick,
     ?name=, the e2nick event into net.js) but there was no way to set it
     in the game. Now there is: it shows over your head, in chat, everywhere.
     Dave, Nov 23 2026: keep it simple, the name at the top of the card IS
     the editor (one box, in place, green check beside it), no second row. */
  { const pen = $('#pmEditName'), pni = $('#pmName'), pns = $('#pmNameSave');
    if (pen && pni && pns) {
      pen.onclick = () => { pns.hidden = false; setTimeout(() => { pni.focus(); pni.select(); }, 30); };
      const saveNick = () => { const v = pni.value.trim().slice(0, 16); try { if (v) localStorage.setItem('e2w2d-nick', v); else localStorage.removeItem('e2w2d-nick'); } catch (e) {} window.dispatchEvent(new CustomEvent('e2nick', { detail: v })); pns.hidden = true; pni.blur(); pmRender(); };
      pns.onclick = saveNick;
      pni.addEventListener('focus', () => { pns.hidden = false; });
      pni.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') saveNick(); if (e.key === 'Escape') { pns.hidden = true; pni.blur(); pmRender(); } });
      pni.addEventListener('keyup', e => e.stopPropagation());
    } }
  document.addEventListener('pointerdown', e => { if (!pm.hidden && !pm.contains(e.target) && !$('#bFace').contains(e.target)) pmToggle(false); });
  $('#pmProfile').onclick = () => { openProfile(); };
  { const pmM = $('#pmMissions'); if (pmM) pmM.onclick = () => { pmToggle(false); keys.clear(); if (window.E2Missions) E2Missions.open(); }; }
  $('#pmSwitch').onclick = () => { pmToggle(false); playing = false; save(); music.pause(); if (auth) authLogout(); title(); };
  { const pl2 = $('#pmLogin'); if (pl2) pl2.onclick = () => { pmToggle(false); authLogin(); }; }
  { const pd = $('#pmDrop'); if (pd) pd.onclick = () => { pmToggle(false); const s = $('#dropSheet'); if (s) s.hidden = false; }; }
  { const ds = $('#dropSheet'); if (ds) { ds.addEventListener('pointerdown', e => { if (e.target === ds) ds.hidden = true; }); ds.querySelectorAll('[data-amt]').forEach(b => b.onclick = () => { ds.hidden = true; if (window.E2DropStart) E2DropStart(parseInt(b.dataset.amt, 10)); }); const dx = $('#dropX'); if (dx) dx.onclick = () => { ds.hidden = true; }; } }
  { const ab = $('#authBtn'); if (ab) ab.onclick = () => { if (auth) { authLogout(); title(); } else authLogin(); }; }
  $('#pmMute').onclick = () => { setSound(!S.sound); pmRender(); };
  /* Day / dusk / night lighting (Dave, Nov 22 2026): one row in the profile
     menu; every click cycles Day -> Dusk -> Night -> Day. The tint itself is
     painted over the finished frame at the end of draw(): a golden multiply
     for dusk, a deep blue multiply for night, plus warm porch-light glows at
     the building doors after dark. Saved per player in localStorage. */
  const LIGHTS = [['day', '\u2600\uFE0F', 'Day'], ['dusk', '\uD83C\uDF07', 'Dusk'], ['night', '\uD83C\uDF19', 'Night']];
  let lightMode = 'day';
  try { const lm = localStorage.getItem('e2w2d-light'); if (lm === 'dusk' || lm === 'night') lightMode = lm; } catch (_) {}
  function lightPaint() { const t = $('#pmLightTxt'), i = $('#pmLightIco'); if (!t) return; const cur = LIGHTS.find(l => l[0] === lightMode) || LIGHTS[0]; if (i) i.textContent = cur[1]; t.textContent = 'Lighting: ' + cur[2]; }
  { const plb = $('#pmLight'); if (plb) plb.onclick = () => { const ix = LIGHTS.findIndex(l => l[0] === lightMode); lightMode = LIGHTS[(ix + 1) % LIGHTS.length][0]; try { localStorage.setItem('e2w2d-light', lightMode); } catch (_) {} lightPaint(); }; }
  const pmPv = $('#pmPrev'), pmNx = $('#pmNext'); if (pmPv) pmPv.onclick = () => { if (window.E2Skip) E2Skip(-1); }; if (pmNx) pmNx.onclick = () => { if (window.E2Skip) E2Skip(1); };
  const ITEMS = {
    empanada: { icon: '\uD83E\uDD5F', img: 'empanada-item.webp', name: "Erm's Llama Empanada", desc: "From Ermalieh's Llama Empanada stand, the first business in E2. Dave's review: So good. 5 stars." },
    grapejuice: { icon: '\uD83C\uDF47', name: 'Grape Juice', desc: "Ice cold grape juice from the Corner Grocery. Press E at the grocery door and it is yours for \u20B10.25." },
    harsh3d: { icon: '\uD83E\uDDCA', name: "Harsh's 3D Asset", desc: "Harsh's 3D character asset, the model that walks the 3D island." },
    taco: { icon: '\uD83C\uDF2E', img: 'taco-item.webp', name: "Raj's Taco", desc: "Raj's famous taco from his truck by Main Street. Dave bought some and called them muy rico. Buy Raj's Taco in his Discord store and it lands right here in your inventory." },
    dirtbike: { icon: '\uD83C\uDFCD\uFE0F', img: 'dirtbike3d-item.webp', name: "Dave's Dirt Bike", desc: "Dave's orange dirt bike, straight out of the 3D world. Yes, it spins. No, you cannot ride it in 2D. Yet." },
    blockytaco: { icon: '\uD83C\uDF2E', img: 'blockytaco-item.webp', name: 'Crispy & Spicy Taco', desc: "The blocky taco from Raj's Blocky Store, crispy and spicy and built out of tiny cubes. Yes, it spins too." },
    haybale: { icon: '\uD83C\uDF3E', img: 'haybale-item.webp', name: 'Golden Hay Bale', desc: 'You mowed the whole E2 Farm field. Official farmer.' },
    hammer: { icon: '\uD83D\uDD28', img: 'hammer-item.webp', name: 'Builder Hammer', desc: 'The E2 builder hammer, stamped E2 on the handle. Dave and Harsh carry one: if it needs building, they can build it.' },
    sticker: { icon: '\uD83C\uDF1E', img: 'sticker-item.webp', name: 'Work Hard and Be Nice to People Sticker', desc: "Ermalieh's sticker, the E2 motto you can stick on anything. Work hard. Be nice to people. That is the whole strategy." },
    postertogether: { icon: '\uD83D\uDDBC\uFE0F', img: 'postertogether-item.webp', name: 'Together We Build Poster', desc: "Raj's poster: Sam, Mike, Dave and Raj high-fiving in the workshop under the words Together We Build. Dave bought it in Raj's Discord store." },
    posterharsh: { icon: '\uD83D\uDDBC\uFE0F', img: 'posterharsh-item.webp', name: "Harsh's Game Screenshot Poster", desc: "Harsh shot the game like a poster: a polished, poster-style screenshot from Harsh's 3D and games shop. Dave bought it on Tenerr." },
    sword: { icon: '\uD83D\uDDE1\uFE0F', name: 'Master Sword', desc: "The legendary Blade of Evil's Bane discovered in the Sky Castle. Forged with ancient wisdom and sacred power." },
    triforce: { icon: '\uD83D\uDD3A', name: 'Golden Triforce', desc: 'The sacred relic of the Sky Castle, embodying Power, Wisdom, and Courage.' },
    orangebook: { icon: '\u{1F4BB}', name: 'OrangeBook Pro', desc: '16-inch Liquid Citrus display with M4 Ultra chip. Sleek, powerful, and whisper quiet.' },
    orangephone: { icon: '\u{1F4F1}', name: 'OrangePhone 18 Pro', desc: 'Aerospace-grade titanium, Dynamic Slice, and citrus-powered A18 Pro Bionic processor.' },
    orangepad: { icon: '\u{1F4DF}', name: 'OrangePad Pro', desc: 'Ultra-thin Tandem OLED display with Orange Pencil Pro support. The ultimate digital canvas.' },
    orangepods: { icon: '\u{1F3A7}', name: 'OrangePods Max', desc: 'High-fidelity audio, Active Citrus Cancellation, and personalized spatial audio.' },
    orangewatch: { icon: '\u231A', name: 'OrangeWatch Ultra', desc: 'Rugged titanium case, precision dual-frequency GPS, and up to 72 hours of battery life.' }
  };
  /* The Welcome Coin (Dave, Nov 21 2026): a big gold coin on the rug in
     the E2 Welcoming Center. Walk over it and \u20B11 of real Tippy money
     lands in your wallet, once a day, paid by the E2 Treasury through
     the e2-game-pay worker + poller (the same pipe as tips). */
  const GPAY = 'https://e2-game-pay.dlaneycreative.workers.dev';
  let coinBusy = false, coinGuestTold = false;
  const coinDay = () => { try { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' }); } catch (e) { return new Date().toISOString().slice(0, 10); } };
  const coinClaimed = () => { try { return localStorage.getItem('e2w2d-welcomecoin') === coinDay(); } catch (e) { return false; } };
  function coinPos() { const r = room; if (!r || !r.coin) return null; const k = r.pw / r.ref[0]; return [r.coin[0] * k, r.coin[1] * k]; }
  const coinImg = new Image(); coinImg.src = 'coin.webp?v=2';
  function drawCoin(cx, cy) {
    const bob = Math.round(Math.sin(clock * 2.2) * 2), X = Math.round(cx) - cam.x, Y = Math.round(cy) - cam.y + bob;
    g.fillStyle = 'rgba(20,30,50,.25)'; g.beginPath(); g.ellipse(Math.round(cx) - cam.x, Math.round(cy) - cam.y + 10, 17, 4.5, 0, 0, 6.3); g.fill();
    if (coinImg.complete && coinImg.naturalWidth) { g.drawImage(coinImg, X - 20, Y - 20, 40, 40); return; }
    const gr = g.createRadialGradient(X - 5, Y - 6, 3, X, Y, 17); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(.55, '#ffd23f'); gr.addColorStop(1, '#e8a020');
    g.fillStyle = gr; g.beginPath(); g.arc(X, Y, 16, 0, 6.3); g.fill();
    g.strokeStyle = '#a86e00'; g.lineWidth = 2; g.beginPath(); g.arc(X, Y, 15, 0, 6.3); g.stroke();
    g.strokeStyle = 'rgba(168,110,0,.65)'; g.lineWidth = 1; g.beginPath(); g.arc(X, Y, 11, 0, 6.3); g.stroke();
    g.fillStyle = '#a86e00'; g.font = 'bold 17px Georgia, serif'; g.textAlign = 'center'; g.fillText('\u20B1', X, Y + 6); g.textAlign = 'start';
    g.fillStyle = 'rgba(255,255,220,' + (0.35 + 0.4 * Math.sin(clock * 3.4)) + ')'; g.fillRect(X - 11, Y - 12, 3, 3);
  }
  function coinSfx() { tone(988, .07, 'square', .06); setTimeout(() => tone(1319, .45, 'square', .06), 70); }
  function coinCollect() {
    if (coinClaimed()) return;
    // Dave, Nov 22 2026: the coin ALWAYS collects, Mario style, with the
    // coin sound, signed in or not. The Tippy peso is wired up in the
    // background for signed-in players and never gates the coin again.
    try { localStorage.setItem('e2w2d-welcomecoin', coinDay()); } catch (e) {}
    if (window.E2WalletAdd) window.E2WalletAdd(1);   // the coin is 1 real peso: the game wallet (and the ATM) go up by exactly 1 (Dave, Nov 23 2026)
    coinSfx();
    const tok = auth && auth.tok;
    banner('\u{1FA99} Gold Coin collected!', tok ? '+\u20B11 to your Tippy wallet. Your wallet balance is also available in Discord!' : 'Log in with Discord and the coin also pays \u20B11 into your Tippy wallet.', 5200);
    if (!tok || coinBusy) return;
    coinBusy = true;
    fetch(GPAY + '/welcomecoin', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: '{}' })
      .then(() => { coinBusy = false; }).catch(() => { coinBusy = false; });
  }
  function coinTick() { if (!room || room.id !== 'welcome' || coinClaimed()) return; const p = coinPos(); if (!p) return; if (Math.hypot(p[0] - P.x, p[1] - (P.y - 6)) < 26) coinCollect(); }
  function grantItem(id) {
    if (!ITEMS[id]) return false;
    const inv = myInv();
    if (inv.includes(id)) return false;
    inv.push(id);
    try { localStorage.setItem(invKey(), JSON.stringify(inv)); } catch (e) {}
    syncInv();
    achCheck();
    if (!$('#profilePop').hidden) { renderInv(); renderAch(); }
    return true;
  }
  try { const buy = new URLSearchParams(location.search).get('buy'); if (buy && ITEMS[buy]) grantItem(buy); } catch (e) {}
  // Builder hammer: granted in start(), only to the verified owner (auth lockdown, Nov 20 2026).
  function invKey() { return 'e2w2d-inventory-' + (S.id || 'dave'); }
  /* Inventory lives in memory (review item 14): localStorage is read once
     per character and written only when the contents actually change.
     grantItem and pullInv write through the same cached array. */
  let invCache = null, invCacheId = null;
  function myInv() {
    const id = S.id || 'dave';
    if (invCache && invCacheId === id) return invCache;
    let v = null;
    try { const p = JSON.parse(localStorage.getItem(invKey()) || 'null'); if (Array.isArray(p)) v = p; } catch (e) {}
    if (!v && id === 'dave') { try { const old = JSON.parse(localStorage.getItem('e2w2d-inventory') || 'null'); if (Array.isArray(old)) v = old; } catch (e) {} }
    if (!v) v = [];
    let nick = ''; try { nick = (localStorage.getItem('e2w2d-nick') || '').toLowerCase(); } catch (e) {}
    invCache = v; invCacheId = id;
    return v;
  }
  /* Inventory sync to LlamaChat (Dave, Nov 21 2026): the profile
     Inventory tab reads from the LlamaChat API, so a signed-in
     player playing as THEMSELVES pushes their item ids there on
     start and on every new item. The token is the same e2-auth
     session token this game already holds; the API resolves it to
     the player's own LlamaChat profile. Fire and forget: the game
     never waits on it and localStorage stays the in-game truth. */
  let invMerged = false;
  async function pullInv() {
    if (!auth || !auth.tok || auth.charId !== S.id) return;
    try {
      const r = await fetch('https://llamachat.lol/api/v2/profiles/' + encodeURIComponent(auth.charId) + '/inventory');
      const d = await r.json().catch(() => null);
      if (d && Array.isArray(d.items)) {
        const mine = myInv();
        let grew = false;
        for (const it of d.items) if (ITEMS[it] && !mine.includes(it)) { mine.push(it); grew = true; }
        if (grew) { try { localStorage.setItem(invKey(), JSON.stringify(mine)); } catch (e) {} }
        if (mine.includes('empanada') && !S.foodie) { S.foodie = true; save(); }
      }
    } catch (e) {}
    invMerged = true;
    syncInv();
  }
  function syncInv() {
    if (!auth || !auth.tok || auth.charId !== S.id || !invMerged) return;
    try {
      fetch('https://llamachat.lol/api/v2/game/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth.tok },
        body: JSON.stringify({ items: myInv() })
      }).catch(() => {});
    } catch (e) {}
  }
  function talkedList() { try { const v = JSON.parse(localStorage.getItem('e2w2d-talked-' + (S.id || 'dave')) || '[]'); if (Array.isArray(v)) return v; } catch (e) {} return []; }
  function noteTalked(id) { if (!id) return; const v = talkedList(); if (!v.includes(id)) { v.push(id); try { localStorage.setItem('e2w2d-talked-' + (S.id || 'dave'), JSON.stringify(v)); } catch (e) {} achCheck(); } }
  function farmMowed() {
    try { if (localStorage.getItem('e2w2d-farm-mowed') === '1') return true; } catch (e) {}
    try { if (localStorage.getItem('e2w2d-mow-state') === 'done') return true; } catch (e) {}
    return false;
  }
  const ACH = [
    { id: 'foodie', icon: '\uD83C\uDF2E', name: 'Foodie', desc: 'Bought from a food truck', got: () => !!S.foodie || myInv().includes('taco') },
    { id: 'farmhelper', icon: '\uD83C\uDF3E', name: 'Farm Helper', desc: 'Mowed the field', got: () => farmMowed() },
    { id: 'friendly', icon: '\uD83D\uDC4B', name: 'Friendly to NPCs', desc: 'Talk to 4 different islanders', got: () => talkedList().length >= 4 },
    { id: 'fisher', icon: '\uD83C\uDFA3', name: 'Dock Fisher', desc: 'Caught 5 fish at the E2 Marina', got: () => !!(window.E2Fish && E2Fish.done()) },
    { id: 'skyhello', icon: '\u2601\uFE0F', name: 'Sky Hello', desc: 'Talked to 4 people on the island', got: () => !!(S.skyOpen || (S.skyTalk && S.skyTalk.length >= 4)) }
  ];
  function achSeen() { try { const v = JSON.parse(localStorage.getItem('e2w2d-ach') || 'null'); if (Array.isArray(v)) return v; } catch (e) {} return null; }
  function achCheck() {
    let seen = achSeen(); if (!seen) seen = [];
    for (const a of ACH) if (a.got() && !seen.includes(a.id)) { seen.push(a.id); setTimeout(() => banner('Achievement unlocked: ' + a.name, a.desc, 3000), 3900); }
    try { localStorage.setItem('e2w2d-ach', JSON.stringify(seen)); } catch (e) {}
  }
  function renderAch() {
    const el = $('#achList'); if (!el) return;
    if (!achSeen()) { try { localStorage.setItem('e2w2d-ach', JSON.stringify(ACH.filter(a => a.got()).map(a => a.id))); } catch (e) {} }
    el.innerHTML = '';
    for (const a of ACH) {
      const d = document.createElement('div'); const has = a.got(); d.className = 'ach' + (has ? ' got' : '');
      const ic = document.createElement('span'); ic.className = 'ach-ic'; ic.textContent = a.icon;
      const tx = document.createElement('div'); tx.className = 'ach-tx';
      const b = document.createElement('b'); b.textContent = a.name;
      const sp = document.createElement('span'); sp.textContent = a.desc;
      tx.appendChild(b); tx.appendChild(sp);
      const st = document.createElement('span'); st.className = 'ach-st'; st.textContent = has ? '\u2605 Unlocked' : 'Locked';
      d.appendChild(ic); d.appendChild(tx); d.appendChild(st);
      el.appendChild(d);
    }
  }
  function renderInv() {
    const inv = myInv(); const grid = $('#invGrid'); grid.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const d = document.createElement('div'); const id = inv[i];
      if (id && ITEMS[id]) {
        d.className = ITEMS[id].img ? 'inv-it bleed' : 'inv-it';
        let ic;
        if (ITEMS[id].img) { ic = document.createElement('img'); ic.className = 'inv-img'; ic.src = ITEMS[id].img + '?v=3'; ic.alt = ITEMS[id].name; ic.onerror = () => { const sp = document.createElement('span'); sp.className = 'inv-ic'; sp.textContent = ITEMS[id].icon; d.classList.remove('bleed'); ic.replaceWith(sp); }; }
        else { ic = document.createElement('span'); ic.className = 'inv-ic'; ic.textContent = ITEMS[id].icon; }
        const nm2 = document.createElement('span'); nm2.className = 'inv-nm'; nm2.textContent = ITEMS[id].name;
        d.appendChild(ic); d.appendChild(nm2);
        d.onclick = () => { $('#invDesc').textContent = ITEMS[id].desc; };
      } else { d.className = 'inv-it empty'; }
      grid.appendChild(d);
    }
  }
  function openProfile() {
    pmToggle(false); pmRender();
    $('#pfStats').textContent = S.found.length + ' places found \u00B7 ' + S.met.length + ' people met';
    renderInv(); renderAch();
    $('#invDesc').textContent = 'Tap an item to see what it is.';
    $('#profilePop').hidden = false;
    keys.clear();
  }
  function closeProfile() { $('#profilePop').hidden = true; }
  $('#profileX').onclick = closeProfile;
  $('#profilePop').addEventListener('pointerdown', e => { if (e.target.id === 'profilePop') closeProfile(); });

  /* ---------- title and character pick ---------- */
  function title() {
    const t = $('#title'), row = $('#pick'); t.hidden = false; row.innerHTML = ''; document.body.classList.add('titleOn');
    const more = $('#pickMore'), mb = $('#moreBtn'); if (more) { more.innerHTML = ''; more.hidden = true; } if (mb) { mb.classList.remove('open'); mb.hidden = MAIN.length <= 6; mb.onclick = () => { const open = more.hidden; more.hidden = !open; mb.classList.toggle('open', open); }; }
    MAIN.forEach((id, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'who' + (i < 3 ? ' star' : '') + (id === S.id ? ' last' : ''); const c = document.createElement('canvas'), cg = c.getContext('2d'); c.width = 144; c.height = 200; b.append(c); const s = document.createElement('span'); s.textContent = C.CAST[id].name; b.append(s);
      if (auth && auth.charId === id) { const lt = document.createElement('span'); lt.className = 'locktag'; lt.textContent = '\u2713 You'; b.append(lt); b.classList.add('mine'); }
      let f = 0; const tick = () => { if (t.hidden) return; cg.clearRect(0, 0, 144, 200); if (atlas) pose(cg, id, 0, (f / 10 | 0) % 4, 72, 196, 1, true); f++; requestAnimationFrame(tick); }; tick();
      b.onclick = () => pickChar(id); (i < 6 || !more ? row : more).append(b);
    });
  }
  function start(id) {
    if (charLocked(id)) { pickChar(id); return; }
    if (S.id !== id) { S.id = id; }
    if ((id === 'dave' || id === 'harsh') && auth && auth.charId === id) grantItem('hammer');
    pullInv();
    t0(); $('#title').hidden = true; document.body.classList.remove('titleOn'); room = null; P.car = null; P.ride = null; P.train = false; closePiano(); closeHub(); closeDesign(); closePong(); closeTippy(); closeAtm(); closeHiring(); closePartner(); closeDesk(); closeProfile(); spawnCast(); meeting = false; syncMeetBtn();
    const p = freeSpot(S.x, S.y, 5, 3, 0) || W.START; P.x = p[0]; P.y = p[1]; P.dir = (S.x === W.START[0] && S.y === W.START[1]) ? 2 : 0; // a fresh spawn at the dock faces east, down Main Street (Dave, Nov 21 2026); returning players resume where they left off, facing as before
    lastPlace = ''; hud(); playing = true; setSound(S.sound); save();
    if (window.E2Delivery && window.E2Delivery.boot) window.E2Delivery.boot();
    const urlP = new URLSearchParams(location.search);
    const urlRoom = urlP.get('room');
    const at = (urlP.get('at') || '').toLowerCase();
    const jumpBoard = at === 'delivery' || at === 'board' || urlRoom === 'delivery' || urlRoom === 'board';
    const jumpLight = at === 'lighthouse' || at === 'keeper' || urlRoom === 'lighthouse' || urlRoom === 'keeper';
    const jumpMissions = at === 'missions' || urlRoom === 'missions';
    const jumpFarm = at === 'farm' || urlRoom === 'farm';
    if (jumpBoard && window.E2Delivery) E2Delivery.goto('board');
    else if (jumpLight && window.E2Delivery) E2Delivery.goto('keeper');
    else if (jumpMissions && window.E2Delivery) E2Delivery.goto('missions');
    else if (jumpFarm && window.E2Delivery) E2Delivery.goto('farm');
    else if ((at === 'fishing' || at === 'marina-dock') && window.E2Fish) { setTimeout(() => E2Fish.goto(), 100); }
    else if (at === 'marina' && window.E2Marina) { setTimeout(() => E2Marina.goto(), 100); }
    else if (at === 'ski' && window.E2Euro) { E2Euro.goto('ski'); setTimeout(() => { if (window.E2Ski) E2Ski.open(); }, 200); }
    else if (window.E2Euro && /^(euroville|paris|rome|london|venice|alps|berlin|barcelona|pisa|dutch|windmills|station|geneva|observatory|greek|eurolight|beaches|castle|sagrada|blackforest|village|tuscany|provence|bridge|ferry-e2|ferry-euro)$/.test(at)) E2Euro.goto(at);
    else {
      const INTERIOR_AT = {
        'eiffel-in': 'eiffel', 'eiffel-top': 'eiffel-top',
        'colosseum-in': 'colosseum', 'bigben-in': 'bigben',
        'sagrada-in': 'sagradain', 'pantheon-in': 'pantheon',
        'pisa-in': 'pisain', 'observatory-in': 'euroobs', 'castle-in': 'eurocastle',
        'e2-lookout': 'e2lookout', 'e2lookout': 'e2lookout'
      };
      const jumpRoom = INTERIOR_AT[at] || ((urlRoom && W.ROOMS[urlRoom]) ? urlRoom : null);
      if (jumpRoom && W.ROOMS[jumpRoom]) {
        setTimeout(() => {
          const d = doors.find(dr => dr.b && dr.b.enter === jumpRoom);
          if (d) { enterRoom(d); return; }
          for (const rid in W.ROOMS) {
            const r = W.ROOMS[rid];
            const ent = (r.doors || []).find(dd => dd[1] === jumpRoom);
            if (!ent) continue;
            const pd = doors.find(dr => dr.b && dr.b.enter === rid);
            if (pd) enterRoom(pd);
            enterDoor(ent[0], jumpRoom);
            return;
          }
        }, 300);
      }
    }
    if (!S.found.length && !S.met.length) setTimeout(() => banner('Explore the whole island', 'Welcome to E2 World 2D', 3600), 500);
  }
  let last = 0; const t0 = () => { last = performance.now(); };

  /* ---------- boot ---------- */
  let lastResizeKey = '';
  function resize() {
    const dpr = Math.min(3, window.devicePixelRatio || 1), w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr); Z = Math.min(6, Math.max(1, Math.round(Math.min(w / 400, h / 236) * zoomF))); if (w / Z < 250) Z = Math.max(1, Z - 1);
    const key = w + 'x' + h + 'x' + Z;
    if (key === lastResizeKey) return;   // pinch zoom calls this per touch event: only realloc when the size really changed (review item 15)
    lastResizeKey = key;
    cv.width = w; cv.height = h; VW = Math.ceil(w / Z); VH = Math.ceil(h / Z);
  }
  let pinchResizeQueued = false;
  function queuePinchResize() { if (pinchResizeQueued) return; pinchResizeQueued = true; requestAnimationFrame(() => { pinchResizeQueued = false; resize(); }); }
  addEventListener('resize', resize); resize();
  function frame(now) { requestAnimationFrame(frame); if (!playing || !M) return; const dt = Math.min(.05, (now - last) / 1000); last = now; update(dt); draw(); }
  let saveT = setInterval(() => { if (playing && !room && !P.car && !P.train) { S.x = Math.round(P.x); S.y = Math.round(P.y); save(); } }, 4000);
  setInterval(() => { if (cartDirty) { cartDirty = false; try { localStorage.setItem('e2w2d-cart', JSON.stringify({ x: Math.round(cart.x), y: Math.round(cart.y), t: cart.t })); } catch (e) {} } }, 1500);
  authBoot();
  /* Canvas layout (Dave, Nov 24 2026): buildings Dave moves or resizes on the E2 canvas and pushes
     go live in the game on the next load, no deploy in between. The canvas worker merges every push
     into a persistent layout (live coords keyed by building id, with the canvas sprite when the
     building has one); apply it to W.BUILDINGS before setup() builds solids, doors and sprites from
     them, and shift the building's PLACES point by the same delta so its map label stays glued.
     A slow or dead endpoint never blocks the game: after 1.5s it just uses the baked world.js values. */
  const layoutWait = Promise.race([fetch('https://e2.life/api/canvas/layout?room=e2', { cache: 'no-store' }).then(r => r.json()).catch(() => null), new Promise(res => setTimeout(() => res(null), 1500))]);
  function applyLayout(l) {
    if (!l) return;
    for (const id in l) {
      const b = W.BUILDINGS.find(q => q.id === id), o = l[id];
      if (!b || !o || typeof o.x !== 'number') continue;
      const dx = o.x - b.x, dy = o.y - b.y;
      b.x = o.x; b.y = o.y; b.w = o.w; b.h = o.h;
      if (o.img) b.img = o.img;
      const pl = W.PLACES.find(q => q[0] === id);
      if (pl) { pl[2] += dx; pl[3] += dy; }
    }
  }
  (window.E2MAP ? Promise.resolve(window.E2MAP) : fetch('map.json').then(r => r.json())).then(map => layoutWait.then(layout => {
    applyLayout(layout); setup(map); const im = new Image(); im.onload = () => { atlas = im; window.E2Atlas = im; if (S.id) hud(); }; im.src = window.E2CAST || 'cast.webp?v=3'; $('#loading').hidden = true; title(); requestAnimationFrame(frame);
    window.E2Game = { grantItem, P, S, achCheck, missionInfo: () => ({ found: S.found.length, places: W.PLACES.length, met: others().filter(id => S.met.includes(id)).length, crew: others().length, talked: talkedList().length, coin: coinClaimed() }), clearFrames: () => frames.clear(), cam, cars, npcs: () => npcs, face: id => face(id), drawHead, critterFace: k => critterFace(k), start, act: () => { actQ = true; }, go: (x, y) => { P.x = x; P.y = y; }, enter: id => enterRoom(doors.find(d => d.b.enter === id)), enterSky, leaveRoom, solid, room: () => room, rects: () => rects, spots: () => spots, cartPos: () => ({ x: cart.x, y: cart.y, t: cart.t }), setCart: (x, y, t) => { if (t > cart.t) { cart.x = x; cart.y = y; cart.t = t; cartDirty = true; } }, TR, teleport, toggleMap, note, piano: () => piano, step: (dt) => { update(dt); draw(); }, view: () => { const [vvw, vvh, vz] = viewDims(); return { z: vz, vw: vvw, vh: vvh }; }, skyOpen, skyCount, noteSkyTalk, setSkyNight: on => { skyNightOn = !!on; }, setLight: m => { if (m === 'day' || m === 'dusk' || m === 'night') { lightMode = m; try { localStorage.setItem('e2w2d-light', lightMode); } catch (e) {} lightPaint(); } }, banner, openLookout, closeLookout, seatAt, cigSeatAt, ferrySeatAt, rideSeats, squishAt, treeAt: (x, y) => flattenTrees(x, y, 38), carAt: (x, y) => flattenCarsAt(x, y, 34), enterSkyRide, inv: () => myInv(), freeSpot: (x, y) => freeSpot(x, y, 5, 3, 0, null, 120), doorRooms: () => [...new Set(doors.filter(d => d.b && d.b.enter).map(d => d.b.enter))], worldSize: () => [WW, WH], setZoom: z => { zoomF = Math.min(2, Math.max(.35, +z || 1)); try { localStorage.setItem('e2w2d-zoom', zoomF); } catch (e) {} lastResizeKey = ''; resize(); } };
    if (window.E2Delivery && window.E2Delivery.boot) window.E2Delivery.boot();
    const bootChar = (new URLSearchParams(location.search).get('char') || '').toLowerCase();
    if (bootChar && C.CAST && C.CAST[bootChar] && !charLocked(bootChar) && !playing) start(bootChar);
  })).catch(e => { $('#loading').textContent = 'The island did not load. Refresh to try again.'; console.error(e); });
})();

