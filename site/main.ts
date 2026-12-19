import shuku, { createStage } from 'shuku'
import type { Handle, MaterialName, PaletteName, Stage, StageOptions } from 'shuku'
import { highlight } from './highlight'
import { mountPlayground } from './playground'

function $<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error(`Missing element: ${selector}`)
  return element
}

// --- Theme -----------------------------------------------------------------

$('#theme').addEventListener('click', () => {
  const root = document.documentElement
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
  localStorage.setItem('shuku-theme', root.dataset.theme)
})

// --- Code samples ------------------------------------------------------------

for (const code of document.querySelectorAll<HTMLElement>('pre > code[data-lang]')) {
  code.innerHTML = highlight(code.textContent ?? '', code.dataset.lang)
}

// --- Hero --------------------------------------------------------------------

const hero = $('#top')
const celebrate = $('#celebrate')

hero.addEventListener('pointerdown', (event) => {
  if ((event.target as Element).closest('a, button')) return
  shuku({ origin: event, ribbons: 3 })
})

celebrate.addEventListener('click', () => {
  shuku.popper({ origin: celebrate })
  shuku.cannons({ rounds: 2 })
})

// --- Presets -----------------------------------------------------------------

interface PresetCard {
  title: string
  kana: string
  note: string
  code: string
  run(card: HTMLElement): Handle
}

interface PresetGroup {
  title: string
  note: string
  presets: readonly PresetCard[]
}

const PAPER: readonly PresetCard[] = [
  {
    title: 'Burst',
    kana: '祝',
    note: 'The default. One call, one pop of paper and foil.',
    code: 'shuku()',
    run: (card) => shuku({ origin: card }),
  },
  {
    title: 'Party popper',
    kana: 'クラッカー',
    note: 'A tight cone of confetti with streamers.',
    code: 'shuku.popper()',
    run: (card) => shuku.popper({ origin: card }),
  },
  {
    title: 'Cannons',
    kana: '祝砲',
    note: 'Salvos from both bottom corners.',
    code: 'shuku.cannons()',
    run: () => shuku.cannons(),
  },
  {
    title: 'Fireworks',
    kana: '花火',
    note: 'Shells of foil and glitter, each in its own colors.',
    code: 'shuku.fireworks()',
    run: () => shuku.fireworks(),
  },
  {
    title: 'Ticker tape',
    kana: '紙吹雪',
    note: 'A gentle fall across the whole width, in layers of depth.',
    code: 'shuku.rain()',
    run: () => shuku.rain(),
  },
  {
    title: 'Fountain',
    kana: '噴水',
    note: 'A jet from the bottom that fans out overhead.',
    code: 'shuku.fountain()',
    run: () => shuku.fountain(),
  },
  {
    title: 'Sakura',
    kana: '花吹雪',
    note: 'Cherry-blossom petals on a light breeze.',
    code: 'shuku.sakura()',
    run: () => shuku.sakura(),
  },
  {
    title: 'Gold leaf',
    kana: '金箔',
    note: 'A shower of gold flakes that flare as they turn.',
    code: 'shuku.kinpaku()',
    run: () => shuku.kinpaku(),
  },
]

const LIGHT: readonly PresetCard[] = [
  {
    title: 'Hanabi',
    kana: '打ち上げ花火',
    note: 'Shells climb and burst: chrysanthemums, peonies, willows, hearts.',
    code: 'shuku.hanabi()',
    run: () => shuku.hanabi(),
  },
  {
    title: 'Senko hanabi',
    kana: '線香花火',
    note: 'A bead of fire whose sparks fork like pine needles, then droop and scatter.',
    code: 'shuku.senko()',
    run: (card) => shuku.senko({ origin: card }),
  },
  {
    title: 'Sparkler',
    kana: '手持ち花火',
    note: 'A hard white point spitting crackling sparks.',
    code: 'shuku.sparkler()',
    run: (card) => shuku.sparkler({ origin: card }),
  },
  {
    title: 'Pyro',
    kana: '噴出花火',
    note: 'Jets of sparks from the floor, as on a stage.',
    code: 'shuku.pyro()',
    run: () => shuku.pyro(),
  },
  {
    title: 'Niagara',
    kana: 'ナイアガラ',
    note: 'A waterfall of fire pouring off a wire across the top.',
    code: 'shuku.niagara()',
    run: () => shuku.niagara(),
  },
  {
    title: 'Shooting stars',
    kana: '流れ星',
    note: 'Bright heads cross the sky, shedding glitter.',
    code: 'shuku.comets()',
    run: () => shuku.comets(),
  },
  {
    title: 'Glints',
    kana: 'きらきら',
    note: 'Four-pointed stars winking around one spot, or all over.',
    code: 'shuku.kirakira()',
    run: (card) => shuku.kirakira({ origin: card }),
  },
]

