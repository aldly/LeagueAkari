import { adaptEquipment, matchGuides, resolveGuide } from './plans'
import { compareCards } from './recommend'
import type { Catalog, HeroBook, Match, OverlayCommand, PersonalPlan } from './types'

export function guideSession(
  match: Match,
  book: HeroBook,
  catalog: Catalog,
  plans: PersonalPlan[]
) {
  const guides = matchGuides(book, plans, catalog)
  const held = [...new Set([...match.confirmed, ...match.marked])]
  const chosen = guides.find((g) => g.id === match.planId)
  const hand = match.cards.flatMap((card) => (card.id && !card.label ? [card.id] : []))
  const active = resolveGuide(guides, match.planId, held, hand.length ? hand : match.lastHand)
  const available = chosen ? [chosen] : guides
  const choices = compareCards(match.cards, book.rows, available, held)
  const guide = active ? adaptEquipment(active, held) : undefined
  const advanced = guide?.core.filter((id) => held.includes(id)).length ?? 0
  const complete =
    !!guide && guide.kind !== 'stats' && !!guide.core.length && advanced === guide.core.length
  return { guides, held, chosen, choices, guide, advanced, complete }
}

export type GuideSession = ReturnType<typeof guideSession>

export function isDeathBoardVisible(match: Match) {
  return (
    match.dead &&
    !match.deathDismissed &&
    !match.book &&
    !match.tab &&
    !match.shop &&
    !match.cards.length
  )
}

export function changePanel(
  match: Match,
  command: OverlayCommand,
  session: GuideSession,
  catalog: Catalog
): Match | null {
  const { guides, guide } = session
  switch (command.type) {
    case 'previous':
    case 'next': {
      if (guides.length < 2) return null
      const at = guides.findIndex((g) => g.id === guide?.id)
      return {
        ...match,
        planId: guides[(at + (command.type === 'next' ? 1 : -1) + guides.length) % guides.length].id
      }
    }
    case 'choose':
      if (!guides.some((g) => g.id === command.id)) return null
      return { ...match, planId: command.id }
    case 'auto':
      return { ...match, planId: null }
    case 'mark':
      if (
        !Number.isSafeInteger(command.id) ||
        !catalog.augments[command.id] ||
        match.confirmed.includes(command.id)
      )
        return null
      return {
        ...match,
        marked: match.marked.includes(command.id)
          ? match.marked.filter((id) => id !== command.id)
          : [...match.marked, command.id]
      }
    case 'pin':
      return { ...match, book: 'pinned', cards: [], bonus: false, shop: null }
    case 'close':
      return { ...match, book: null }
    case 'dismissDeath':
      return isDeathBoardVisible(match) ? { ...match, deathDismissed: true } : null
    default:
      return null
  }
}
