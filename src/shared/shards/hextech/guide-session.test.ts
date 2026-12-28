import { describe, expect, it } from 'vitest'

import { adaptEquipment, equippedSlots, matchGuides, replacePlan, validatePlan } from './plans'
import { compareCards, percent } from './recommend'
import { changePanel, guideSession } from './session'
import {
  type AugmentStat,
  type Card,
  type Catalog,
  type Guide,
  type HeroBook,
  type PersonalPlan,
  newMatch
} from './types'

const heroId = 119
const augments = Object.fromEntries(
  [1, 2, 3, 4, 5, 6, 7].map((id) => [
    id,
    { name: String(id), tier: 'gold' as const, icon: '', effect: '', internal: String(id) }
  ])
)
const catalog: Catalog = {
  patch: '16.24',
  seq: 29,
  asOf: '',
  start: '',
  digest: '',
  matches: 1,
  heroes: {
    [heroId]: {
      name: '德莱文',
      title: '荣耀行刑官',
      alias: 'Draven',
      keywords: '',
      icon: '',
      games: 4,
      wins: 2
    }
  },
  items: Object.fromEntries([10, 11, 12].map((id) => [id, { name: String(id), icon: '' }])),
  augments
}
const template: PersonalPlan = {
  id: 'mine',
  heroId,
  title: '自建',
  core: [2, 3],
  backup: [5],
  items: [10, 11],
  alternatives: [12],
  how: '',
  isDefault: true,
  enabled: true,
  revision: 0
}

function plan(changes: Partial<PersonalPlan> = {}): PersonalPlan {
  return { ...template, ...changes }
}

function row(id: number, win: number): AugmentStat {
  return { id, win, games: 4000, rank: 1, pool: 1, tierDiff: 0, heroDiff: 0, globalHold: 0 }
}

function card(id: number | null): Card {
  return { id, x: 0, y: 0, w: 0.1, h: 0.2, footer: 0 }
}

function heroBook(): HeroBook {
  const rows = Object.fromEntries([1, 2, 3, 4, 5, 6].map((id) => [id, row(id, 0.41 + 0.01 * id)]))
  const base: Guide = {
    id: 'creator',
    kind: 'author',
    title: '连击',
    heroId,
    core: [1, 3, 4],
    backup: [5],
    items: [10, 11],
    alternatives: [12],
    how: ''
  }
  return {
    heroId,
    rank: 1,
    rows,
    guides: [
      base,
      { ...base, id: 'single', core: [2], title: '单卡' },
      { ...base, id: 'stats', kind: 'stats', core: [6], backup: [], title: '' }
    ]
  }
}

describe('personal builds and match availability', () => {
  it('allows incomplete drafts, requires unique known augments to go live and never overwrites an older revision', () => {
    expect(validatePlan(plan({ core: [], enabled: false }), [], catalog)).toBeNull()
    expect(validatePlan(plan({ core: [] }), [], catalog)).toBe('missingCore')
    expect(validatePlan(plan({ backup: [2], enabled: false }), [], catalog)).toBe('duplicate')
    expect(validatePlan(plan({ items: [99] }), [], catalog)).toBe('stale')
    expect(validatePlan(plan({ core: [7] }), [], catalog, heroBook().rows)).toBe('stale')
    expect(validatePlan(plan({ revision: 1 }), [], catalog)).toBe('conflict')
    expect(validatePlan(plan(), [plan({ revision: 2 })], catalog)).toBe('conflict')
    expect(validatePlan(plan({ title: '   ' }), [], catalog)).toBe('invalid')
    expect(validatePlan(plan({ items: Array(7).fill(10) }), [], catalog)).toBe('invalid')
  })

  it('retains only one default per hero, including when the default is disabled', () => {
    const previous = [plan({ id: 'other', revision: 1 }), plan({ id: 'old', heroId: 1 })]
    const active = replacePlan(previous, plan({ title: '  测试  ' }))
    expect(active[0]).toMatchObject({ title: '测试', revision: 1, isDefault: true })
    expect(active[1]).toMatchObject({ isDefault: false, revision: 2 })
    expect(active[2].isDefault).toBe(true)
    expect(replacePlan(active, { ...active[0], enabled: false })[0].isDefault).toBe(false)
    expect(previous[0].isDefault).toBe(true)
  })

  it('counts enabled personal plans and always reserves the statistical slot', () => {
    const plans = [0, 1, 2, 3].map((i) => plan({ id: 'p' + i, isDefault: i === 2, revision: 1 }))
    expect(validatePlan(plan(), plans, catalog)).toBe('limit')
    expect(validatePlan(plans[1], plans, catalog)).toBeNull()
    expect(validatePlan(plan({ enabled: false }), plans, catalog)).toBeNull()
    expect(matchGuides(heroBook(), plans, catalog).map((g) => g.id)).toEqual([
      'p2',
      'p0',
      'p1',
      'p3',
      'stats'
    ])
  })

  it('restores missing builds when their samples return and filters stale optional slots without mutating the original', () => {
    const book = heroBook()
    const old = plan({ backup: [1, 7], items: [10, 26], alternatives: [29] })
    const guides = matchGuides(book, [old], catalog)
    expect(guides[0]).toMatchObject({ backup: [1], items: [10], alternatives: [] })
    expect(old.backup).toEqual([1, 7])
    expect(matchGuides(book, [plan({ core: [7] })], catalog).some((g) => g.id === 'mine')).toBe(
      false
    )
    book.rows[7] = row(7, 0.51)
    expect(matchGuides(book, [plan({ core: [7] })], catalog)[0].id).toBe('mine')
  })
})

