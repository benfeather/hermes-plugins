# PROTOTYPE: secondary-motion solver

Throwaway, never merged (#52, judged in #53). It asks one thing: for calm motion in a browser, does side-linked
bone cloth read better than the plugin's tuned springs?

## Run it

```sh
plugins/companions/prototype/solver/start.sh
```

Then open the URL it prints, <http://127.0.0.1:19250/?variant=A>. It needs Bun, and Ben's models at
`/Users/ben/Developer/hermes-plugins/assets/kokorai/models` (`MODELS=` changes that, `PORT=` the port). The server
reads the models from there and listens on this machine only. No model is in this branch.

- **← →** flip the variant. The model, clip, camera and wind stay, and the choice is kept in `?variant=`.
- **Drag** to orbit up to a side view, **scroll** to zoom.
- The wind slider goes from 0 to ×2. ×1 is the plugin's own breeze.

## The variants

- **A, tuned springs**: the plugin's module from #40, imported unchanged. Every chain moves on its own.
- **B, side-linked bone cloth**: the same chains in `smooth-physics` 0.1.0, at 120 steps a second. Skirt chains are
  linked in a ring and back-hair chains side to side, and whole segments collide with capsules fitted to the body.
- **C, the lost set-up restored**: left out. The lost settings kokorai's notes record belong to outfits that are not in
  `nanase-noir-figure.vrm`.

Breast springs stay on the plugin's module in both. B's wind and stiffness were set by measurement so that both
variants swing about as far under the same slider. They were not tuned by eye.

## What to look at

| Model | Chains | Links in A | Links in B | What B links |
| --- | --- | --- | --- | --- |
| `model-3-demon` | 39 | 101 | 217 | **Skirt**: 12 chains, two layers of 6 |
| `artifact-0031-00000000-0032` | 30 | 93 | 302 | **Skirt**: 18 chains, three layers of 6. Back hair: 4 |
| `nanase-noir-figure` | 77 | 209 | 422 | Back hair, in 6 sheets. No skirt |
| `model-3-figure` | 13 | 35 | 35 | Nothing: no skirt or back hair, so B only changes the solver |

VRoid rigs each skirt layer as six chains in the same six places, so each layer is its own ring. Layers do not collide
with each other. The other six `artifact-*` models all have a skirt too (one to four rings of 6). They load and run in both variants, but were not measured.

The clips are the plugin's five calm ones. None is a turn, so use `yes` and `no` as the head movements.

## Measured

Headless Chrome with WebGPU on Ben's Mac, 1280×900 at pixel ratio 2, `idle`, wind ×1, mean of 120 frames, in ms:

| Model | Variant | CPU (95th percentile) | of it hair and cloth | GPU |
| --- | --- | --- | --- | --- |
| `nanase-noir-figure` | A | 5.7 (13.5) | 2.9 | 4.3 |
| | B | 4.8 (9.5) | 3.4 | 4.1 |
| `model-3-figure` | A | 1.3 (3.4) | 0.3 | 4.2 |
| | B | 3.2 (4.8) | 1.4 | 4.3 |
| `model-3-demon` | A | 5.8 (6.0) | 1.2 | 4.1 |
| | B | 7.0 (11.1) | 3.7 | 4.7 |
| `artifact-0031-00000000-0032` | A | 1.9 (3.8) | 0.7 | 3.3 |
| | B | 2.9 (5.5) | 1.8 | 3.8 |

A 60-a-second frame has 16.7 ms. Headless Chrome itself drew only 16 to 29 frames a second, whatever the work was, so
**the display rate on a real screen is not measured**: the readout's `frame` line shows it. Clips kept ×1.00 speed.

With the body held still and the wind stopped, hair and skirt tips slow below 0.1 cm/s in about 3 s in A and 5 to 6 s
in B, and move again when the wind returns.

`probe.sh <model.vrm>...` measures tip speed, travel, jitter and depth in the body. `live.sh <model.vrm>...` measures
frame times and drives the wind slider. `settle.js` is run in the page by hand. All need the page running, and `agent-browser`.

## Found on the way

- `smooth-physics` grows an `align: 'start'` capsule down its axis, away from where its README suggests: `reverse: true`.
- three-vrm turns `matrixAutoUpdate` off on spring bones, so another solver's result never shows until it is back on.
- three.js r188 replaced `trackTimestamp` and `resolveTimestampsAsync` with `GPUTimer`.
