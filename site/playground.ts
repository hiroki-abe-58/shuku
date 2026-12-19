import shuku, { palettes } from 'shuku'
import type { BurstOptions, MaterialName, Origin, PaletteName } from 'shuku'
import { highlight } from './highlight'

type SliderKey = 'count' | 'ribbons' | 'spread' | 'angle' | 'velocity' | 'size' | 'gravity' | 'depth'

interface Slider {
  key: SliderKey
  label: string
  min: number
  max: number
  step: number
  value: number
}

const SLIDERS: readonly Slider[] = [
  { key: 'count', label: 'Pieces', min: 10, max: 600, step: 10, value: 180 },
  { key: 'ribbons', label: 'Streamers', min: 0, max: 30, step: 1, value: 6 },
  { key: 'spread', label: 'Spread', min: 10, max: 360, step: 5, value: 70 },
  { key: 'angle', label: 'Angle', min: 0, max: 180, step: 5, value: 90 },
  { key: 'velocity', label: 'Velocity', min: 400, max: 3600, step: 100, value: 2100 },
  { key: 'size', label: 'Size', min: 6, max: 40, step: 1, value: 18 },
  { key: 'gravity', label: 'Gravity', min: 0.2, max: 2, step: 0.1, value: 1 },
  { key: 'depth', label: 'Depth', min: 0, max: 1, step: 0.05, value: 0.5 },
]

const MATERIALS: readonly MaterialName[] = ['paper', 'foil', 'holo', 'glitter']
const SHAPES = ['rect', 'square', 'strip', 'circle', 'triangle', 'diamond', 'star', 'heart', 'petal', '🎉', '祝']
const PALETTES = Object.keys(palettes) as PaletteName[]

const CHECKED = {
  materials: new Set<string>(['paper', 'foil']),
  shapes: new Set<string>(['rect', 'square', 'circle', 'strip']),
  colors: new Set<string>(['festival']),
}

/** The smallest piece of a burst, relative to the size the slider sets. */
const SMALLEST = 0.55

const sliderMarkup = ({ key, label, min, max, step, value }: Slider): string => `
  <label class="slider">
    <span>${label}</span>
    <output data-for="${key}">${value}</output>
    <input type="range" name="${key}" min="${min}" max="${max}" step="${step}" value="${value}" />
  </label>`

const chipsMarkup = (
  legend: string,
  name: keyof typeof CHECKED,
  type: 'checkbox' | 'radio',
  values: readonly string[],
): string => `
  <fieldset>
    <legend>${legend}</legend>
    <div class="chips">
      ${values
        .map(
          (value) => `
        <label class="chip">
          <input type="${type}" name="${name}" value="${value}" ${CHECKED[name].has(value) ? 'checked' : ''} />
          <span>${value}</span>
        </label>`,
        )
        .join('')}
    </div>
  </fieldset>`

const literal = (value: unknown): string =>
  Array.isArray(value)
    ? `[${value.map(literal).join(', ')}]`
    : typeof value === 'string'
      ? `'${value}'`
      : String(value)

const snippet = (options: BurstOptions): string =>
  `shuku({\n${Object.entries(options)
    .map(([key, value]) => `  ${key}: ${literal(value)},`)
    .join('\n')}\n})`

/** Builds the controls and keeps the code sample in step with them. */
export function mountPlayground(
  form: HTMLFormElement,
  pad: HTMLElement,
  code: HTMLElement,
  copy: HTMLButtonElement,
): void {
  form.innerHTML =
    SLIDERS.map(sliderMarkup).join('') +
    chipsMarkup('Materials', 'materials', 'checkbox', MATERIALS) +
    chipsMarkup('Shapes', 'shapes', 'checkbox', SHAPES) +
    chipsMarkup('Colors', 'colors', 'radio', PALETTES)

  const read = (): BurstOptions => {
    const data = new FormData(form)
    const number = (key: SliderKey): number => Number(data.get(key))
    const size = number('size')
    return {
      count: number('count'),
      ribbons: number('ribbons'),
      spread: number('spread'),
      angle: number('angle'),
      velocity: number('velocity'),
      size: [Math.round(size * SMALLEST), size],
      gravity: number('gravity'),
      depth: number('depth'),
      colors: data.get('colors') as PaletteName,
      shapes: data.getAll('shapes') as string[],
      materials: data.getAll('materials') as MaterialName[],
    }
  }

  const refresh = (): void => {
    for (const output of form.querySelectorAll('output')) {
      output.value = String(new FormData(form).get(output.dataset.for ?? ''))
    }
    code.innerHTML = highlight(snippet(read()), 'js')
  }

  form.addEventListener('input', (event) => {
    // A burst needs at least one material and one shape: refuse to clear the last.
    const input = event.target as HTMLInputElement
    if (input.type === 'checkbox' && !form.querySelector(`input[name="${input.name}"]:checked`)) {
      input.checked = true
    }
    refresh()
  })
  form.addEventListener('submit', (event) => event.preventDefault())

  const fire = (origin: Origin): void => void shuku({ ...read(), origin })
  pad.addEventListener('click', (event) => fire(event.detail === 0 ? pad : event))

  const flash = (label: string): void => {
    copy.textContent = label
    setTimeout(() => (copy.textContent = 'Copy'), 1400)
  }
  copy.addEventListener('click', () => {
    // The browser may refuse, for instance when the page does not have focus.
    navigator.clipboard.writeText(snippet(read())).then(
      () => flash('Copied'),
      () => flash('Could not copy'),
    )
  })

  refresh()
}
