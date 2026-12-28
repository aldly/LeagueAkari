import { type Catalog, DEFAULT_PREFERENCES, newMatch } from '@shared/shards/hextech'
import { describe, expect, it } from 'vitest'

import { onKeys, readLiveGame } from './live-data'

const catalog: Catalog = {
  patch: '16.24',
  seq: 29,
  digest: '',
  start: '',
  asOf: '',
  matches: 3,
  heroes: {
    119: {
      name: '德莱文',
      alias: 'Draven',
      title: '荣耀行刑官',
      icon: '',
      wins: 1,
      games: 2,
      keywords: ''
    }
  },
  augments: {
    3018: { internal: 'ARAM_BigShot', tier: 'prismatic', name: '大腕', effect: '', icon: '' },
    2062: {
      internal: 'Ability_SelfAOE_DoubleCast',
      tier: 'prismatic',
      name: '回响施放',
      effect: '',
      icon: ''
    }
  },
  items: { 3031: { name: '无尽之刃', icon: '' }, 126697: { name: '狂妄', icon: '' } }
}
const player = {
  riotId: 'local#abc',
  summonerName: 'local',
  championName: '德莱文',
  rawChampionName: 'game_character_displayname_Draven',
  isDead: false,
  level: 6,
  isBot: false,
  items: [{ itemID: 3031 }, { itemID: 6697 }],
  summonerSpells: {
    summonerSpellOne: { rawDisplayName: 'GeneratedTip_Spell_Augment_BigShot_DisplayName' },
    summonerSpellTwo: {
      rawDisplayName: 'GeneratedTip_SummonerSpell_Augment_ARAM_EchoCast_DisplayName'
    }
  }
}
const frame = {
  activePlayer: { riotIdGameName: 'local', riotIdTagLine: 'abc' },
  allPlayers: [{ ...player, riotId: 'other#123', level: 15 }, player],
  gameData: { gameMode: 'KIWI', gameTime: 420 }
}

describe('local live game identity', () => {
  it('keeps the player when an optional inventory or spell field is incomplete', () => {
    const partial = {
      ...player,
      items: [{ itemID: null }],
      summonerSpells: { summonerSpellOne: null }
    }
    expect(readLiveGame({ ...frame, allPlayers: [partial] }, catalog)).toMatchObject({
      heroId: 119,
      inventory: null,
      confirmed: []
    })
    const sold = { ...player, items: [{ itemID: 3031, count: 0 }] }
    expect(readLiveGame({ ...frame, allPlayers: [sold] }, catalog)?.inventory).toEqual([])
  })

  it('takes only the local bag and explicit active augment identifiers, including CN equipment aliases', () => {
    expect(readLiveGame(frame, catalog)).toEqual({
      heroId: 119,
      level: 6,
      dead: false,
      inventory: [3031, 126697],
      confirmed: [2062, 3018],
      seconds: 420
    })
  })
  it('leaves the inventory unknown instead of inferring a purchase and does not treat missing spells as held', () => {
    expect(
      readLiveGame(
        {
          ...frame,
          allPlayers: [
            { ...player, championName: 'Draven', items: undefined, summonerSpells: undefined }
          ]
        },
        catalog
      )
    ).toMatchObject({ inventory: null, confirmed: [] })
    expect(
      readLiveGame({ ...frame, allPlayers: [{ ...player, items: [] }] }, catalog)?.inventory
    ).toEqual([])
  })
  it('ignores a different mode, spectators, bots, missing or conflicting local identities and ambiguous players', () => {
    for (const data of [
      { gameData: { ...frame.gameData, gameMode: 'ARAM' } },
      { gameData: { ...frame.gameData, isSpectating: true } },
      { gameData: { ...frame.gameData, isTutorial: true } },
      { isSpectator: true },
      { isCoopVsAI: true },
      { allPlayers: [{ ...player, isBot: true }] },
      { activePlayer: {} },
      { activePlayer: { ...frame.activePlayer, riotId: 'other#123' } },
      { allPlayers: [player, player] },
      { activePlayer: { summonerName: 'local' } }
    ])
      expect(readLiveGame({ ...frame, ...data }, catalog)).toBeNull()
  })
})

