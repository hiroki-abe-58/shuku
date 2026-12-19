/** sRGB components in `0..1`. */
export type Rgb = readonly [r: number, g: number, b: number]

const cache = new Map<string, Rgb>()
let probe: CanvasRenderingContext2D | null | undefined

function parseHex(input: string): Rgb | null {
  const match = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(input)
  if (!match) return null
  let hex = match[1]
  if (hex.length <= 4) hex = [...hex].map((digit) => digit + digit).join('')
  const value = parseInt(hex.slice(0, 6), 16)
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255]
}

/** Lets the browser parse anything CSS understands: named colours, hsl(), oklch()… */
function parseWithCanvas(input: string): Rgb | null {
  if (probe === undefined) {
    probe =
      typeof document === 'undefined'
        ? null
        : document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    if (probe) probe.canvas.width = probe.canvas.height = 1
  }
  if (!probe) return null

  // An invalid value leaves fillStyle untouched, so two different sentinels expose it.
  probe.fillStyle = '#000000'
  probe.fillStyle = input
  const first = probe.fillStyle
  probe.fillStyle = '#ffffff'
  probe.fillStyle = input
  if (probe.fillStyle !== first) return null

  probe.clearRect(0, 0, 1, 1)
  probe.fillRect(0, 0, 1, 1)
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data
  return [r / 255, g / 255, b / 255]
}

/** Parses a CSS colour. Alpha is ignored: confetti pieces are opaque. */
export function parseColor(input: string): Rgb {
  const key = input.trim()
  const cached = cache.get(key)
  if (cached) return cached

  const rgb = parseHex(key) ?? parseWithCanvas(key)
  if (!rgb) throw new TypeError(`shuku: cannot parse color "${input}"`)
  cache.set(key, rgb)
  return rgb
}
