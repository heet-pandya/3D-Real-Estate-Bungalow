# 3D bungalow website: design (approved 24 Dec 2026)

**Why:** help sell bungalows by letting buyers watch a home go from floor plan to finished
elevation, and check layout, walls, Vaastu, facing and interiors for themselves.

**Goals**
- One continuous scroll: finished house, plan, foundation and walls, first floor, elevation, exploded view.
- Explore: orbit, switch floors, click a room for its size.
- Facing: North, East, South, West, each a genuinely re-planned layout.
- Vaastu: direction grid and checklist that shows compromises as well as strengths.
- Walls: layer-by-layer wall and a structural-frame view.
- Interiors: main rooms, three finish styles, time of day.
- Enquiry form. Works on phones with lighter graphics.

**Sample home:** two-storey 4BHK, 40 x 50 ft footprint on a 50 x 80 ft plot, placeholder brand.

**Must not:** invent prices, reviews, RERA numbers or contact details; claim Vaastu or
structural certification; pretend an enquiry was sent when no contact is configured.

**Approaches**
1. Real-time 3D from one plan dataset (chosen): plan, 3D, Vaastu and sizes can never disagree.
2. AI or pre-rendered video scrubbed by scroll: attractive, but cannot change facing or finishes, and rooms may not match the plan.
3. Purchased house model: quick realism, but only one layout and licensing to manage.

**Builder's calls:** Vite, Three.js, no UI framework. All geometry and textures are generated
in code, so there are no third-party model licences. Higgsfield clips can be added later.

## Revision, 24 December 2026 (second round)

Requested after the first review: smoother scrolling and exploring, an eye-level walk through every room and floor, several kinds of bungalow for a gated community, and a stronger visual style.

- **Collection:** five homes in `src/data/homes.js` (garden, sea, celebrity with three floors, courtyard farmhouse on one floor, European manor with garage). Each has its own plan, materials, roof, surroundings and page colours.
- **Walk:** `src/core/nav.js` builds a half-foot walking grid per floor from the same plan data, and `src/three/walk.js` moves the visitor along shortest paths, through doors and up the stairs.
- **Smoothness:** textures are saved images, not drawn at load. Homes build in small slices. The canvas keeps one size, and only the moving picture's internal size changes to hold the frame rate. At rest, ten refined passes add up into a sharp still. All shaders are prepared behind the loading screen.
- **Style:** Rozha One headings over Hind, flat colour blocks, one dark ground and one accent per home.

## Revision, 24 December 2026 (third round)

Requested: south and west facings for the four newer homes, better props, shorter loading, and surroundings inspired by a metropolitan city.

- **Facings:** a south plan for each of the four homes in `src/data/homes.js`; west mirrors it. The same tests cover all twenty home and facing pairs.
- **Loading:** a saved picture of the chosen home shows at once and the page can be scrolled while the model loads. Shader programs are started together for the render target they draw into, then one sample of each material is drawn off-screen, those in view first. Other homes are built in the background while the visitor is not touching the page.
- **Props:** cars are lofted bodies with glass, wheels and lights. Furniture has soft contact shadows on the floor.
- **City:** a skyline of towers with windows that light at dusk, street lamps, parked cars, a zebra crossing at the gate, an elevated metro line with a station and train, and a cable-stayed bridge behind the sea villa. The reference is Mumbai.

## Revision, 24 December 2026 (fourth round)

Thirty CC0 models were downloaded from Poly Haven with the user's approval. Eighteen are used: armchair, lounge chair, ottoman, dining chair, bar stool, two coffee tables, sideboard, potted plant, ceiling fan, diya lantern, brass pot, vase, cushions, terrace table set, and (in the farmhouse and manor only) two classic sofas and a dining table with a cloth. They are drawn as instanced copies with colour maps only, feed the same walking grid and contact shadows as the code furniture, and replace it after loading in the background.
Not used: three plant files that are scattered kits, a 176,000-triangle plant, and pieces that did not suit the rooms.

## Revision, 24 December 2026 (fifth round)

Requested: more realistic homes, graphics at their best, and a cinematic flow led by a show-stopping home page, with the choice of homes moved further down.

- **Opening film:** a drone shot per home, drawn offline from the live scene (`tools/film.mjs`, `src/film.js`) and played as a video. The live camera on the home page is framed to match the film's last frame on any window shape (`cover` in `stage.js`).
- **Motion in the film:** train arriving at the metro station, cars on the road, a flock of birds, drifting clouds, wind in the trees, afternoon turning to dusk with lights coming on. All are functions of one clock; the live page holds the clock at its end.
- **Realism:** colour grade and vignette in the final pass, weathering and shade on outside walls, window sills, door lamps, parapets and water tanks on neighbours, reflective neighbour glass, a district of mid-rise blocks around the community.
- **Flow:** film, then chapters (the land, the plan, walls, upper floor, the finished home, walking in through the front door by scrolling), then the tools, the community, the collection of five homes, and the visit form.

## Revision, 25 December 2026 (sixth round)

Requested: graphics at a clearly more advanced level than a 2016 to 2018 simulation game.

- **Skies:** four photographed skies from Poly Haven (morning, midday, dusk, night) replace the drawn gradient. Each lights the scene and is reflected in glass.
- **Materials:** 21 scanned materials with colour, relief and roughness maps replace the textures drawn in code on walls, stone, timber, floors, roofs, paving, road, grass and sand.
- **Neighbours:** the two homes on each side are full houses built from the same plan data, drawn as instanced copies. Farther ones stay simplified.
- **Planting:** tree crowns are shaded from the inside out; lawns vary in tone.
- **Films:** each frame is drawn with a 4096-pixel shadow map, finer ambient shading and ten moments across an open shutter, which gives motion blur.
- **Fixed:** the time-of-day buttons on the Floors and Interiors panels were swapped after the page reorder.
- **Loading:** measured on the production build, the live model appears in about 2.7 s on a repeat visit and 5 s on a first visit. The 7 to 13 s seen in the fifth round came from the development server.

## Revision, 25 December 2026 (seventh round)

The scroll story is played from pre-drawn frames (`tools/reel.mjs`, `src/ui/reel.js`): 430 frames per home and window shape, packed one file per stretch of the story. The story's camera views no longer depend on window size (`lead()` and `cover` in `main.js` and `stage.js`), so one set of frames fits every screen and the live stage can take over at rest on the same view. While frames play the live stage is paused.