describe('in-game hotkeys', () => {
  const p = DEFAULT_PREFERENCES
  const match = newMatch(119)
  it('allows one switch per arrow press and no bare, opposite or modified hotkeys', () => {
    expect(onKeys(match, 1 | 16, 1, p).command).toEqual({ type: 'next' })
    expect(onKeys(match, 1 | 16, 1 | 16, p).command).toBeUndefined()
    for (const keys of [8, 32 | 8, 1 | 8 | 16, 1 | 8 | 64, 1 | 32 | 8 | 64])
      expect(onKeys(match, keys, 0, p).command).toBeUndefined()
    expect(onKeys(match, 1 | 8, 0, { ...p, tab: false }).command).toBeUndefined()
    const shop = { ...match, shop: { x: 0.75, y: 0.12, w: 0.25, h: 0.72 } }
    expect(onKeys(shop, 32 | 8, 32, p).command).toEqual({ type: 'previous' })
    expect(onKeys(shop, 32 | 8, 32, p, true).command).toBeUndefined()
    expect(onKeys(match, 1 | 32 | 8, 1 | 32, p).command).toEqual({ type: 'previous' })
    expect(onKeys(match, 1 | 32 | 8, 1 | 32, p, true).command).toBeUndefined()
    expect(onKeys(match, 1 | 8, 1, p, true).command).toEqual({ type: 'previous' })
    expect(onKeys({ ...match, book: 'pinned' }, 32 | 8, 32, p).command).toEqual({
      type: 'previous'
    })
    expect(onKeys({ ...match, book: 'hold' }, 2 | 32 | 16, 2 | 32, p).command).toEqual({
      type: 'next'
    })
  })
  it('holds the handbook, releases it, hides a pinned one by Esc or tilde and always pauses for the scoreboard', () => {
    const held = onKeys(match, 2, 0, p).next
    expect(held.book).toBe('hold')
    expect(onKeys(held, 0, 2, p).next.book).toBeNull()
    for (const key of [4, 2])
      expect(onKeys({ ...match, book: 'pinned' }, key, 0, p).next.book).toBeNull()
    expect(onKeys(match, 2, 0, { ...p, manual: false }).next.book).toBeNull()
    expect(onKeys(match, 1, 0, { ...p, tab: false }).next.tab).toBe(true)
    const duringTab = onKeys({ ...match, tab: true }, 1 | 2, 1, p).next
    expect(duringTab.book).toBeNull()
    expect(onKeys(duringTab, 2, 1 | 2, p).next.book).toBe('hold')
  })
  it('keeps a mouse-pinned handbook open on modifier and registration updates', () => {
    const pinned = { ...match, book: 'pinned' as const }
    expect(onKeys(pinned, 64, 0, p).next.book).toBe('pinned')
    expect(onKeys(pinned, 64, 64, p, true).next.book).toBe('pinned')
    expect(onKeys(pinned, 64 | 2, 64, p).next.book).toBe('pinned')
    expect(onKeys(pinned, 4, 4, p, true).next.book).toBe('pinned')
    expect(onKeys(pinned, 64 | 4, 64, p).next.book).toBeNull()
    expect(onKeys(match, 64 | 2, 64, p).next.book).toBeNull()
  })

  it('only dismisses the visible death board and never the board behind a different panel', () => {
    const dead = { ...match, dead: true }
    expect(onKeys(dead, 4, 0, p).next.deathDismissed).toBe(true)
    expect(onKeys(dead, 4, 4, p).next.deathDismissed).toBe(false)
    expect(onKeys(dead, 4, 0, { ...p, death: false }).next.deathDismissed).toBe(false)
    expect(onKeys({ ...dead, book: 'pinned' }, 4, 0, p).next).toMatchObject({
      book: null,
      deathDismissed: false
    })
    expect(onKeys({ ...dead, tab: true }, 1 | 4, 1, p).next.deathDismissed).toBe(false)
    expect(
      onKeys({ ...dead, shop: { x: 0, y: 0, w: 0.4, h: 0.7 } }, 4, 0, p).next.deathDismissed
    ).toBe(false)
  })
})
