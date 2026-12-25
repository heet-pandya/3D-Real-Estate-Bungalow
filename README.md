# Bungalow collection in 3D

A website for a gated community of bungalows. Buyers choose one of five homes, watch it being built from its floor plan, walk through every room at eye level, change the plot facing, check Vaastu and look inside the walls.

## Run it

    npm install
    npm run dev        # http://localhost:5173
    npm test           # plan, walking and Vaastu checks
    npm run build      # production files in dist/

## Change it

| What | Where |
| --- | --- |
| Brand, contacts, RERA number | `site.config.js` |
| The five homes: sizes, text, colours, camera | `src/data/homes.js` |
| Garden Bungalow plans for the four facings | `src/data/plans.js` |
| Streets, skyline, metro line, gardens | `src/three/site.js` |
| Opening picture: where the camera stands | `tools/views.json` |
| Order and wording of the chapters | `index.html` |
| Furniture, cars and other props | `src/three/furniture.js` |
| Which ready-made models are used | `src/three/models.js` and `tools/shrink-models.py` |
| Vaastu rules | `src/core/vaastu.js` |
| Page colours and fonts | top of `src/styles.css`, font files in `public/fonts` |
| Surface materials and skies | `tools/shrink-surfaces.py`, `src/three/materials.js`, `src/three/sky.js` |

Every home is drawn from its plan data. Change a room's corners in `homes.js` and the 3D model, the plan drawings, the sizes, the walking routes and the Vaastu list all follow. `npm test` then tells you if a room became unreachable or a door no longer fits its wall.

Each home has an east and a south plan. North is the mirror image of east, and west is the mirror image of south.

`npm run textures` needs `puppeteer-core` and Chrome or Edge (set `BROWSER` to its path).

## How the page works

What a visitor sees is pictures, rendered ahead of time in Blender's path tracer from the same homes the site describes. Light bounces, glass reflects, lawns have blades. Showing them costs a phone or a laptop almost nothing, so the page opens at once and scrolls smoothly. The plan is drawn live, as a line drawing that lies exactly on the floor of the pictures.

"Walk inside" is live 3D, for all five homes: walk with W A S D or by clicking the floor, look around by dragging, pick a room from the map or take the guided tour. The 3D engine (`src/walk.js`, `src/three`) and its models are only downloaded when someone is about to walk in, so the page itself stays light. The opening photograph moves towards the house while the home is prepared, then dissolves into the live view at the same dusk. `tests/walk.test.js` walks from the gate to every room, frame by frame, in every home and facing.

| On the page | Pictures | Rendered by |
| --- | --- | --- |
| Opening: evening falls and the lamps come on | `public/m/<home>/evening-*` | `tools/evening.py` |
| The home built up from its plan, turned by hand, cut open, by facing, for Vaastu | `public/m/<home>/<facing>-<set>-*.bin` | `tools/studio.py` |
| Rooms, one photograph each | `room-*.webp` | `tools/evening.py --rooms --stills` |
| What a wall is made of | `public/m/wall` | `tools/studio.py` |

`src/pictures.json` lists what each home has. A chapter whose pictures are missing steps aside, and a view without a picture shows the plan drawing.

## Making the pictures

    npm run dev                          # the exporters read the homes from the running site
    python tools/render_all.py --list    # what is done, what is left
    python tools/render_all.py           # render what is left, pack each finished set for the page

- It can be stopped and started at any time; finished pictures are kept. Progress is in `assets-src/render.log`.
- It needs Blender 5.2 (`BLENDER`, by default `render-tools/blender/...` in your user folder), a graphics chip Cycles can use, `puppeteer-core` (`PUPPETEER` = path to its entry file) with Chrome or Edge (`BROWSER`), and Python with Pillow, numpy and imageio-ffmpeg.
- After changing how a home looks or its plan, delete that home's folders under `assets-src/export`, `studio`, `evening` and `rooms`, and run it again. `npm test` fails if the pictures on the page were made from other cameras than the page expects.
- Cameras for the model views are in `src/core/shots.js`, shared by the renderer and the page. The viewpoint of each opening is in `tools/views.json`; which rooms are shown is in `tools/rooms.json`.
- The opening is not filmed frame by frame: `evening.py` renders the late sun, the evening sky and three groups of lamps once each, and adds them up in changing amounts. Five renders give a film of any length.
- The scanned trees and plants (14 models, 384 MB, CC0) come from `python -I tools/fetch-nature.py` and are not part of the site.

## Skies and surface materials

The skies are photographs and the walls, floors, roofs and ground are scanned materials, all from [Poly Haven](https://polyhaven.com) under CC0 (free for commercial use, no credit required).

- `python -I tools/fetch-surfaces.py` downloads the originals into `assets-src/` (5 skies and 21 materials, 134 MB) and checks each file against Poly Haven's published checksum.
- `python -I tools/shrink-surfaces.py` writes web-sized copies into `public/sky/` and `public/surf/` (about 9 MB) and `src/three/surfaces.json`. It needs Pillow. Colour corrections for individual scans (the stone, the grass, the deck) are at the top of that script.
- Which material goes on which surface is set in `src/three/materials.js`. Each home's stone, cladding and roof are chosen in its `style` in `src/data/homes.js`.
- Each time of day has its own sky (`src/three/sky.js`). The sky is turned so that its sun stands where the scene's light comes from.

A few simple patterns are still drawn in code (`tools/textures.js`): bathroom tiles, the rug, water, city towers and crop fields.

## Ready-made models

Eighteen furniture and plant models come from [Poly Haven](https://polyhaven.com/models), which publishes its assets as CC0: free for commercial use, no credit required.

- `python -I tools/fetch-models.py` downloads the originals into `assets-src/polyhaven/` (57 MB, 30 models) and checks each file against Poly Haven's published checksum.
- `python -I tools/shrink-models.py` writes web-sized copies into `public/models/` (8.5 MB, the 18 in use). It needs Pillow.

The models load after the first picture, on desktop only. Until then, and on phones, each room shows the simpler furniture drawn in code. To use another model, add its name in both files and call `k.model('name', ...)` where the piece is placed in `furniture.js`.

`assets-src/` is not needed to run or publish the site.

## Before it goes public

- "Aangan" is a placeholder name, and the contact and RERA fields are empty. Until an email or WhatsApp number is set, the enquiry form says that nothing was sent.
- The five homes are sample designs. Replace them with the project's approved drawings.
- Vaastu results follow common guidance and column positions are indicative. Have a Vaastu consultant and a structural engineer confirm them.
- Add `?quality=lite` to the address to see the lighter version phones get, and `?quality=none` to see the page without 3D.
