# Rock Island Reef

![Two clownfish over the pale green tentacles of an anemone, with brain corals and sea fans behind them](media/clownfish.jpg)

A dive on an invented tropical reef, made with [Daedala](https://github.com/metavert-io/daedala) and shown live in three.js WebGPU. Limestone islands are cut under at the waterline by the tide, with jungle spilling down their sides, over a turquoise lagoon; below are a reef of spurs and grooves in sunlight, a wall dropping into blue, and a corner where the current runs. Daedala grows the reef and its life beforehand; the water, the light, the current and the animals are simulated live in the page.

https://github.com/user-attachments/assets/48fb56f4-c0d0-49bf-a254-091b74841f29

**Take the dive** is a directed tour of about two and a half minutes, with captions: from dawn above the islands, through the surface, to a hold 45 cm from an anemone and its clownfish, down a groove, under an arch, along the wall to the corner and up into the golden hour. **Swim on your own** starts by the anemones, and the free camera flies anywhere, above or below the water. Time of day runs from dawn to night, when a torch comes on, and sliders set the current and the visibility.

## What is simulated

Grown in the bake:

| What | How |
|---|---|
| The reef: spurs and sand-floored grooves 2 to 5 m deep, terraced steps to the flat, coral heads in rings of sand, the lagoon's slope; heads undercut into mushrooms and arches over the grooves; a wall down to 90 m with buttresses, gullies and overhangs | One height function (`heightfield`, `fieldwrangle`), and `generate` for the rock a height field cannot fold |
| The islands, each its own mushroom with a lumpy top and a deep tidal notch under a sharp lip | Surfaces of revolution from `generate` |
| How far every point is from the rock, which the fish, the current, the seagrass and the camera keep out of | `sdf` |
| Every colony, sponge, clam, anemone, fan, sea star and urchin standing on the bottom, neither floating nor buried, crowded ones made smaller, moved or left out; the scene's check counts overlaps | `settle` |
| Staghorn, bushy and table corals, fans held across the current, whips | `coral`, swept into tubes by `sweep` |
| Brain corals' grooves, sponges' pores and worm patterns | Reaction and diffusion with `pattern` |
| The gorgonians' polyps on fans, whips and soft corals | `polyps` |
| The jungle on the islands: broadleaf trees, figs and snags | `colonize` and `treeskeleton` |
| The dive's camera path, kept off the reef and even in speed; the big animals' routes, cleared for their whole bodies against the rock | `daedala/solvers/path` and the distance field |

Live in the page:

| What | How |
|---|---|
| The sea from above, and from below: Snell's window and the reef mirrored in the surface | `daedala/solvers/ocean` |
| What the water does to light: reds lost first, visibility, the water's own colour at each depth, light shafts | `daedala/solvers/medium` |
| The bright net the waves throw on the bottom, at any depth | `daedala/solvers/caustics` |
| The current over the wall and round the corner: faster where squeezed, eddies behind heads, slower near the bottom | The smoke solver in water mode (`daedala/solvers/smoke`); it carries the fish, the snow and the bubbles and bends the seagrass |
| Tens of thousands of fish keeping apart, steering round rock and splitting round the sharks; jacks milling in one tall column bent by the current | `daedala/solvers/boids`, the nearest fish drawn finer each frame (`daedala/nodes/fish`) |
| Sharks, a manta, a turtle, a grouper, a trevally, a barracuda, a moray, an eagle ray, comb jellies, sea stars | Bodies from `creature` presets, moved by its swim node (`daedala/solvers/creature`) |
| Anemones of 800 tentacles parting round the clownfish; seagrass swaying with the surge | `daedala/solvers/strands` |
| The diver's bubbles swelling as they rise and popping at the surface; marine snow | `daedala/solvers/particles` |
| The reef's 25,000 colonies | Meshes near the camera, impostors beyond about 12 m (`daedala/nodes/impostor`) |
| Water in 3D slapping into the islands' notch (experimental) | `daedala/solvers/liquid` at sea, with `liquid-ocean`, `liquid-surface` and `liquid-whitewater` |

## Daedala features used

- **Ops in its scenes:** `heightfield`, `fieldwrangle`, `generate`, `sdf`, `settle`, `coral`, `polyps`, `pattern`, `sweep`, `colonize`, `treeskeleton`, `sample`, `wrangle`, `transform`, `normal`, `merge`, `assert`.
- **Live in the page:** `daedala/solvers/ocean`, `daedala/solvers/medium`, `daedala/solvers/caustics`, `daedala/solvers/smoke`, `daedala/solvers/boids`, `daedala/solvers/creature`, `daedala/solvers/strands`, `daedala/solvers/particles`, `daedala/solvers/sdf`, `daedala/solvers/liquid`, `daedala/solvers/liquid-ocean`, `daedala/solvers/liquid-surface`, `daedala/solvers/liquid-whitewater`.
- **Page nodes:** `daedala/nodes/fish`, `daedala/nodes/impostor`, `daedala/nodes/trees`.
- **Bakes:** the reef and its life (`bake.mjs`), the dive's path (`daedala/solvers/path`) and the animals' routes, each a bake in `daedala.json`.

## Pictures

![Limestone islands at dawn with jungle over their tops, each cut under at the waterline by a notch, above a clear lagoon](media/islands.jpg)

The islands at dawn, where the dive starts.

![The reef flat in sunlight: brain corals, sponges, fans and branching corals on pale rock, a sand-floored groove, and a coral head beyond](media/reef-flat.jpg)

The reef flat, every colony placed by `settle`.

![A tall column of silver jacks milling in open blue water at the reef's corner](media/jacks.jpg)

The jacks' column at the corner.

## Run it

Requirements:

- Node 22.18 or newer;
- a GPU with WebGPU, for the bakes in Node and for the page (Chrome or Edge 113+, Safari 26+);
- ImageMagick (`magick`) and `unzip`, for the textures.

```sh
npm install                       # Daedala comes from github:metavert-io/daedala
npm run assets                    # six CC0 textures from ambientCG into web/public/textures (git-ignored)
npm run daedala -- project trust  # Daedala runs a project's scenes and bakes only once you trust it
npm run bake                      # grow the reef, the islands, the jungle and the reef's life: web/public/data
npm run bake -- tour              # the dive's camera path, kept clear of what the bake grew
npm run bake -- routes            # the big animals' routes, cleared for their whole bodies
npm run dev                       # http://127.0.0.1:5173
```

- `npm run assets` downloads about 350 MB of texture archives (kept in `assets-src/`) and packs 17 MB.
- `npm run bake` takes about two minutes and writes 67 MB to `web/public/data`. The tour and routes bakes run on the CPU
  and write 0.3 MB and 0.1 MB; they took about 5 and 18 minutes here (15 and 48 on a heavily loaded machine), so expect
  them to be the slow part. Daedala's cache (`.daedala/`, about 90 MB) makes later bakes faster.
- `npm test` runs the scenes' checks, then `tools/formations.mjs` (every rock formation meets the bottom),
  `tools/tourcheck.mjs` (the dive's camera stays out of the rock and the sand) and `tools/animalroutes.mjs --check` (no
  point of any big animal inside rock). `npm run build` builds the page into `web/dist`.
- To work against a Daedala checkout instead of the installed copy, set `DAEDALA_DIR=/path/to/daedala` for any of these.

In the page:

- **Take the dive:** a directed tour of about two and a half minutes with captions: from dawn above the islands, through
  the surface, to a hold 45 cm from an anemone and its clownfish, past tube worms, down a groove and under an arch, along
  the wall to the corner (a column of jacks, the sharks, a manta overhead) and up into the golden hour.
- **Swim on your own:** start by the anemones.
- Flying: W, A, S, D to move, Q and E down and up, Shift faster, drag or click to look (Esc frees the mouse). Any of those
  keys takes over from the tour.
- The panel: time of day (dawn, noon, golden, dusk, night), the current, the visibility, the torch (T: off, white, blue;
  at night corals fluoresce under the blue and the water's plankton flares where things move) and the sound (M).
- Address options: `?tour` (start the dive straight away), `?shot` (no overlay), `?cam=x,y,z,tx,ty,tz` (a camera),
  `?hour=0..24`, `?notch` (the experimental 3D water in the notch), `?scale=1` (fixed resolution), and for measuring
  `?gputime`, `?noshadow`, `?halfshafts`, `?handoff` (impostors tinted magenta), `?nofish`, `?nolife`, `?noshafts`,
  `?noao`, `?nopolyps`.

Tools: in Node, `tools/tourpath.mjs` (also plots the path's accelerations to an SVG), `tools/tourcheck.mjs`,
`tools/animalroutes.mjs`, `tools/formations.mjs`, `tools/overlaps.mjs` (organisms passing through each other),
`tools/rock.mjs` (the rock and the bottom as drawn) and `tools/datahash.mjs` (a hash of every file the bakes write); in
headless Chromium against the dev server, `tools/shot.mjs`, `tools/multi.mjs` (several views in one page),
`tools/views.mjs`, `tools/tourshots.mjs` (the dive at given seconds), `tools/closeups.mjs`, `tools/animalshots.mjs`,
`tools/burst.mjs`, `tools/nightmove.mjs`, `tools/jellyshot.mjs`, `tools/perf.mjs` (frame rate with parts switched off),
`tools/diverecord.mjs` (the camera's acceleration frame by frame), `tools/swimtest.mjs`, `tools/slidetest.mjs`,
`tools/audiotest.mjs`, `tools/seq.mjs` and `tools/ready.mjs`. The browser tools need `npx playwright install chromium`
once.

## Credits

Six photo-scanned materials from [ambientCG](https://ambientcg.com), CC0 1.0 (public domain), downloaded by
`npm run assets` and listed in `CREDITS.md`. Everything else is made here: the reef, the islands, the jungle, the
creatures and their colours are grown by Daedala or drawn by the page's shaders, and the sound is synthesised live with
Web Audio.

## Licence

MIT, Copyright (c) 2026 Metavert LLC: see `LICENSE`.

Made with Daedala and Claude Code.
