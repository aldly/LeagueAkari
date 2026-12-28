import type { Catalog, Guide, HeroBook, PersonalPlan, Plan } from './types'

export const SLOT_LIMITS = { core: 4, backup: 8, items: 6, alternatives: 6 } as const
export type Slot = keyof typeof SLOT_LIMITS
export const SLOTS = Object.keys(SLOT_LIMITS) as Slot[]

export function isAugmentSlot(slot: Slot) {
  return slot === 'core' || slot === 'backup'
}

export function isStale(plan: Plan, catalog: Catalog, rows?: HeroBook['rows']) {
  return (
    !catalog.heroes[plan.heroId] ||
    SLOTS.some((slot) =>
      plan[slot].some((id) =>
        isAugmentSlot(slot) ? !catalog.augments[id] || (!!rows && !rows[id]) : !catalog.items[id]
      )
    )
  )
}

export type PlanError = 'invalid' | 'missingCore' | 'duplicate' | 'stale' | 'limit' | 'conflict'

export function validatePlan(
  plan: PersonalPlan,
  plans: PersonalPlan[],
  catalog: Catalog,
  rows?: HeroBook['rows']
): PlanError | null {
  if (
    !catalog.heroes[plan.heroId] ||
    !plan.title.trim() ||
    plan.title.trim().length > 18 ||
    plan.how.length > 120 ||
    SLOTS.some((slot) => plan[slot].length > SLOT_LIMITS[slot])
  )
    return 'invalid'
  const augments = [...plan.core, ...plan.backup]
  if (new Set(augments).size !== augments.length) return 'duplicate'
  const old = plans.find((p) => p.id === plan.id)
  if ((old?.revision ?? 0) !== plan.revision) return 'conflict'
  if (!plan.enabled) return null
  if (!plan.core.length) return 'missingCore'
  if (isStale(plan, catalog, rows)) return 'stale'
  if (plans.filter((p) => p.heroId === plan.heroId && p.id !== plan.id && p.enabled).length >= 4)
    return 'limit'
  return null
}

export function replacePlan(plans: PersonalPlan[], input: PersonalPlan) {
  const plan = {
    ...input,
    title: input.title.trim(),
    how: input.how.trim(),
    revision: input.revision + 1,
    isDefault: input.isDefault && input.enabled
  }
  return [
    plan,
    ...plans
      .filter((p) => p.id !== plan.id)
      .map((p) =>
        plan.isDefault && p.isDefault && p.heroId === plan.heroId
          ? { ...p, isDefault: false, revision: p.revision + 1 }
          : p
      )
  ]
}

// Do not mutate stored plans when an item disappears for one patch.
export function projectGuide(guide: Guide, catalog: Catalog, rows: HeroBook['rows']): Guide | null {
  if (!guide.core.length || guide.core.some((id) => !catalog.augments[id] || !rows[id])) return null
  return {
    ...guide,
    backup: guide.backup.filter((id) => catalog.augments[id] && rows[id]),
    items: guide.items.filter((id) => catalog.items[id]),
    alternatives: guide.alternatives.filter((id) => catalog.items[id]),
    substitutions: guide.substitutions?.filter(
      (s) =>
        catalog.items[s.from] &&
        catalog.items[s.to] &&
        catalog.augments[s.augment] &&
        rows[s.augment]
    )
  }
}

export function matchGuides(book: HeroBook, plans: PersonalPlan[], catalog: Catalog): Guide[] {
  const personal = plans
    .filter((p) => p.enabled && p.heroId === book.heroId)
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
    .map((p): Guide => ({ ...p, kind: 'personal' }))
  const options = [...personal, ...book.guides]
    .map((p) => projectGuide(p, catalog, book.rows))
    .filter((p): p is Guide => !!p)
  const stats = options.find((p) => p.kind === 'stats')
  const visible = options.filter((p) => p.kind !== 'stats').slice(0, stats ? 4 : 5)
  return stats ? [...visible, stats] : visible
}

export function equippedSlots(items: number[], inventory: number[] | null) {
  if (inventory === null) return null
  const remaining = inventory.slice()
  return items.map((item) => {
    const index = remaining.indexOf(item)
    if (index < 0) return false
    remaining.splice(index, 1)
    return true
  })
}

export function adaptEquipment(guide: Guide, held: number[]) {
  if (!guide.substitutions?.length) return guide
  const first = guide.substitutions.find((s) => s.first && held.includes(s.augment))
  const items = guide.items.map((id) => {
    const rule = guide.substitutions?.find(
      (s) => !s.first && s.from === id && held.includes(s.augment) && !guide.items.includes(s.to)
    )
    return rule?.to ?? id
  })
  if (first) {
    const index = items.indexOf(first.to)
    if (index >= 0) items.splice(index, 1)
    items.unshift(first.to)
    items.splice(SLOT_LIMITS.items)
  }
  const alternatives = [...new Set([...guide.items, ...guide.alternatives])]
    .filter((id) => !items.includes(id))
    .slice(0, SLOT_LIMITS.alternatives)
  return { ...guide, items, alternatives }
}

export function resolveGuide(
  guides: Guide[],
  planId: string | null,
  held: number[],
  offered: number[] = []
) {
  const selected = guides.find((g) => g.id === planId)
  if (selected) return selected
  const authored = guides.filter((g) => g.kind !== 'stats')
  const hits = new Set<Guide>()
  for (const id of held) {
    const matching = authored.filter((g) => g.core.includes(id))
    if (matching.length === 1) hits.add(matching[0])
  }
  if (hits.size === 1) return [...hits][0]
  // A manual choice always wins. In follow mode prefer an in-progress build,
  // then a build with a core or a backup in the current hand.
  const score = (g: Guide) => {
    const missing = g.core.filter((id) => !held.includes(id))
    const count = g.core.length - missing.length
    const inHand = missing.some((id) => offered.includes(id))
    const backup = g.backup.some((id) => offered.includes(id))
    return (count > 0 ? 8 : 0) + (inHand ? 4 : 0) + (backup ? 1 : 0)
  }
  const options = authored.length ? authored : guides
  return options.slice().sort((a, b) => score(b) - score(a))[0]
}