const AIR: readonly PresetCard[] = [
  {
    title: 'Balloons',
    kana: '風船',
    note: 'Glossy balloons let go below the stage, strings trailing.',
    code: 'shuku.balloons()',
    run: () => shuku.balloons(),
  },
  {
    title: 'Soap bubbles',
    kana: 'シャボン玉',
    note: 'Iridescent film that wobbles, drifts and pops.',
    code: 'shuku.bubbles()',
    run: () => shuku.bubbles(),
  },
  {
    title: 'Sky lanterns',
    kana: '天灯',
    note: 'Paper lanterns rising into the dark, each with a flame inside.',
    code: 'shuku.lanterns()',
    run: () => shuku.lanterns(),
  },
  {
    title: 'Hearts',
    kana: 'ハート',
    note: 'Reactions floating up from one spot. Any shape or emoji will do.',
    code: 'shuku.hearts()',
    run: (card) => shuku.hearts({ origin: card }),
  },
]

const PRESET_GROUPS: readonly PresetGroup[] = [
  { title: 'Paper', note: 'Confetti and streamers, lit as they tumble.', presets: PAPER },
  {
    title: 'Light',
    note: 'Sparks that leave trails and split as they burn out. Fire dims the page while it plays, so it shows on white too.',
    presets: LIGHT,
  },
  { title: 'Air', note: 'Things lighter than air, carried by the same wind as the paper.', presets: AIR },
]

const presetGroups = $('#preset-groups')
for (const group of PRESET_GROUPS) {
  const heading = document.createElement('h3')
  heading.textContent = group.title
  const note = document.createElement('p')
  note.className = 'group-note'
  note.textContent = group.note
  const cards = document.createElement('div')
  cards.className = 'cards'

  for (const preset of group.presets) {
    const card = document.createElement('button')
    card.type = 'button'
    card.className = 'card'
    card.innerHTML = `
      <span class="kana" lang="ja">${preset.kana}</span>
      <span class="title">${preset.title}</span>
      <span class="note">${preset.note}</span>
      <code>${preset.code}</code>`
    card.addEventListener('click', () => preset.run(card))
    cards.append(card)
  }
  presetGroups.append(heading, note, cards)
}

// --- Materials ---------------------------------------------------------------

interface MaterialCard {
  name: MaterialName
  title: string
  note: string
  colors: PaletteName | readonly string[]
}

const MATERIALS: readonly MaterialCard[] = [
  {
    name: 'paper',
    title: 'Paper',
    note: 'Matte tissue. Soft shading, and a warm glow when the light is behind it.',
    colors: 'festival',
  },
  {
    name: 'foil',
    title: 'Foil',
    note: 'A tinted mirror with a paler reverse. Flares when it catches the key light.',
    colors: ['#f2cf6b', '#e9ecf2', '#ff5b8a', '#39c0ff'],
  },
  {
    name: 'holo',
    title: 'Holo',
    note: 'Holographic film that sweeps through the spectrum as it turns.',
    colors: 'silver',
  },
  {
    name: 'glitter',
    title: 'Glitter',
    note: 'Thousands of tiny facets, each twinkling at its own angle.',
    colors: 'festival',
  },
]

/** Each material card owns a small stage that only runs while it is on screen. */
const materialDemos: { stage: Stage; watcher: IntersectionObserver }[] = []

function mountMaterials(stageOptions: StageOptions): void {
  const container = $('#material-cards')
  for (const { stage, watcher } of materialDemos.splice(0)) {
    watcher.disconnect()
    stage.destroy()
  }
  container.replaceChildren()

  for (const material of MATERIALS) {
    const card = document.createElement('div')
    card.className = 'card'
    card.innerHTML = `
      <div class="box"></div>
      <span class="title">${material.title}</span>
      <span class="note">${material.note}</span>
      <code>materials: '${material.name}'</code>`
    container.append(card)

    const stage = createStage({ ...stageOptions, target: card.querySelector<HTMLElement>('.box') ?? card })
    let stream: Handle | null = null
    const watcher = new IntersectionObserver((entries) => {
      // Several changes can arrive at once; only the latest says where the card is now.
      const entry = entries[entries.length - 1]
      if (entry.isIntersecting && !stream) {
        stream = stage.emit({
          origin: { x: [0.08, 0.92], y: -0.2, z: [-60, 90] },
          angle: 270,
          spread: 30,
          velocity: [0, 30],
          size: [30, 46],
          colors: material.colors,
          materials: material.name,
          gravity: 0.22,
          drag: 1.5,
          turbulence: 0.35,
          spin: 0.75,
          lifetime: 16,
          rate: 2.6,
          duration: Infinity,
        })
      } else if (!entry.isIntersecting && stream) {
        stream = null
        stage.clear()
      }
    })
    watcher.observe(card)
    materialDemos.push({ stage, watcher })
  }
}

// --- Reduced motion ----------------------------------------------------------

if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const notice = $('#motion-notice')
  notice.hidden = false
  $('#motion-override').addEventListener('click', () => {
    notice.hidden = true
    shuku.configure({ reducedMotion: 'ignore' })
    mountMaterials({ reducedMotion: 'ignore' })
  })
}

mountMaterials({})
mountPlayground($<HTMLFormElement>('#controls'), $('#pad'), $('#code'), $<HTMLButtonElement>('#copy'))

// For trying things out in the browser console.
Object.assign(window, { shuku })

// A welcome, once the page has settled.
setTimeout(() => shuku.cannons({ rounds: 2 }), 500)
