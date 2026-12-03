/* E2 World 2D: Euroville 2, the mega map.
   Everything on the island is laid out by tools/gen_euro2.py: it rewrites map.json (ground, lakes, canals, paths, trees)
   and euro-fill.js (every building, field, prop, boat, townsperson and animal as data). This file reads that data,
   adds the flavour spots, labels and landmark interiors, and keeps the ferry, the decorative express line and the sky effects.
   The E2 island, its train (M.rail / STOPS) and the E2 Marina are not touched by any of this.
   Positions are absolute world pixels. Code-drawn sprites live in euro-sprites.js. */
window.E2Euro = (() => {
  const T = 16;
  const TX0 = 360, TY0 = 208, TW = 448, TH = 224;
  const X0 = TX0 * T, Y0 = TY0 * T;
  const F = window.E2EuroFill || { bld: [], decals: [], props: [], vehicles: [], shops: {}, folk: [], critters: [], Z: {}, loop: [], ferry: {}, ferryPath: [] };
  const Z = F.Z;
  const LOOP = F.loop;

  const GATE = [4624, 1910];
  const FLIGHT = [GATE, Z.station];

  /* E2 SE cape pier (east of Lookout) and the matching Euroville west-harbour terminal. */
  const FERRY_E2 = { pier: [4832, 1688, 200, 34], walk: [4826, 1683, 212, 44], sign: [4854, 1666], stand: [4888, 1706], moor: [5060, 1705], dir: 2 };
  const FERRY_EURO = Object.assign({ dir: 1 }, F.ferry);
  /* Water-only crossing (checked against the map tiles by the generator). */
  const FERRY_PATH = F.ferryPath;
  const FERRY_DUR = 6;
  let ferryCar = null, ferryRide = null;

  function install() {
    const W = window.E2World;
    if (!W || W._euro) return;
    W._euro = true;
    W._euro2 = true;

    const D = W.DECALS, P = W.PROPS, Pl = W.PLACES, V = W.VEHICLES;
    W.SPOTS = W.SPOTS || [];
    const Sp = W.SPOTS;
    const dec = (t, x, y, w, h, extra) => { D.push(Object.assign({ t, x, y, w, h }, extra || {})); };
    const prop = (name, x, y, sw, sh, fr) => { const a = [name, x, y, sw || 0, sh || 0]; if (fr != null) a.push(fr); P.push(a); };
    const place = (id, name, x, y, r) => Pl.push([id, name, x, y, r || 90]);
    const spot = (x, y, r, label, what, lines) => Sp.push({ x, y, r, label, what, name: 'me', lines, li: 0, room: null });
    const Zp = n => Z[n] || Z.station;

    /* ---- ground: fields, plazas, docks, bridges ---- */
    for (const d of F.decals) dec(d[0], d[1], d[2], d[3], d[4], d[5] ? { k: d[5] } : undefined);
    for (const p of F.props) prop(p[0], p[1], p[2], p[3], p[4], p.length > 5 ? p[5] : undefined);

    /* ---- every building: painted sprite (webp) or code-drawn sprite (gen:name) ---- */
    const SPRITES = window.E2EuroSprites;
    for (const [id, key, fx, fy, w, h, frac, bh] of F.bld) {
      const img = key.indexOf('gen:') === 0 ? SPRITES.url(key.slice(4)) : key + '?v=2';
      const solids = frac > 0 ? [[Math.round(w * (1 - frac) / 2), h - bh, Math.round(w * frac), bh]] : [];
      W.BUILDINGS.push({ id, x: Math.round(fx - w / 2), y: Math.round(fy - h), w, h, img, door: null, solids });
    }
    /* painted landmarks that keep a footprint */
    for (const b of W.BUILDINGS) {
      if (b.id === 'euro-station') b.solids = [[20, 70, 190, 30]];
      if (b.id.indexOf('euro-castle') === 0) b.solids = [[30, 130, 190, 32]];
      if (b.id === 'euro-colosseum') b.solids = [[30, 120, 180, 40]];
      if (b.id === 'euro-pantheon') b.solids = [[30, 130, 160, 30]];
      if (b.id === 'euro-tunnel-1') b.solids = [[20, 80, 180, 28]];
      if (b.id === 'euro-temple') b.solids = [[20, 100, 180, 28]];
      if (b.id === 'euro-viaduct-1') b.solids = [[16, 50, 28, 30], [80, 50, 28, 30], [150, 50, 28, 30], [210, 50, 28, 30]];
      if (b.id === 'euro-gate') b.solids = [[4, 56, 14, 24], [132, 56, 14, 24]];
      if (b.id === 'e2-tallship') b.solids = [[20, 100, 110, 24]];
    }

    /* ---- boats, ferry, plane and a few rides ---- */
    for (const v of F.vehicles) V.push(v);
    V.push(['Euroville Plane', 'plane', '#2f6fe0', '#ffd23f', Z.station[0] + 50, Z.station[1] + 120]);
    V.push(['Paris Hatch', 'hatch', '#e0604f', '#f8e4b1', Z.paris[0] + 60, Z.paris[1] + 60]);
    V.push(['Rome Scooter', 'buggy', '#2f9a7a', '#121c3c', Z.rome[0] - 100, Z.rome[1] + 180]);
    V.push(['Venice Boat', 'boat', '#d8232a', '#ffffff', Z.venice[0] + 20, Z.venice[1] + 50]);

    /* ---- shop look-at spots ---- */
    for (const id in F.shops) { const s = F.shops[id]; spot(s[0], s[1] + 8, 40, 'Look at', s[2], [s[3]]); }

    /* ---- map labels (ids are the ones the in-game map already knows) ---- */
    place('euroville', 'Euroville', Z.rome[0], Z.rome[1], 220);
    place('euro-station', 'Euroville Express Station', Z.station[0], Z.station[1], 120);
    place('euro-paris', 'Paris · Eiffel Tower', Z.paris[0], Z.paris[1], 420);
    place('euro-rome', 'Rome · Colosseum', Z.rome[0], Z.rome[1], 420);
    place('euro-venice', 'Venice · Canals', Z.venice[0], Z.venice[1], 360);
    place('euro-alps', 'Swiss Alps', Z.alps[0], Z.alps[1], 260);
    place('euro-village', 'Alpine Village', Z.alpine_village[0], Z.alpine_village[1], 360);
    place('euro-dutch', 'Dutch Tulip Fields', Z.tulips[0], Z.tulips[1], 520);
    place('euro-barcelona', 'Barcelona · Sagrada Familia', Z.barcelona[0], Z.barcelona[1], 420);
    place('euro-tuscany', 'Pisa · Leaning Tower', Z.pisa[0], Z.pisa[1], 220);
    place('euro-tuscany-town', 'Italian Town', Z.italy[0], Z.italy[1], 320);
    place('euro-berlin', 'Town Square', Z.square[0], Z.square[1], 320);
    place('euro-observatory', 'Northern Lights Observatory', Z.observatory[0], Z.observatory[1], 120);
    place('euro-geneva', 'The Great Lake', Z.geneva[0], Z.geneva[1], 520);
    place('euro-beaches', 'Golden Beaches', Z.beaches[0], Z.beaches[1], 320);
    place('euro-lighthouse', 'Island Lighthouse', Z.lighthouse[0], Z.lighthouse[1], 100);
    place('euro-greek', 'Greek Ruins', Z.greek[0], Z.greek[1], 360);
    place('euro-greekvil', 'Greek Village', Z.greekvil[0], Z.greekvil[1], 300);
    place('euro-provence', 'Lavender Fields', Z.provence[0], Z.provence[1], 360);
    place('euro-tunnel', 'Alpine Tunnel', Z.tunnel[0], Z.tunnel[1], 100);
    place('euro-blackforest', 'Pine Forest Castle', Z.castle_e[0], Z.castle_e[1], 120);
    place('euro-castle-w', 'Stone Castle', Z.castle_w[0], Z.castle_w[1], 120);
    place('euro-flower', 'Flower Town', Z.flower_town[0], Z.flower_town[1], 400);
    place('euro-waterfront', 'Lakeside Townhouses', Z.waterfront[0], Z.waterfront[1], 320);
    place('euro-harbour', 'West Harbour', Z.harbour[0], Z.harbour[1], 260);
    place('ferry-e2', 'E2 Ferry Dock', FERRY_E2.stand[0], FERRY_E2.stand[1], 90);
    place('ferry-euro', 'Euroville Ferry', FERRY_EURO.stand[0], FERRY_EURO.stand[1], 90);
    prop('ferrySign', FERRY_E2.sign[0], FERRY_E2.sign[1]);
    prop('ferrySign', FERRY_EURO.sign[0], FERRY_EURO.sign[1]);
    if (W.WALKABLE) {
      W.WALKABLE.push({ x: FERRY_E2.walk[0], y: FERRY_E2.walk[1], w: FERRY_E2.walk[2], h: FERRY_E2.walk[3] });
      W.WALKABLE.push({ x: FERRY_EURO.walk[0], y: FERRY_EURO.walk[1], w: FERRY_EURO.walk[2], h: FERRY_EURO.walk[3] });
    }

    /* ---- flavour spots ---- */
    const e = Zp;
    spot(e('station')[0], e('station')[1] + 8, 56, 'Read', 'the station board', ['Euroville Express. Welcome to the continent.']);
    spot(e('eiffel')[0] - 56, e('eiffel')[1] + 10, 28, 'Look up at', 'the Eiffel Tower', ['Iron lace all the way up. Paris, obviously.']);
    spot(e('rome')[0] - 200, e('rome')[1] + 14, 28, 'Walk the', 'Colosseum', ['Arches on arches. Bring water.']);
    spot(e('rome')[0] + 150, e('rome')[1] + 14, 28, 'Visit', 'the Pantheon', ['A dome, a door, and a circle of light.']);
    spot(e('venice')[0], e('venice')[1] + 40, 48, 'Watch', 'the canals', ['Bridges, palazzi, and a lot of water.']);
    spot(e('observatory')[0] - 56, e('observatory')[1] + 12, 28, 'Visit', 'the Observatory', ['On clear nights the sky here goes green and violet.']);
    spot(GATE[0], GATE[1], 36, 'Read', 'the Euroville sign', ['Euroville this way: fly southeast, or take the ferry from the dock on the east cape.', 'The RC Plane at the east airfield can get you there.']);
    spot(e('barcelona')[0] - 60, e('barcelona')[1] + 12, 28, 'Look at', 'the Sagrada Familia', ['Towers like sandcastles that learned architecture.']);
    spot(e('pisa')[0] - 48, e('pisa')[1] + 12, 26, 'Look at', 'the Leaning Tower', ['It is really leaning. Nobody is pretending.']);
    spot(e('square')[0], e('square')[1] + 30, 48, 'Stand under', 'the triumphal gate', ['Walk through the columns. The quadriga is up top.']);
    spot(e('lighthouse')[0], e('lighthouse')[1] + 8, 36, 'Visit', 'the island lighthouse', ['A little light at the edge of the Mediterranean.']);
    spot(e('greek')[0], e('greek')[1] + 8, 44, 'Visit', 'the temple', ['White marble and a hill breeze.']);
    spot(e('castle_e')[0], e('castle_e')[1] + 8, 48, 'Look at', 'the castle', ['Blue roofs over pale stone, just like the stories.']);
    spot(e('castle_w')[0] - 60, e('castle_w')[1] + 12, 28, 'Look at', 'the stone castle', ['Towers, banners, and a very serious gate.']);
    spot(e('tulips')[0], e('tulips')[1] + 8, 48, 'Wander', 'the tulip fields', ['Stripes of red, yellow, orange and pink between the canals.']);
    spot(e('alpine_village')[0], e('alpine_village')[1] + 8, 44, 'Stroll', 'Alpine Village', ['Chalets, flower boxes, and a smell of pine.']);
    Sp.push({ x: e('alps')[0] + 8, y: e('alps')[1] + 150, r: 48, label: 'Go', what: 'Skiing', name: 'me', lines: ['The lift is running. Downhill, trees, flags: try not to meet the yeti.'], li: 0, room: null, snd: 'ski_open' });
    spot(e('tunnel')[0], e('tunnel')[1] + 8, 36, 'Look into', 'the Alpine Tunnel', ['The Express disappears into the mountain.']);
    spot(e('geneva')[0], e('geneva')[1] - 130, 60, 'Watch', 'the Great Lake', ['Sailboats on the water and townhouses along the shore.']);
    spot(e('beaches')[0], e('beaches')[1], 60, 'Walk', 'the Golden Beaches', ['Palms, umbrellas, and the Mediterranean.']);
    spot(e('provence')[0], e('provence')[1] + 60, 40, 'Wander', 'the lavender fields', ['Lavender and vines, all the way to the sea.']);
    spot(e('harbour')[0], e('harbour')[1], 60, 'Look at', 'the tall ship', ['A tall ship in the west harbour. The crew is ashore.']);
    spot(e('flower_town')[0], e('flower_town')[1] + 30, 60, 'Stroll', 'Flower Town', ['Pink blossom, a blue fountain, and cottages in gardens.']);
    for (const d of [FERRY_E2, FERRY_EURO]) {
      const toE = d === FERRY_E2;
      const snd = toE ? 'ferry_to_euro' : 'ferry_to_e2', what = toE ? 'to Euroville' : 'to E2';
      const lines = [toE ? 'The Euroville ferry is free. All aboard: it is a short crossing.' : 'The E2 ferry is free. A short sail back to the island.'];
      const mk = (x, y, r) => Sp.push({ x, y, r, label: 'Take the ferry', what, name: 'me', lines, li: 0, room: null, snd });
      const [px, py, pw, ph] = d.pier;
      mk(px + pw / 2, py + ph / 2, Math.max(pw, ph) / 2 + 36); mk(px + 20, py + ph / 2, 64); mk(px + pw - 20, py + ph / 2, 64);
      mk(d.stand[0], d.stand[1], 64); mk(d.sign[0] + 16, d.sign[1] + 13, 52); mk(d.moor[0], d.moor[1], 96);
    }
    V.push(['Euroville Ferry', 'ferry', '#3f7fbf', '', FERRY_E2.moor[0], FERRY_E2.moor[1]]);

    /* ---- landmark interiors (enterable monuments) ---- */
    const openDoor = (id, enter, label) => {
      const b = W.BUILDINGS.find(q => q.id === id);
      if (!b) return;
      b.enter = enter;
      b.label = label;
      b.door = Math.round(b.w / 2);
    };
    openDoor('euro-eiffel', 'eiffel', 'the Eiffel Tower');
    openDoor('euro-colosseum', 'colosseum', 'the Colosseum');
    openDoor('euro-sagrada', 'sagradain', 'the Sagrada Familia');
    openDoor('euro-pantheon', 'pantheon', 'the Pantheon');
    openDoor('euro-pisa', 'pisain', 'the Leaning Tower');
    openDoor('euro-observatory', 'euroobs', 'the Observatory');
    openDoor('euro-castle-w', 'eurocastle', 'the castle hall');

    const R = W.ROOMS;
    const baseRoom = (name, bg, extra) => Object.assign({
      name, bg, pw: 768, ph: 432, ref: [1280, 720],
      inset: [70, 300, 70], dx: 384, exitW: 56,
      props: [], npcs: [], rects: [], spots: []
    }, extra || {});

    R.eiffel = baseRoom('Eiffel Tower Hall', 'room-eiffel.webp?v=1', {
      hideDoors: true, doorY: 200, doors: [[384, 'eiffel-top']],
      rects: [[20, 300, 280, 260], [300, 450, 150, 90], [980, 430, 200, 110], [1180, 400, 90, 160]],
      spots: [
        [640, 420, 50, 'Climb', 'the stairs', 'me', ['The stairs corkscrew up through the iron. The view is at the top.']],
        [200, 560, 40, 'Check', 'the ticket booth', 'me', ['A little booth of tickets and ivy. The tower is already yours.']]
      ]
    });
    R['eiffel-top'] = baseRoom('Eiffel Tower Deck', 'room-eiffel-top.webp?v=1', {
      inset: [60, 280, 60],
      rects: [[40, 500, 230, 150], [1010, 500, 230, 150], [80, 360, 220, 150], [980, 340, 230, 170]],
      spots: [
        [640, 400, 70, 'Look out over', 'Euroville', 'me', ['Paris, the lake, the Alps, the sea. The whole island at once.', 'A painted continent, all the way to the snow.']],
        [220, 480, 36, 'Peek through', 'the telescope', 'me', ['A shop sign in Paris, a sail on the lake, a flag on a castle.']]
      ]
    });
    R.colosseum = baseRoom('Colosseum Arena', 'room-colosseum.webp?v=1', {
      inset: [50, 320, 50],
      rects: [[0, 240, 180, 220], [1100, 240, 180, 220]],
      spots: [
        [640, 480, 60, 'Stand in', 'the arena', 'me', ['Sand underfoot, arches all the way around. The stands are empty, and also full.', 'A lion would have a lot of room in here. Luckily, just you.']]
      ]
    });
    R.sagradain = baseRoom('Sagrada Familia', 'room-sagrada.webp?v=1', {
      inset: [80, 300, 80],
      rects: [[0, 400, 300, 280], [980, 400, 300, 280], [560, 300, 170, 120]],
      spots: [
        [640, 500, 50, 'Stand in', 'the nave', 'me', ['Light like a forest of glass. The columns branch into the vault.', 'Every window is a different hour of the day.']]
      ]
    });
    R.pantheon = baseRoom('The Pantheon', 'room-pantheon.webp?v=1', {
      inset: [80, 340, 80],
      rects: [[0, 500, 180, 80], [1100, 500, 180, 80]],
      spots: [
        [640, 480, 70, 'Stand under', 'the oculus', 'me', ['A circle of sky, a shaft of gold, a floor that knows how to catch it.', 'The dome is a map of the heavens, quietly doing maths.']]
      ]
    });
    R.pisain = baseRoom('Leaning Tower', 'room-pisa.webp?v=1', {
      inset: [90, 300, 90],
      rects: [[400, 470, 200, 90]],
      spots: [
        [640, 500, 50, 'Look out over', 'Tuscany', 'me', ['Cypress, terracotta, a slight tilt you can feel in your knees.', 'The bells have the best view in Tuscany, and they know it.']]
      ]
    });
    R.euroobs = baseRoom('Northern Lights Observatory', 'room-observatory.webp?v=1', {
      inset: [70, 300, 70],
      rects: [[500, 280, 280, 300], [20, 400, 340, 210], [1060, 380, 200, 250]],
      spots: [
        [640, 560, 40, 'Look through', 'the telescope', 'me', ['Green and violet ribbons over a field of stars.', 'On clear nights the sky here goes green and violet.']],
        [280, 540, 36, 'Study', 'the star chart', 'me', ['Someone has circled tonight. The aurora was already on the schedule.']]
      ]
    });
    R.eurocastle = baseRoom('Castle Hall', 'room-castle.webp?v=1', {
      inset: [50, 300, 50],
      rects: [[0, 400, 430, 260], [880, 400, 400, 260], [520, 260, 250, 180]],
      spots: [
        [640, 520, 50, 'Walk', 'the hall', 'me', ['Banners, a fire, a throne that has heard a few speeches.', 'The armour is only decorative. Probably.']],
        [200, 520, 36, 'Warm up at', 'the fireplace', 'me', ['The fire does most of the talking in this hall.']]
      ]
    });



    /* people and animals */
    W.TOWNSFOLK = W.TOWNSFOLK || [];
    W.CRITTERS = W.CRITTERS || [];
    for (const n of F.folk) W.TOWNSFOLK.push(n);
    for (const c of F.critters) W.CRITTERS.push(c);
  }

  function inEuro(x, y) {
    return x >= X0 && y >= Y0 && x < X0 + TW * T && y < Y0 + TH * T;
  }

  function goto(which) {
    const w = String(which || '').toLowerCase();
    const game = window.E2Game;
    if (w === 'ski') {
      const x = Z.alps[0] + 8, y = Z.alps[1] + 150;
      if (game && game.go) game.go(x, y);
      const P = game && game.P;
      if (P) { P.dir = 0; P.car = null; P.ride = null; P.mount = null; P.train = false; }
      return [x, y];
    }
    if (w === 'ferry-e2' || w === 'ferry-euro') {
      const d = w === 'ferry-e2' ? FERRY_E2 : FERRY_EURO;
      const x = d.stand[0], y = d.stand[1];
      if (game && game.go) game.go(x, y);
      const P = game && game.P;
      if (P) { P.dir = w === 'ferry-e2' ? 2 : 1; P.car = null; P.ride = null; P.mount = null; P.train = false; }
      return [x, y];
    }
    const key = ({ euroville: 'rome', paris: 'paris', rome: 'rome', london: 'harbour', harbour: 'harbour', venice: 'venice',
      alps: 'alpine_village', berlin: 'square', square: 'square', barcelona: 'barcelona', pisa: 'pisa', dutch: 'tulips',
      windmills: 'dutch', station: 'station', geneva: 'waterfront', lake: 'waterfront', observatory: 'observatory',
      greek: 'greek', lighthouse: 'lighthouse', eurolight: 'lighthouse', beaches: 'beaches', castle: 'castle_w',
      sagrada: 'barcelona', blackforest: 'castle_e', village: 'alpine_village', tuscany: 'italy', provence: 'provence',
      bridge: 'waterfront', flower: 'flower_town', eiffel: 'eiffel' })[w] || 'station';
    const p = Z[key] || Z.station;
    const south = { paris: 28, rome: 48, barcelona: 32, pisa: 24, alpine_village: 60, observatory: 28, station: 40, greek: 36,
      lighthouse: 28, castle_w: 40, castle_e: 40, italy: 32, beaches: 24 }[key] || 32;
    let x = p[0], y = p[1] + south;
    
    if (game && game.freeSpot) {
      const s = game.freeSpot(x, y);
      if (s) { x = s[0]; y = s[1]; }
    }
    if (game && game.go) game.go(x, y);
    const P = game && game.P;
    if (P) { P.dir = 0; P.car = null; P.ride = null; P.mount = null; P.train = false; }
    return [x, y];
  }

  function bindFerry(c) { if (c) ferryCar = c; }

  function ferryCarRef() {
    if (ferryCar) return ferryCar;
    const cars = window.E2Game && window.E2Game.cars;
    if (!cars) return null;
    ferryCar = cars.find(c => c.name === 'Euroville Ferry') || null;
    return ferryCar;
  }

  function pathLen(pts) {
    let d = 0;
    for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return d;
  }

  function alongPath(pts, u) {
    const total = pathLen(pts), tgt = Math.max(0, Math.min(1, u)) * total;
    let d = 0;
    for (let i = 1; i < pts.length; i++) {
      const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (d + seg >= tgt || i === pts.length - 1) {
        const t = seg ? (tgt - d) / seg : 1;
        const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t;
        const y = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t;
        const ix = pts[i][0] - pts[i - 1][0], iy = pts[i][1] - pts[i - 1][1], L = Math.hypot(ix, iy) || 1;
        return { x, y, ix: ix / L, iy: iy / L };
      }
      d += seg;
    }
    const last = pts[pts.length - 1], prev = pts[pts.length - 2] || last;
    const ix = last[0] - prev[0], iy = last[1] - prev[1], L = Math.hypot(ix, iy) || 1;
    return { x: last[0], y: last[1], ix: ix / L, iy: iy / L };
  }

  function headingDir(ix, iy) {
    return Math.abs(ix) >= Math.abs(iy) ? (ix < 0 ? 1 : 2) : (iy < 0 ? 3 : 0);
  }

  function ferryActive() { return !!(ferryRide && ferryRide.on); }

  /* Boarding is allowed from the pier (any side / either end), the ticket sign, or the boat hull. */
  function ferryHit(d, x, y) {
    const [px, py, pw, ph] = d.pier;
    if (x >= px - 24 && x <= px + pw + 24 && y >= py - 28 && y <= py + ph + 28) return true;
    if (Math.hypot(x - (d.sign[0] + 16), y - (d.sign[1] + 13)) < 52) return true;
    if (Math.abs(x - d.moor[0]) < 96 && Math.abs(y - d.moor[1]) < 44) return true;
    return false;
  }
  function ferryBoardAt(x, y) {
    if (ferryHit(FERRY_E2, x, y)) return { snd: 'ferry_to_euro', label: 'Take the ferry', what: 'to Euroville', lines: ['The Euroville ferry is free. All aboard — it is a short crossing.'], li: 0, room: null, name: 'me' };
    if (ferryHit(FERRY_EURO, x, y)) return { snd: 'ferry_to_e2', label: 'Take the ferry', what: 'to E2', lines: ['The E2 ferry is free. A short sail back to the island.'], li: 0, room: null, name: 'me' };
    return null;
  }
  function ferryNoSwim(x, y) {
    const zone = d => {
      const [px, py, pw, ph] = d.pier;
      const minX = Math.min(px - 28, d.moor[0] - 100);
      const maxX = Math.max(px + pw + 28, d.moor[0] + 100);
      const minY = Math.min(py - 36, d.moor[1] - 50);
      const maxY = Math.max(py + ph + 36, d.moor[1] + 50);
      return x >= minX && x <= maxX && y >= minY && y <= maxY;
    };
    return zone(FERRY_E2) || zone(FERRY_EURO);
  }
  function startFerry(dest) {
    const game = window.E2Game, P = game && game.P;
    if (!P || (game.room && game.room())) return;
    if (ferryActive()) return;
    const c = ferryCarRef();
    if (!c) return;
    if (c.remote) { if (game.banner) game.banner('The ferry is already crossing', 'Please wait a moment', 1800); return; }
    const toEuro = dest !== 'e2';
    const path = toEuro ? FERRY_PATH.slice() : FERRY_PATH.slice().reverse();
    const start = path[0];
    if (P.car && P.car !== c) { P.car.v = 0; P.car = null; }
    P.ride = null; P.mount = null; P.train = false;
    c.scripted = true;
    c.x = start[0]; c.y = start[1]; c.v = 0; c.t = Date.now();
    const first = alongPath(path, 0.02);
    c.ix = first.ix; c.iy = first.iy; c.dir = headingDir(first.ix, first.iy);
    P.car = c; P.x = c.x; P.y = c.y; P.dir = c.dir; P.mv = false;
    ferryRide = { on: true, t: 0, dur: FERRY_DUR, path, dest: toEuro ? 'euro' : 'e2' };
    if (game.banner) game.banner(toEuro ? 'Sailing to Euroville' : 'Sailing to E2', 'Press E to skip the crossing', 2600);
    try { if (window.sfx && sfx.car) sfx.car(); } catch (e) {}
  }

  function ferryFinish() {
    if (!ferryRide || !ferryRide.on) return;
    const dest = ferryRide.dest === 'e2' ? FERRY_E2 : FERRY_EURO;
    const game = window.E2Game, P = game && game.P, c = ferryCarRef();
    ferryRide.on = false;
    if (c) { c.x = dest.moor[0]; c.y = dest.moor[1]; c.dir = dest.dir; c.v = 0; c.ix = 0; c.iy = 0; c.t = Date.now(); }
    if (P) {
      if (P.car === c) P.car = null;
      P.ride = null;
      P.x = dest.stand[0]; P.y = dest.stand[1];
      P.dir = dest === FERRY_E2 ? 1 : 2; /* face inland: E2 west toward land, Euro east toward London */
      P.mv = false;
    }
    ferryRide = null;
    if (game && game.banner) game.banner(dest === FERRY_EURO ? 'Euroville Harbour' : 'E2 Ferry Dock', 'You have arrived. The ferry is free anytime.', 2400);
    try { if (window.sfx && sfx.out) sfx.out(); } catch (e) {}
  }

  function ferrySkip() { if (ferryActive()) ferryFinish(); }

  function ferryTick(dt) {
    if (!ferryActive()) return;
    const c = ferryCarRef(), game = window.E2Game, P = game && game.P;
    if (!c || !P) { ferryFinish(); return; }
    ferryRide.t += dt;
    const u = Math.min(1, ferryRide.t / ferryRide.dur);
    const p = alongPath(ferryRide.path, u);
    c.x = p.x; c.y = p.y; c.ix = p.ix; c.iy = p.iy;
    c.dir = headingDir(p.ix, p.iy);
    c.v = 580; c.t = Date.now();
    P.x = c.x; P.y = c.y; P.dir = c.dir; P.mv = false; P.car = c;
    if (u >= 1) ferryFinish();
  }

  function drawRail(g, cam, vw, vh) {
    const pts = LOOP.map(k => Z[k]);
    if (!pts.length) return;
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    for (const p of pts) { if (p[0] < minX) minX = p[0]; if (p[1] < minY) minY = p[1]; if (p[0] > maxX) maxX = p[0]; if (p[1] > maxY) maxY = p[1]; }
    if (maxX < cam.x - 40 || minX > cam.x + vw + 40 || maxY < cam.y - 40 || minY > cam.y + vh + 40) return;
    g.save();
    g.strokeStyle = '#6a5a48'; g.lineWidth = 5; g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(pts[0][0] - cam.x, pts[0][1] - cam.y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] - cam.x, pts[i][1] - cam.y);
    g.stroke();
    g.strokeStyle = '#c8b48a'; g.lineWidth = 2;
    g.setLineDash([6, 8]); g.stroke(); g.setLineDash([]);
    g.restore();
  }

  function drawClouds(g, cam, vw, vh, clock) {
    const [ax, ay] = GATE, [bx, by] = Z.station;
    for (let i = 1; i <= 8; i++) {
      const t = i / 9;
      const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      if (x < cam.x - 20 || y < cam.y - 20 || x > cam.x + vw + 20 || y > cam.y + vh + 20) continue;
      const bob = Math.sin(clock * 1.4 + i * 0.7) * 3;
      const spr = window.E2Art && E2Art.prop('euroCloud', 0);
      if (spr) g.drawImage(spr, x - 14 - cam.x, y - 8 - cam.y + bob);
    }
  }

  function drawAurora(g, cam, vw, vh, clock, night) {
    if (!night) return;
    const [ox, oy] = Z.observatory;
    if (cam.x > ox + 400 || cam.x + vw < ox - 400 || cam.y > oy + 300 || cam.y + vh < oy - 200) return;
    g.save();
    g.globalAlpha = 0.22 + Math.sin(clock * 0.7) * 0.06;
    const grd = g.createLinearGradient(ox - 200 - cam.x, oy - 180 - cam.y, ox + 200 - cam.x, oy - 20 - cam.y);
    grd.addColorStop(0, 'rgba(80,255,170,0)');
    grd.addColorStop(0.4, 'rgba(80,255,170,1)');
    grd.addColorStop(0.7, 'rgba(180,120,255,1)');
    grd.addColorStop(1, 'rgba(180,120,255,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(ox - 220 - cam.x, oy - 10 - cam.y);
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const x = ox - 220 + 440 * t - cam.x;
      const y = oy - 160 - Math.sin(t * 3.1 + clock * 0.8) * 28 - cam.y;
      g.lineTo(x, y);
    }
    g.lineTo(ox + 220 - cam.x, oy - 10 - cam.y);
    g.closePath();
    g.fill();
    g.restore();
  }

  function drawJet(g, cam, vw, vh, clock) {
    const [gx, gy] = Z.geneva;
    if (gx < cam.x - 30 || gy < cam.y - 80 || gx > cam.x + vw + 30 || gy > cam.y + vh + 30) return;
    const h = 54 + Math.sin(clock * 3) * 4;
    g.save();
    g.globalAlpha = 0.75;
    g.fillStyle = '#d8f0ff';
    g.beginPath();
    g.moveTo(gx - 3 - cam.x, gy - cam.y);
    g.lineTo(gx - cam.x, gy - h - cam.y);
    g.lineTo(gx + 3 - cam.x, gy - cam.y);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(200,230,255,0.5)';
    g.beginPath(); g.arc(gx - cam.x, gy - h - cam.y, 8 + Math.sin(clock * 5), 0, 6.3); g.fill();
    g.restore();
  }

  function draw(g, cam, vw, vh, clock, night) {
    drawClouds(g, cam, vw, vh, clock);
    drawRail(g, cam, vw, vh);
    drawJet(g, cam, vw, vh, clock);
    drawAurora(g, cam, vw, vh, clock, night);
  }

  if (window.E2World) install();

  return { TX0, TY0, TW, TH, X0, Y0, Z, GATE, LOOP, inEuro, goto, draw, drawRail, drawClouds, drawAurora, drawJet, install, FLIGHT,
    FERRY_E2, FERRY_EURO, FERRY_PATH, bindFerry, startFerry, ferryTick, ferrySkip, ferryActive, ferryBoardAt, ferryNoSwim };
})();