describe('hand evaluation', () => {
  it('uses the displayed one-decimal rates for ties including a floating-point rounding boundary', () => {
    const rows = { 1: row(1, 0.52001), 2: row(2, 0.52049), 3: row(3, 0.46) }
    const cards = [card(1), card(2), card(3)]
    expect(compareCards(cards, rows, [], []).some((x) => x.best)).toBe(false)
    for (let n = 0; n < 1000; n++) {
      rows[1].win = (n + 0.5) / 1000
      rows[2].win = parseFloat(percent(rows[1].win)) / 100
      expect(compareCards(cards.slice(0, 2), rows, [], []).some((x) => x.best)).toBe(false)
    }
  })

  it('needs two measured candidates, excludes event cards and held cards and does not elevate backups', () => {
    const book = heroBook()
    const compare = (ids: (number | null)[], held: number[] = []) =>
      compareCards(ids.map(card), book.rows, book.guides, held)
    expect(compare([null, 1337, 1]).some((c) => c.best)).toBe(false)
    expect(compare([3, 5, 6], [6])[1]).toMatchObject({ core: false, reason: 'backup', best: true })
    expect(compare([3, 5, 6], [6])[2]).toMatchObject({ core: false, reason: 'held', best: false })
    expect(compare([1, 2, 6])[2]).toMatchObject({ best: true, core: true })
  })

  it('distinguishes each step of a multi-card build and avoids guessing when there is no match', () => {
    const book = heroBook()
    const result = (id: number, held: number[]) =>
      compareCards([card(id)], book.rows, book.guides, held)[0].reason
    expect(result(1, [])).toBe('start')
    expect(result(1, [3])).toBe('advance')
    expect(result(1, [3, 4])).toBe('complete')
    expect(result(2, [])).toBe('single')
    expect(result(100, [])).toBe('none')
  })
})

describe('shared panel actions', () => {
  it('follows unique cores until a manual choice, wraps navigation and restores automatic selection', () => {
    const book = heroBook()
    let match = { ...newMatch(heroId), cards: [card(2)] }
    const display = () => guideSession(match, book, catalog, [])
    expect(display().guide?.id).toBe('single')
    match = changePanel(match, { type: 'choose', id: 'creator' }, display(), catalog)!
    expect(display().choices[0].core).toBe(false)
    match = changePanel(match, { type: 'previous' }, display(), catalog)!
    expect(display().guide?.kind).toBe('stats')
    match = changePanel(match, { type: 'next' }, display(), catalog)!
    expect(display().guide?.id).toBe('creator')
    match = changePanel({ ...match, confirmed: [2] }, { type: 'auto' }, display(), catalog)!
    expect(display().guide?.id).toBe('single')
    expect(display().complete).toBe(true)
    expect(changePanel(match, { type: 'mark', id: 2 }, display(), catalog)).toBeNull()
    expect(changePanel(match, { type: 'choose', id: 'missing' }, display(), catalog)).toBeNull()
    match = changePanel(match, { type: 'mark', id: 3 }, display(), catalog)!
    expect(display().held).toEqual([2, 3])
    match = changePanel(match, { type: 'mark', id: 3 }, display(), catalog)!
    expect(display().held).toEqual([2])
  })

  it('preserves unknown inventory, consumes one slot per copy, and removes checks after sales', () => {
    expect(equippedSlots([10, 10, 11], null)).toBeNull()
    expect(equippedSlots([10, 10, 11], [10, 11])).toEqual([true, false, true])
    expect(equippedSlots([10, 10, 11], [11])).toEqual([false, false, true])
    expect(equippedSlots([10, 10, 11], [])).toEqual([false, false, false])
  })

  it('switches items only on matching evidence, orders a first legendary once and preserves the base build', () => {
    const guide = heroBook().guides[0]
    guide.substitutions = [
      { from: 11, to: 12, augment: 1 },
      { from: 10, to: 11, first: true, augment: 2 }
    ]
    expect(adaptEquipment(guide, []).items).toEqual([10, 11])
    expect(adaptEquipment(guide, [1])).toMatchObject({ items: [10, 12], alternatives: [11] })
    expect(adaptEquipment(guide, [2]).items).toEqual([11, 10])
    expect(guide.items).toEqual([10, 11])
  })
})
