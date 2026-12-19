/** Built-in colour palettes. Pass a name, or any array of CSS colours, as `colors`. */
export const palettes = {
  /** Saturated party colours. The default. */
  festival: ['#ff3d6e', '#ff8a1f', '#ffd21f', '#2fd67b', '#18b6ff', '#7a5cff', '#ff5ad1'],
  /** 紅白: celebratory red and white with a touch of gold. */
  kohaku: ['#e60033', '#c9171e', '#f2385a', '#ffffff', '#fff6ec', '#d9a441'],
  /** 金箔: gold leaf, from pale champagne to deep antique gold. */
  kinpaku: ['#f7dc82', '#eec44f', '#d4a231', '#fff3bf', '#b9872a', '#f2cf6b'],
  /** 桜: cherry-blossom pinks. */
  sakura: ['#ffd3e2', '#ffb3cd', '#ff96ba', '#ffe9f1', '#f47fa9', '#ec6a9a'],
  /** Soft, low-contrast tints. */
  pastel: ['#ffc9de', '#ffe2b8', '#fff5b5', '#c5f2d3', '#bfe6ff', '#d9cdff'],
  /** High-voltage colours that read best on dark pages. */
  neon: ['#ff2079', '#04e762', '#00d4ff', '#f5ff00', '#b100ff', '#ff6b00'],
  /** Blues, teals and sea-foam. */
  ocean: ['#0b3c8c', '#1273de', '#19b5fe', '#5eead4', '#e0fbff', '#0ea5a4'],
  /** Silver, pearl and graphite. */
  silver: ['#f4f6f8', '#d5dbe1', '#aab4bf', '#ffffff', '#7f8b97'],
  /** 花火: the colours of firework stars. Light, so they are brighter than any dye. */
  hanabi: ['#ff3b5c', '#ff8a3d', '#ffd36b', '#6dff8f', '#5fe3ff', '#5b8cff', '#b784ff', '#ff7ad9'],
  /** 火の粉: embers, from white heat down to a dull orange. */
  hinoko: ['#fff4d6', '#ffe1a0', '#ffc663', '#ffa63f'],
  /** 灯: lantern light, in the warm shades of oiled paper. */
  akari: ['#ffb347', '#ff9a3c', '#ffc46b', '#ff7a45', '#ffd9a0'],
} as const satisfies Record<string, readonly string[]>

export type PaletteName = keyof typeof palettes
