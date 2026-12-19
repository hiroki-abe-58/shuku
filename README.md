# shuku 祝

**Confetti torn by hand, that tumbles like paper and flashes like foil.**

[Live demo and playground](https://hiroki-abe-58.github.io/shuku/) · [日本語](./README.ja.md)

[![shuku demo](./site/public/preview.jpg)](https://hiroki-abe-58.github.io/shuku/)

*shuku* (祝) is the Japanese word for celebration. It is a confetti library for the web in
which every piece is a scrap torn off a sheet by hand: ragged, a little different from the
next, with bare paper showing along the tears. Each has its own orientation, spin, weight and
finish. Pieces glide, stall and flutter on the way down and catch the light as they turn.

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
- **Light on the page.** No dependencies, about 20 kB gzipped, WebGL2 instancing (thousands of
  pieces in a handful of draw calls), a Canvas 2D fallback, and no canvas at all while nothing
  is in the air.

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

Every preset takes the options below to override its own, for example
`shuku.rain({ colors: 'kohaku', duration: 10 })`.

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

Palettes: `festival`, `kohaku`, `kinpaku`, `sakura`, `pastel`, `neon`, `ocean`, `silver`.

### Stream options

`shuku.emit()` and the stream presets take everything above except `count` and `ribbons`, plus:

| Option | Default | Meaning |
| --- | --- | --- |
| `rate` | `60` | Pieces per second. |
| `ribbonRate` | `0` | Streamers per second. |
| `duration` | `3` | Seconds to keep emitting. `Infinity` runs until `stop()`. |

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
- Pieces live in fixed pools (`maxPieces`, `maxRibbons`), so a burst never allocates per piece.
- shuku can be imported on a server. Calls made where there is no `document` do nothing.

Browser support: anything with WebGL2, which is every current browser. Without it, the Canvas
2D renderer draws the same motion with flat shading: no blur or flares, and torn pieces keep
their outline but not the bare margin.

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
