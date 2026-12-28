import type { AugmentStat, Card, Guide } from './types'

export type ProgressReason =
  'held' | 'complete' | 'advance' | 'single' | 'start' | 'backup' | 'none'
const priority: ProgressReason[] = [
  'none',
  'backup',
  'start',
  'single',
  'advance',
  'complete',
  'held'
]

function progressReason(guide: Guide, id: number, held: number[]): ProgressReason {
  if (held.includes(id)) return 'held'
  if (!guide.core.includes(id)) return guide.backup.includes(id) ? 'backup' : 'none'
  if (guide.core.length === 1) return 'single'
  const count = guide.core.filter((core) => held.includes(core)).length
  if (count + 1 === guide.core.length) return 'complete'
  return count ? 'advance' : 'start'
}

export function compareCards(
  cards: Card[],
  rows: Record<number, AugmentStat>,
  guides: Guide[],
  held: number[]
) {
  const choices = cards.map((card) => {
    const row = card.id ? rows[card.id] : undefined
    const score = row && !held.includes(row.id) ? Number((row.win * 100).toFixed(1)) : null
    let reason: ProgressReason = 'none'
    let title = ''
    let core = false
    if (card.id) {
      for (const guide of guides) {
        const current = progressReason(guide, card.id, held)
        if (priority.indexOf(current) > priority.indexOf(reason)) {
          reason = current
          title = guide.title
        }
        if (current !== 'held' && guide.core.includes(card.id)) core = true
      }
    }
    return { card, row, core, reason, title, score }
  })
  const scores = choices.map((c) => c.score).filter((n): n is number => n !== null)
  const max = Math.max(...scores)
  const unique = scores.length >= 2 && scores.filter((n) => n === max).length === 1
  return choices.map((c) => ({ ...c, best: unique && c.score === max }))
}

export type Recommendation = ReturnType<typeof compareCards>[number]

export function percent(value: number) {
  return (value * 100).toFixed(1) + '%'
}

export function delta(value: number | null) {
  if (value === null) return '—'
  const points = Number((value * 100).toFixed(1))
  return (points > 0 ? '+' : '') + points.toFixed(1)
}
