# E2 World 2D — Euroville 2 (mega map test)

This repo is a copy of the Euroville beta where the old Euroville island has been replaced by a new island laid out exactly like the reference picture (`ref/euroville-ref.png`), built from real game parts: `tools/gen_euro5.py` traces the ground into game tiles in `map.json` (sea, lake, canals, sand, paths, grass, rock and snow) with field decals (tulips, lavender, wheat, snow, vineyards, paved squares), pine, round, cypress and olive trees, town props (fountains, street lamps, benches, hedges, flower beds) and a decorative railway, finds every building in the picture, and redraws each one as E2-style pixel art: `tools/euro_draw5.py` draws the houses (storeys, hip, gable, mansard and stepped roofs, dormers, chimneys, shutters, flower boxes, wrought-iron balconies, shop fronts with awnings, brick, stucco, stone and timber walls, towers and clocks on town halls and churches) and `tools/euro_draw.py` the landmarks (Eiffel Tower, Colosseum, Pantheon, Sagrada Familia, Leaning Tower, two castles, Greek temples, windmills, observatory, lighthouse, station, Alps tunnel, triumphal gate, plus Paris, Italian, Venetian, Alpine, Greek, lake-town, Dutch and half-timbered houses). The sprites go into `euro-landmarks-0.webp` and `euro-houses-0.webp`; `euro-fill.js` places each one at its spot with a solid base, so you bump into it and can walk behind it. Landmark doors still open their rooms. `tools/euro3_minimap.py` pastes a headless overview into the in-game map picture. The E2 island, its train, the E2 Marina, fishing and missions are unchanged. Test build: https://e2world-euroville2-test.harshcool.workers.dev/ (`?at=euroville`).

A top-down pixel world you can run by opening `index.html`, or by pointing any static host at this folder.

**Live test build:** https://e2world-v067-test.harshcool.workers.dev/

## What's new

- **Euroville island + ferry** — a continent-scale second island, with a skippable water-only ferry between the E2 east cape and London harbour
- **Landmark interiors** — enterable rooms for the major Euroville monuments
- **Euroville outfits** — new clothes in the shared catalog / wardrobe
- **Ski game** — a simple SkiFree-style downhill run in the Alps (trees, rocks, flags, score + best, optional yeti)
- **Sailable sailboats** — board wooden sailboats with E, sail on water only, hop out near shore with E
- **E2 lookout** — an enterable lookout tower at Peaceful Lookout with a panorama of the whole E2 island
- **Mission Board on the wall** — large board on the left wall of the Welcome Center
- **Missions list** — a new Missions row in the player menu (tap your avatar) lists every mission, what to do, and which ones you've done; big missions still start at the Mission Board
- **Dock Fishing** — a mini mission at the E2 Marina pier: cast, wait for the **!**, reel in, catch 5 fish. The fishing mechanic, fish, sounds and Barnaby the fisherman are ported from E2 Marina 2D
- **E2 Marina rebuilt** — a proper harbour laid out after E2 Marina 2D, drawn in this game's own art: plank boardwalk, cobble harbour square with the fish shop and market stalls, an "E2 MARINA" sign over the fishing pier, two finger piers with the sailboats and speedboats moored between them, nets and a fish rack on the beach, and the marina crew (Harbor Keeper Clara, Captain Rook, Little Explorer Pip)
- **Feedback fixes** — Farm Helper no longer auto-unlocks; gold coin in toasts; clothes picker says “Select Mens/Womens Clothes”; simplified wardrobe (Hats + Shades)

## Handy shortcuts

Add these to the live URL (or your local `index.html`) as `?at=…`:

| Shortcut | Goes to |
| --- | --- |
| `?at=ski` | Alps ski hut, then opens the ski game |
| `?at=e2-lookout` | E2 Lookout Deck |
| `?at=ferry-e2` | E2 ferry dock (east cape) |
| `?at=ferry-euro` | Euroville ferry dock (London harbour) |
| `?at=euroville` | Euroville station |
| `?at=paris` | Paris / Eiffel Tower |
| `?at=london` | London |
| `?at=rome` | Rome |
| `?at=alps` | Alpine Village |
| `?at=eiffel-top` | Eiffel Tower Deck |
| `?at=missions` | Welcome Center Mission Board |
| `?at=marina` | Under the E2 Marina sign, looking down the fishing pier |
| `?at=fishing` | End of the E2 Marina pier (Dock Fishing) |
| `?at=farm` | E2 Farm |

## Run it locally

No build step. Serve this folder over HTTP (opening the file directly can block some assets):

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080/
