const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' }

const escape = (text: string): string => text.replace(/[&<>]/g, (char) => ENTITIES[char])

// One alternative per token kind, in the order of KINDS.
const TOKENS =
  /(\/\/.*$)|('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)|\b(\d+(?:\.\d+)?)\b|\b(import|from|const|await|new|return|true|false|Infinity)\b/gm
const KINDS = ['comment', 'string', 'number', 'keyword']

/** Returns `source` as HTML. JavaScript gets a light syntax colouring; anything else is only escaped. */
export function highlight(source: string, language: string | undefined): string {
  if (language !== 'js') return escape(source)

  let html = ''
  let cursor = 0
  for (const match of source.matchAll(TOKENS)) {
    const kind = KINDS[match.slice(1).findIndex((group) => group !== undefined)]
    html += escape(source.slice(cursor, match.index))
    html += `<span class="tok-${kind}">${escape(match[0])}</span>`
    cursor = match.index + match[0].length
  }
  return html + escape(source.slice(cursor))
}
