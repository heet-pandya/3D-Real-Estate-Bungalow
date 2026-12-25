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
| Opening film: camera path and length | `src/film.js` |
| Order and wording of the chapters | `index.html` |
| Furniture, cars and other props | `src/three/furniture.js` |
| Which ready-made models are used | `src/three/models.js` and `tools/shrink-models.py` |
| Vaastu rules | `src/core/vaastu.js` |
| Page colours and fonts | top of `src/styles.css` |
| Surface materials and skies | `tools/shrink-surfaces.py`, `src/three/materials.js`, `src/three/sky.js` |

Every home is drawn from its plan data. Change a room's corners in `homes.js` and the 3D model, the plan drawings, the sizes, the walking routes and the Vaastu list all follow. `npm test` then tells you if a room became unreachable or a door no longer fits its wall.

Each home has an east and a south plan. North is the mirror image of east, and west is the mirror image of south.

`npm run textures` needs `puppeteer-core` and Chrome or Edge (set `BROWSER` to its path).

`public/homes/` holds three screenshots per home: the card picture, and a wide and a tall picture that stand in while the 3D model loads. Retake them after changing how a home looks, or the stand-in will not match the model.

## The opening film

The home page opens with an eleven-second drone shot of the chosen home. It is not filmed live in the visitor's browser: `tools/film.mjs` draws it frame by frame from the same 3D scene at full quality and saves it as a video, so it plays smoothly on any device and covers the time the 3D model needs to load. Its last frame is exactly the view the page then shows live.

    node tools/film.mjs garden wide     # 1600 x 900, for landscape windows
    node tools/film.mjs garden tall     # 720 x 1280, for phones held upright

Each run needs the dev server (or `SITE=` another address), `puppeteer-core`, Chrome or Edge (`BROWSER`) and ffmpeg (`FFMPEG`). It takes about four minutes and writes three files into `public/homes/`: the film, its first frame, and its last frame (the still shown while the model loads).

- The camera path is in `src/film.js`. Things that move during the film (train, cars, birds) are in `src/three/site.js`.
- Re-render a home's films after changing how it or its surroundings look, or the film will not match the live page.
- A film plays once per home per browser session. Add `?film=off` to the address to skip it.

## The scroll story as pre-drawn frames

Scrolling through the story (home page to the walk in through the front door) does not draw 3D live. `tools/reel.mjs` draws every moment once, at full quality, and the page plays those frames as you scroll, so the story is equally sharp and smooth on a phone and on a laptop. When the scrolling stops, the live 3D draws the same view at the screen's full sharpness and takes over; it also takes over at every interactive section.

    node tools/reel.mjs garden wide     # 1280 x 720 frames, for landscape windows
    node tools/reel.mjs garden tall     # 720 x 1280 frames, for phones held upright

- Each run takes about four minutes and writes `public/reel/<home>-<shape>.json` plus one `.bin` of frames per stretch of the story (about 20 MB wide, less tall). The page fetches them one stretch at a time, in story order, and keeps only the current home's frames. Visitors whose browser is set to save data get the live drawing instead.
- The frames are drawn for the east facing, the first finish and morning light. With any other choice the page draws the story live, as it does when a home has no frames.
- Re-render a home's frames, like its films, after changing how it looks or what the chapters show. Add `?reel=off` to the address to see the story drawn live.

## Path-traced pictures (proof stage)

The site draws the way a game does. `tools/export.mjs` and `tools/trace.py` hand a home to Blender's path tracer instead, where light bounces, glass really reflects and the lawn is made of blades. The home, the camera and the materials come from the site's own code, so the picture still matches the plan.

    node tools/export.mjs garden elevation                      # writes assets-src/export/garden-elevation.{glb,json,png}
    blender -b --factory-startup -P tools/trace.py -- assets-src/export/garden-elevation.json out.png --turn 38 --lift 30

- Blender 5.2.6 is unpacked at `render-tools\blender` in your user folder (outside the project; nothing was installed into Windows). It renders on the NVIDIA chip.
- Measured on this laptop: about 70 seconds for a 1920 x 1080 frame at 160 samples, once the scene is loaded.
- Trees, hedges and planting beds are swapped for scanned plants from Poly Haven (CC0), on the spots where the site plants them. `python -I tools/fetch-nature.py` downloads the 14 models (384 MB) into `assets-src/nature`, which is not part of the site. `--cards` keeps the site's own leaf cards instead. `--carx` and `--benchx` park a covered car and a bench at that distance along the street; from the front they hide the home, so they are off by default.
- `--turn` and `--lift` move the sun, in degrees. `--samples`, `--scale`, `--grass` (tufts per square foot), `--exposure` and `--haze` tune the rest.
- Films and walks: `node tools/export.mjs garden film` (or `enter`) writes every frame's camera, sun, lamps and door; `trace.py` then renders one picture per frame into a folder and skips frames already there, so an interrupted run carries on. `python tools/pack-traced.py film garden wide <folder>` (or `enter`) writes the site's files with `-traced` in their names and lists them in `src/traced.json`; the site then plays them, and rests on the film's last frame at the top of the home page.
- Two comparisons so far, in `docs/proof`: the front (`garden-front-compare.jpg`, 70 seconds at 160 samples) and the living room (`garden-living-compare.jpg`, about 4 minutes at 320 samples, with `--exposure 3.0 --lamps 5 --turn 55 --lift 16`). Rooms need more samples than outdoor views. Nothing on the site uses these pictures yet.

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
