# shuku 祝

**Confetti torn by hand, that tumbles like paper and flashes like foil. And fireworks,
sparklers, sky lanterns, balloons and soap bubbles to go with it.**

[Live demo and playground](https://hiroki-abe-58.github.io/shuku/) · [日本語](./README.ja.md)

[![shuku demo](./site/public/preview.jpg)](https://hiroki-abe-58.github.io/shuku/)

*shuku* (祝) is the Japanese word for celebration. It is a library of celebrations for the
web. It began with confetti in which every piece is a scrap torn off a sheet by hand: ragged,
a little different from the next, with bare paper showing along the tears. Each has its own
orientation, spin, weight and finish. Pieces glide, stall and flutter on the way down and
catch the light as they turn. Beside the paper there is now light (fireworks that climb,
burst and trail) and air (things that float).

Six of the presets, each recorded from a single call on a black page:

| | |
| :---: | :---: |
| ![Fireworks: shells of foil and glitter](./docs/gifs/fireworks.gif)<br>**Fireworks** `shuku.fireworks()` | ![Cannons: salvos of confetti and streamers from both corners](./docs/gifs/cannons.gif)<br>**Cannons** `shuku.cannons()` |
| ![Shooting stars crossing the sky](./docs/gifs/comets.gif)<br>**Shooting stars** `shuku.comets()` | ![Sky lanterns rising](./docs/gifs/lanterns.gif)<br>**Sky lanterns** `shuku.lanterns()` |
| ![Balloons rising on their strings](./docs/gifs/balloons.gif)<br>**Balloons** `shuku.balloons()` | ![Hanabi: fireworks that climb and burst](./docs/gifs/hanabi.gif)<br>**Hanabi** `shuku.hanabi()` |

- **Torn, not punched.** Scraps and slivers with ragged outlines, cut in fourteen different
  ways, and a margin of bare white paper wherever a tear pulled the colour away.
- **A real 3D tumble.** Each piece is a rigid sheet with a quaternion orientation and an
  angular velocity, drawn in perspective. Nothing is a sprite squashed to fake a flip.
- **Flutter that comes from the air.** Drag depends on how a piece faces the air it moves
  through, so it banks, glides and spirals down like a falling leaf, with gusts on top.
- **Four finishes, lit per pixel.** Tissue paper that glows when back-lit, mirror foil,
  holographic film, and glitter that twinkles facet by facet.
- **Streamers.** Ribbons unroll from the launch point, whip through their turns and twist to
  show both faces.
- **Depth you can see.** Perspective, depth of field, motion blur, and lens flares where foil
  catches the light.
- **Any shape.** Besides the torn paper there are nine clean cuts, from stars to petals, plus
  emoji, text, SVG paths and images.
- **Fire that behaves like fire.** A spark is a point of light with a hot core. What makes
  fireworks of it is what it leaves behind: embers shed along its path, and the bursts it
  splits into when it burns out, as many generations deep as you like.
- **Night on demand.** Light needs the dark. A show can dim the page behind it for as long as
  it lasts, so fireworks read on a white page as well as on a black one.
- **Things that float.** Glossy balloons on strings, soap bubbles with a film that shimmers
  and pops, and paper lanterns lit from inside, carried by the same air as the confetti.
- **Light on the page.** No dependencies, about 30 kB gzipped, WebGL2 instancing
  (thousands of pieces and sparks in a handful of draw calls), a Canvas 2D fallback, and no
  canvas at all while nothing is in the air.

## Install

shuku is not on npm yet. Install it from GitHub:

```sh
npm install github:hiroki-abe-58/shuku
```

Or load it from the demo site, as a module or as a classic script:

```html
<script type="module">
  import shuku from 'https://hiroki-abe-58.github.io/shuku/dist/shuku.js'
  shuku()
</script>

<!-- or: a global `shuku` -->
<script src="https://hiroki-abe-58.github.io/shuku/dist/shuku.global.js"></script>
```

## Quick start

```js
import shuku from 'shuku'

// A burst from the middle of the page.
shuku()

// From wherever the user clicked. Events and elements are valid origins.
button.addEventListener('click', (event) => {
  shuku({ origin: event, ribbons: 6, materials: ['paper', 'foil', 'holo'] })
})

// Every effect returns a handle.
const show = shuku.fireworks({ shells: 8 })
await show.done   // resolves when the last piece is gone
show.stop()       // or stop launching early; pieces in the air finish their fall
```

The first call adds a full-viewport canvas that ignores pointer events. It is removed from
layout again when the last piece has gone.

## Presets

### Paper

| Call | Effect |
| --- | --- |
| `shuku()` | One burst of paper and foil. |
| `shuku.popper()` | A party popper: a tight cone of confetti with streamers. |
| `shuku.cannons({ rounds })` | Salvos from both bottom corners. |
| `shuku.fireworks({ shells })` | Shells of foil and glitter, each in its own colours. |
| `shuku.rain()` | Ticker tape falling across the whole width, in layers of depth. |
| `shuku.fountain()` | A jet from the bottom that fans out overhead. |
| `shuku.sakura()` | Cherry-blossom petals on a light breeze. |
| `shuku.kinpaku()` | A shower of gold-leaf flakes. |

Every paper preset takes the burst or stream options below to override its own, for example
`shuku.rain({ colors: 'kohaku', duration: 10 })`.

### Light

| Call | Effect |
| --- | --- |
| `shuku.hanabi({ shells, styles, colors, origin, interval, dim })` | 打ち上げ花火. Shells climb from below the stage and burst. |
| `shuku.senko({ origin, scale, duration, colors, dim })` | 線香花火. A bead of fire whose sparks fork like pine needles, then droop and scatter. |
| `shuku.sparkler({ origin, scale, duration, colors, dim })` | A hand-held sparkler: a hard white point spitting crackling sparks. |
| `shuku.pyro({ jets, duration, colors, dim })` | Stage pyrotechnics: jets of sparks from the floor. |
| `shuku.niagara({ duration, colors, dim })` | A waterfall of fire pouring off a wire across the top. |
| `shuku.comets({ count, colors, dim })` | Shooting stars that shed glitter. |
| `shuku.kirakira({ origin, radius, rate, duration, size, colors, dim })` | Four-pointed glints winking around one spot, or all over the stage. |

`hanabi` fires eight kinds of shell, named as Japanese fireworks makers name them. Pick with
`styles`:

| Style | What it is |
| --- | --- |
| `kiku` 菊 | Chrysanthemum: stars that draw gold tails and change colour at the tips. |
| `botan` 牡丹 | Peony: a clean ball of colour around a core, ending in a crackle. |
| `yanagi` 柳 | Willow: long gold tails that droop and hang. |
| `yashi` 椰子 | Palm: a few thick arms. |
| `senrin` 千輪 | Thousand wheels: a cluster of small flowers that open a moment later. |
| `dosei` 土星 | Saturn: a ball inside a ring. |
| `heart` | A heart, drawn in stars. |
| `tenmetsu` 点滅 | A slow fall of blinking silver. |

Fire dims the page while it plays (`dim`, from 0 to 1), because light does not show on white.
On a dark page you will hardly notice; pass `dim: 0` to leave the page alone. `kirakira` is the
exception: its golds are deep enough to show on a white page, so it does not dim by default.

`senko` and `sparkler` burn for a set time, so their `duration` must be finite. `pyro`,
`niagara` and `kirakira` take `duration: Infinity` and run until `stop()`.

The older `shuku.fireworks()` is still there and still made of paper: shells of foil and
glitter. `hanabi` is the one made of light.

### Air

| Call | Effect |
| --- | --- |
| `shuku.balloons()` | Glossy balloons let go below the stage, strings trailing. |
| `shuku.bubbles()` | Soap bubbles that shimmer, wobble, drift and pop. |
| `shuku.lanterns({ dim })` | 天灯. Sky lanterns rising into the dark, each with a flame inside. |
| `shuku.hearts()` | Hearts rising from one spot, as when a crowd reacts. `shapes` takes any shape or emoji: `shuku.hearts({ origin: event, shapes: ['👏', '🎉'] })`. |

These take the [floater options](#floater-options) to override their own.

## Options

### Burst options

For `shuku()`, `stage.burst()` and the burst presets. All are optional.

| Option | Default | Meaning |
| --- | --- | --- |
| `origin` | `{ x: 0.5, y: 0.6 }` | Launch point as fractions of the stage, a pointer event, or an element. Ranges such as `x: [0, 1]` make it a line or a box; `z` is depth in px. |
| `count` | `140` | Number of pieces. |
| `ribbons` | `0` | Number of streamers. |
| `angle` | `90` | Launch direction in degrees. 90 is straight up, 0 is right. |
| `spread` | `70` | Width of the launch cone in degrees. 360 bursts in every direction. |
| `velocity` | `[500, 2100]` | Launch speed in px/s. A single number `v` means `[0.35 * v, v]`. |
| `size` | `[12, 22]` | Long edge of a piece in px. |
| `colors` | `'festival'` | A palette name or an array of CSS colours. |
| `shapes` | torn ×3, sliver | Built-in names, names from `defineShape`, or any text or emoji. |
| `materials` | paper ×2, foil | `'paper'`, `'foil'`, `'holo'`, `'glitter'`. Repeat an entry to weight it. |
| `gravity` | `1` | Gravity multiplier. |
| `drag` | `1` | Air resistance multiplier. Higher floats longer and travels less far. |
| `wind` | `0` | Steady horizontal wind in px/s, positive blowing right. |
| `turbulence` | `1` | Strength of gusts and flutter noise. |
| `spin` | `1` | Tumble speed multiplier. |
| `depth` | `0.5` | How far the cone opens towards and away from the viewer, 0 to 1. |
| `lifetime` | `10` | Seconds before a piece fades, if it has not left the stage first. |
| `ribbonLength` | `[200, 340]` | Streamer length in px. |
| `ribbonWidth` | `[7, 10]` | Streamer width in px. |

Built-in shapes: `torn` (scraps) and `sliver` (narrow strips) are hand-torn paper. Each is cut
in several variants, and every piece gets one of them at random. The clean cuts are `rect`,
`square`, `strip`, `circle`, `triangle`, `diamond`, `star`, `heart` and `petal`.

Palettes: `festival`, `kohaku`, `kinpaku`, `sakura`, `pastel`, `neon`, `ocean`, `silver`, and
for light `hanabi` (firework colours), `hinoko` (embers) and `akari` (lantern light).

### Stream options

`shuku.emit()` and the stream presets take everything above except `count` and `ribbons`, plus:

| Option | Default | Meaning |
| --- | --- | --- |
| `rate` | `60` | Pieces per second. |
| `ribbonRate` | `0` | Streamers per second. |
| `duration` | `3` | Seconds to keep emitting. `Infinity` runs until `stop()`. |

### Spark options

For `fx.sparks()` inside [`shuku.play()`](#choreography). `trail` and `then` take these same
options again, for the sparks a spark sheds and the ones it bursts into.

| Option | Default | Meaning |
| --- | --- | --- |
| `origin` | `{ x: 0.5, y: 0.5 }` | Launch position, as for a burst. |
| `count` | `60` | Sparks launched at once. `0` when a `rate` is given. In `then`: `12`. |
| `rate` | `0` | Sparks per second, for `duration` seconds (default `3`). In `trail`: sparks shed per second, default `40`. |
| `angle` | `90` | Launch direction in degrees. In `trail` and `then` it is measured from the way the parent is flying, and defaults to `0`: straight on. |
| `spread` | `360` | Width of the launch cone in degrees. |
| `pattern` | `'cone'` | `'cone'` fills the cone evenly. `'ring'`, `'heart'` and `'star'` lay the sparks along an outline that opens as they fly. |
| `velocity` | `[120, 520]` | Launch speed in px/s. A spark comes to rest about `velocity / (1.7 × drag)` px away. |
| `inherit` | `0.15` | In `trail` and `then`: the share of its parent's velocity a spark keeps. |
| `colors` | `'hanabi'` | A palette name or CSS colours. In `trail` and `then` the default is the colour of the parent. |
| `size` | `[2.5, 4]` | Diameter in px of the bright core of a spark, or of a whole star or ring. |
| `lifetime` | `[0.8, 1.4]` | Seconds a spark burns. A single number is varied by 15 % either way. |
| `gravity` | `0.12` | Gravity multiplier. Sparks are light. |
| `drag` | `1` | Air resistance multiplier. |
| `wind` | `0` | Steady horizontal wind in px/s. |
| `depth` | `0.6` | How far the cone opens towards and away from the viewer, 0 to 1. |
| `look` | `'spark'` | `'spark'` a point that streaks as it moves, `'star'` a four-pointed glint, `'ring'` a hollow circle. |
| `glow` | `1` | Brightness. |
| `twinkle` | `0` | How strongly it flickers, 0 to 1. |
| `streak` | `0.035` | Seconds of travel it is smeared over, like a long exposure. |
| `fade` | `0.5` | The share of its life spent fading out, or `[in, out]`. |
| `grow` | `1` | Size at the end of its life, relative to the start. |
| `trail` | none | Sparks shed along the way: spark options plus `rate`. |
| `then` | none | What it bursts into when it burns out: spark options plus `count`, or a list of them for several bursts at once. |

### Floater options

For `fx.floaters()` and the presets `balloons`, `bubbles`, `lanterns` and `hearts`.

| Option | Default | Meaning |
| --- | --- | --- |
| `origin` | `{ x: [0.06, 0.94], y: 1.12 }` | Where they start: by default, just below the stage. |
| `kind` | `'balloon'` | `'balloon'`, `'bubble'`, `'lantern'`, or `'shape'` for any shape or emoji. A list mixes them. |
| `shapes` | `'heart'` | What a `'shape'` is: as for confetti. |
| `count` | `12` | Number released at once. `0` when a `rate` is given. |
| `rate` | `0` | Number released per second, for `duration` seconds (default `3`). |
| `size` | `[46, 74]` | Width in px. |
| `colors` | `'festival'` | A palette name or CSS colours. |
| `rise` | `[70, 130]` | Speed in px/s at which it rises once the air has taken it. |
| `angle`, `spread`, `velocity`, `depth` | `90`, `40`, `0`, `0.5` | The push it is released with, if any. |
| `wind` | `0` | Steady horizontal wind in px/s. |
| `turbulence` | `1` | Strength of the gusts that carry it. |
| `sway` | `1` | How far it weaves from side to side on its own. |
| `lifetime` | `30` | Seconds before it goes, if it has not left the stage first: a bubble pops, the others fade. |

### Stage options

For `createStage(options)`, or `shuku.configure(options)` to change the shared full-page stage.

| Option | Default | Meaning |
| --- | --- | --- |
| `target` | full viewport | An element to cover, or a canvas to draw into. |
| `renderer` | `'auto'` | `'auto'` uses WebGL2 and falls back to Canvas 2D. Or force `'webgl'` or `'canvas2d'`. |
| `glints` | `1` | Intensity of the lens flares on shiny pieces, or `false`. |
| `depthOfField` | `1` | Blur of pieces away from the focal plane, or `false`. |
| `motionBlur` | `1` | Streaking of fast pieces, or `false`. |
| `maxPieces` | `4000` | Upper bound on live pieces. Further launches are dropped. |
| `maxRibbons` | `160` | Upper bound on live streamers. |
| `maxSparks` | `12000` | Upper bound on live sparks, the embers of their trails included. |
| `maxFloaters` | `240` | Upper bound on live balloons, bubbles, lanterns and floating shapes. |
| `pixelRatio` | `min(devicePixelRatio, 2)` | Backing-store scale. |
| `zIndex` | `2147483000` | z-index of the overlay canvas. |
| `reducedMotion` | `'respect'` | Skip effects for users who prefer reduced motion, or `'ignore'`. |
| `seed` | random | Seed for reproducible effects. |

## Custom shapes

```js
// Emoji and text need no setup.
shuku({ shapes: ['🎉', '🥳', '祝'], size: [22, 34] })

// SVG paths and images are registered once, then used by name.
shuku.defineShape('bolt', { path: 'M13 2 4 14h6l-1 8 9-12h-6z' })
shuku.defineShape('logo', { image: document.querySelector('#logo') })
shuku({ shapes: ['bolt', 'logo', 'star'], materials: 'foil', colors: 'kinpaku' })
```

| Source | Fields |
| --- | --- |
| Path | `path` (SVG path data), `viewBox` (default `[0, 0, 24, 24]`), `aspect` |
| Text | `text`, `fontFamily`, `fontWeight`, `tint` (default: off for emoji) |
| Image | `image` (a loaded image, canvas or bitmap), `tint` (use it as a mask) |

Tinted shapes are filled with the piece colour; untinted ones keep their own colours. Both are
lit with the chosen finish.

Every distinct shape, including every distinct string of text, keeps a texture layer for as
long as the page lives. Use a fixed set of shapes rather than text generated on the fly.

## Choreography

`shuku.play` runs bursts, streams and timers as one effect with one handle. The presets are
written this way.

```js
shuku.play((fx) => {
  fx.burst({ origin: { x: 0.2, y: 0.7 }, angle: 60 })
  fx.after(0.25, () => fx.burst({ origin: { x: 0.8, y: 0.7 }, angle: 120 }))
  fx.after(0.6, () => fx.emit({ origin: { x: [0, 1], y: -0.05 }, angle: 270, duration: 2 }))
})
```

`fx` also offers `fx.random()` (seeded when the stage is) and `fx.width` / `fx.height`.

Light and air are built from three more calls: `fx.sparks()`, `fx.floaters()` and `fx.dim()`.
A spark says what it leaves behind (`trail`) and what it turns into (`then`), and those can
nest:

```js
shuku.play((fx) => {
  fx.dim(0.6) // darken the page while this effect lasts
  fx.sparks({
    origin: { x: 0.5, y: 0.4 },
    count: 80,
    velocity: [300, 420],
    colors: ['#ffd27a'],
    trail: { rate: 40 },                                           // gold tails
    then: { count: 6, colors: ['#7df9ff'], velocity: [40, 160] },  // blue tips
  })
  fx.floaters({ kind: 'lantern', rate: 3, duration: 4 })
})
```

## Stages

`shuku()` draws on a shared stage that covers the viewport. Create your own to confine
confetti to one element, to run several at once, or to drive one by hand.

```js
import { createStage, presets } from 'shuku'

const stage = createStage({ target: document.querySelector('#card') })
stage.burst({ count: 60 })
stage.play(presets.sakura({ duration: 10 }))

stage.pause()      // freeze
stage.step(1 / 60) // advance a paused stage by hand and draw one frame
stage.resume()
stage.clear()      // remove everything now
stage.destroy()    // release the canvas for good
```

## Accessibility and performance

- Effects are skipped for users whose system asks for reduced motion. Their handles resolve at
  once, so `await shuku().done` still works. Set `reducedMotion: 'ignore'` only when the user
  has opted in.
- The canvas is `aria-hidden` and never takes pointer events.
- An idle stage costs nothing: the frame loop stops and the canvas gives its memory back.
- Everything lives in fixed pools (`maxPieces`, `maxRibbons`, `maxSparks`, `maxFloaters`), so
  a burst never allocates per piece. The pool for sparks, the largest, is only made when a
  stage first lights one.
- shuku can be imported on a server. Calls made where there is no `document` do nothing.

Browser support: anything with WebGL2, which is every current browser. Without it, the Canvas
2D renderer draws the same motion with flat shading: no blur or flares, and torn pieces keep
their outline but not the bare margin. Sparks become plain strokes without a glow, and
balloons, bubbles and lanterns flat cut-outs.

## Development

```sh
npm install
npm run dev         # demo site with live reload
npm test            # unit tests (vitest)
npm run typecheck   # tsc --noEmit
npm run build       # dist/shuku.js, dist/shuku.global.js and type declarations
npm run build:site  # the demo site, into site-dist/
```

## Licence

[MIT](./LICENSE)
