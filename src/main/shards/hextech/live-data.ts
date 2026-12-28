import {
  type Catalog,
  type Match,
  type OverlayCommand,
  type Preferences,
  isDeathBoardVisible
} from '@shared/shards/hextech'
import { z } from 'zod'

const identity = z.object({
  riotId: z.string().nullish(),
  riotIdGameName: z.string().nullish(),
  riotIdTagLine: z.string().nullish(),
  summonerName: z.string().nullish()
})
const excludedModes = {
  isSpectating: z.literal(false).optional(),
  isSpectator: z.literal(false).optional(),
  isCoopVsAI: z.literal(false).optional(),
  isTutorial: z.literal(false).optional()
}
const liveSchema = z.object({
  ...excludedModes,
  gameData: z.object({
    ...excludedModes,
    gameMode: z.literal('KIWI'),
    gameTime: z.number()
  }),
  activePlayer: identity,
  allPlayers: z.array(
    identity.extend({
      championName: z.string().optional(),
      rawChampionName: z.string().optional(),
      isDead: z.boolean(),
      level: z.int().positive(),
      isBot: z.literal(false).optional(),
      items: z
        .array(z.object({ itemID: z.int().positive(), count: z.int().nonnegative().optional() }))
        .nullish()
        .catch(null),
      summonerSpells: z
        .record(z.string(), z.object({ rawDisplayName: z.string().optional() }))
        .nullish()
        .catch(null)
    })
  )
})

function riotId(data: z.infer<typeof identity>) {
  const combined =
    data.riotIdGameName && data.riotIdTagLine ? data.riotIdGameName + '#' + data.riotIdTagLine : ''
  if (combined && data.riotId && data.riotId !== combined) return null
  return combined || data.riotId || ''
}

function spellKey(text: string) {
  const name = text.replace(/^ARAM_/i, '').toLowerCase()
  return name === 'ability_selfaoe_doublecast' ? 'echocast' : name
}

export function readLiveGame(raw: unknown, catalog: Catalog) {
  const parsed = liveSchema.safeParse(raw)
  if (!parsed.success) return null
  const { activePlayer, allPlayers, gameData } = parsed.data
  const riot = riotId(activePlayer)
  if (riot === null || (!riot && !activePlayer.summonerName)) return null
  const players = allPlayers.filter((row) =>
    riot
      ? riotId(row) === riot
      : riotId(row) !== null && row.summonerName === activePlayer.summonerName
  )
  if (players.length !== 1) return null
  const me = players[0]
  const internal = me.rawChampionName?.split('_').pop()?.toLowerCase()
  const heroes = Object.entries(catalog.heroes)
  const hero =
    heroes.find(([, h]) => internal && h.alias.toLowerCase() === internal) ??
    heroes.find(([, h]) => me.championName && [h.alias, h.name, h.title].includes(me.championName))
  if (!hero) return null
  const keys = new Set(
    Object.values(me.summonerSpells ?? {}).flatMap((spell) => {
      const key = spell.rawDisplayName?.match(/Augment_(.+)_DisplayName$/i)?.[1]
      return key ? [spellKey(key)] : []
    })
  )
  const confirmed = Object.entries(catalog.augments)
    .filter(([, a]) => a.internal && keys.has(spellKey(a.internal)))
    .map(([id]) => +id)
  const inventory =
    me.items?.flatMap((item) => {
      const alias = 120000 + item.itemID
      const id = !catalog.items[item.itemID] && catalog.items[alias] ? alias : item.itemID
      return Array<number>(Math.min(6, item.count ?? 1)).fill(id)
    }) ?? null
  return {
    heroId: +hero[0],
    level: me.level,
    dead: me.isDead,
    inventory,
    confirmed,
    seconds: gameData.gameTime
  }
}

export function onKeys(
  match: Match,
  keys: number,
  previous: number,
  preferences: Preferences,
  paging = false
) {
  const pressed = keys & ~previous
  const tab = !!(keys & 1)
  const blocked = !!(keys & (4 | 64))
  const shift = !!(keys & 32)
  let book = preferences.manual ? match.book : null
  // Opening the manual can itself change paging registration. A repeated key
  // snapshot with a modifier held must not undo the click that pinned it.
  if (pressed & 4 || (book === 'hold' && (blocked || !(keys & 2)))) book = null
  else if (preferences.manual && !blocked && !tab) {
    if (pressed & 2) book = book === 'pinned' ? null : 'hold'
    else if (!book && previous & 1 && keys & 2) book = 'hold'
  }
  let command: OverlayCommand | undefined
  if (
    !blocked &&
    !(previous & 24) &&
    ((keys & 24) === 8 || (keys & 24) === 16) &&
    // A reserved Shift combination arrives once as WM_HOTKEY. Its raw and
    // async readings must never trigger a second switch.
    !(paging && shift) &&
    (tab ? preferences.tab : shift && (book || match.cards.length > 0 || match.shop))
  ) {
    command = { type: keys & 8 ? 'previous' : 'next' }
  }
  const dismiss = !!(pressed & 4) && preferences.death && !tab && isDeathBoardVisible(match)
  return { next: { ...match, tab, book, deathDismissed: match.deathDismissed || dismiss }, command }
}
