import type { Archive, Card, Catalog, Festival, Rect } from './types'

export interface Reading extends Rect {
  title: string
  footer: number
}
export interface NativeFrame {
  type: 'frame'
  generation: number
  cards: Reading[]
  bonus?: boolean
  shop: (Rect & { covered: boolean }) | null
}
export interface ControlPress {
  x: number
  y: number
  at: number
}

export type Observation =
  | NativeFrame
  | (ControlPress & { type: 'press'; generation: number; target: string })
  | { type: 'ready'; ocr: boolean }
  | {
      type: 'keys'
      generation: number
      keys: number
      area: [number, number, number, number]
      visual?: boolean
      paging?: boolean
      conflict?: boolean
    }
  | { type: 'page'; generation: number; direction: -1 | 1 }
  | { type: 'event'; generation: number; message: string }

function compact(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\d]/gu, '')
}

// Accept one edit only in longer titles, and only for a unique catalog match.
function similar(a: string, b: string) {
  if (
    Math.min(a.length, b.length) < 3 ||
    Math.max(a.length, b.length) < 4 ||
    Math.abs(a.length - b.length) > 1
  )
    return false
  let edits = 0
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) {
      i++
      j++
      continue
    }
    if (++edits > 1) return false
    if (a.length >= b.length) i++
    if (a.length <= b.length) j++
  }
  return true
}

export class TitleReader {
  private readonly _names = new Map<string, number | null>()
  private _previous: (number | null)[] = []

  constructor(
    catalog: Catalog,
    private readonly _events: Archive['events']
  ) {
    for (const [id, aug] of Object.entries(catalog.augments)) this._register(aug.name, +id)
    for (const [id, name] of Object.entries(_events)) this._register(name, +id)
  }

  private _register(name: string, id: number) {
    const text = compact(name)
    this._names.set(text, this._names.has(text) ? null : id)
  }

  identify(value: string) {
    const text = compact(value)
    if (!text) return null
    if (this._names.has(text)) return this._names.get(text) ?? null
    let result: number | null = null
    for (const [key, id] of this._names) {
      if (!id) continue
      if ((key.length <= 2 && text === key.repeat(4)) || similar(text, key)) {
        if (result !== null) return null
        result = id
      }
    }
    return result
  }

  read(frames: Reading[]): Card[] {
    if (frames.length !== 3 && frames.length !== 4) {
      this._previous = []
      return []
    }
    const ids = frames.map((r) => this.identify(r.title))
    const result = frames.map(({ x, y, w, h, footer }, index) => {
      const guess = ids[index]
      const id =
        ids.length === this._previous.length &&
        guess === this._previous[index] &&
        ids.indexOf(guess) === ids.lastIndexOf(guess)
          ? guess
          : null
      return { x, y, w, h, footer, id, label: id ? this._events[id] : undefined }
    })
    this._previous = ids
    return result
  }
}

// WinRT sometimes drops a glyph or substitutes a similar one mid-sentence.
// Measure edit distance against a substring, keeping short labels and numbers exact.
function matchesAnnouncement(text: string, cue: string) {
  if (!cue) return false
  if (text.includes(cue)) return true
  if (cue.length < 8 || cue.startsWith('赛季之星') || /\d/.test(cue)) return false
  const limit = cue.length >= 12 ? 2 : 1
  if (text.length < cue.length - limit) return false
  const costs = Array.from({ length: cue.length + 1 }, (_, i) => i)
  for (const ch of text) {
    let diagonal = 0
    for (let i = 1; i <= cue.length; i++) {
      const previous = costs[i]
      costs[i] = Math.min(previous + 1, costs[i - 1] + 1, diagonal + (ch === cue[i - 1] ? 0 : 1))
      diagonal = previous
    }
    if (costs[cue.length] <= limit) return true
  }
  return false
}

export function readFestival(message: string, events: Archive['festivals']): Festival | null {
  const clean = compact(
    message
      .normalize('NFKC')
      .replace(/\s/g, '')
      .split('|')
      .filter((line) => !/(所有人|小队|队伍聊天|[【\[]队伍[】\]])/.test(line))
      .join('')
  )
  const hits = events.filter((event) =>
    event.cues.some((cue) => matchesAnnouncement(clean, compact(cue)))
  )
  if (hits.length !== 1) return null
  return { name: hits[0].name, rule: hits[0].rule }
}

export function openingFestival(
  cards: Card[],
  level: number,
  seconds: number,
  events: Archive['festivals']
): Festival | null {
  if (
    level !== 3 ||
    seconds < 0 ||
    seconds > 90 ||
    cards.length !== 4 ||
    !cards.every((c) => c.id && !c.label)
  )
    return null
  const maestro = events.find((event) => event.name === '音乐大师')
  return maestro ? { name: maestro.name, rule: maestro.rule, inferred: true } : null
}
