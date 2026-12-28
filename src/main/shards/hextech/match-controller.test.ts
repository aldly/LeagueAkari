import { type Observation, type Snapshot, guideSession } from '@shared/shards/hextech'
import { observable, runInAction } from 'mobx'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GameClientMain } from '../game-client'
import type { LeagueClientMain } from '../league-client'
import type { AkariLogger } from '../logger-factory'
import type { HextechOverlayWindow } from '../window-manager/hextech-overlay/window'
import type { DataLoader } from './data-loader'
import { HextechLibrary } from './library'
import { MatchController } from './match-controller'
import { HextechState, preferencesSchema } from './state'

const native = vi.hoisted(() => ({
  send: (_event: Observation) => {},
  update: vi.fn(),
  stop: vi.fn()
}))
vi.mock('./observer', () => ({
  GameObserver: class {
    constructor(_: unknown, receive: typeof native.send) {
      native.send = receive
    }
    update = native.update
    stop = native.stop
  }
}))

function setup() {
  vi.useFakeTimers()
  const state = new HextechState()
  state.preferences = { ...state.preferences, enabled: true }
  const gameflow = observable({
    phase: 'InProgress',
    session: { map: { gameMode: 'KIWI' }, gameData: { gameId: 88, queue: { id: 0, gameMode: '' } } }
  })
  const names = ['精密', '急速', '破甲', '魔法']
  const data: Snapshot = {
    schema: 1,
    patch: '16.24',
    seq: 1,
    asOf: '',
    start: '',
    digest: '',
    matches: 2000,
    heroes: {
      1: {
        name: '安妮',
        title: '黑暗之女',
        alias: 'Annie',
        keywords: '',
        icon: '',
        wins: 5000,
        games: 10000
      }
    },
    augments: Object.fromEntries(
      names.map((name, i) => [
        i + 1,
        { name, internal: 'a' + i, icon: '', effect: '', tier: 'gold' as const }
      ])
    ),
    items: { 10: { name: '沙漏', icon: '' } },
    counts: { 1: { 1: [5000, 2500], 2: [5000, 2600], 3: [5000, 2700], 4: [5000, 2800] } },
    equipment: { 1: { main: [10], alternatives: [], conditional: [] } }
  }
  const library = new HextechLibrary(data, {
    events: {},
    festivals: [],
    guides: [1, 2].map((id) => ({
      id: 'route' + id,
      kind: 'author',
      heroId: 1,
      title: names[id - 1],
      items: [10],
      core: [id],
      alternatives: [],
      backup: [],
      how: ''
    }))
  })
  state.catalog = library.catalog
  const player = {
    riotId: 'test#1',
    level: 8,
    isDead: false,
    championName: '安妮',
    items: [{ itemID: 10 }]
  }
  const live = {
    gameData: { gameTime: 320, gameMode: 'KIWI' },
    activePlayer: { riotId: player.riotId },
    allPlayers: [player]
  }
  const request = vi.fn().mockResolvedValue({ data: live })
  const overlay = { show: vi.fn(), hide: vi.fn(), close: vi.fn(), press: vi.fn() }
  const controller = new MatchController(
    state,
    { library } as DataLoader,
    { api: { getAllGameData: request } } as unknown as GameClientMain,
    { data: { gameflow } } as unknown as LeagueClientMain,
    overlay as unknown as HextechOverlayWindow,
    {} as AkariLogger
  )
  const read = () => guideSession(state.match!, library.book(1)!, library.catalog, [])
  const key = (keys: number, generation = 1, focus = true) =>
    native.send({ type: 'keys', generation, keys, area: focus ? [0, 0, 1920, 1080] : [0, 0, 0, 0] })
  const cards = names
    .slice(1)
    .map((title, i) => ({ title, x: i / 4, y: 0.2, w: 0.21, h: 0.55, footer: 0.8 }))
  const hand = (generation = 1) => native.send({ type: 'frame', generation, cards, shop: null })
  controller.start()
  return { state, controller, read, key, hand, gameflow, live, request, overlay }
}

afterEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
})

describe.runIf(process.platform === 'win32')('live overlay lifecycle', () => {
  it.each([2400, 3270])(
    'confirms Mayhem from the live API when queue %i shares the ARAM map',
    async (id) => {
      const { state, controller, gameflow, live } = setup()
      try {
        runInAction(() => {
          gameflow.session.map.gameMode = 'ARAM'
          gameflow.session.gameData.queue.id = id
          gameflow.session.gameData.gameId++
        })
        await vi.advanceTimersByTimeAsync(0)
        expect(state.match?.heroId).toBe(1)
        live.gameData.gameMode = 'ARAM'
        await vi.advanceTimersByTimeAsync(750)
        expect(state.match).toBeNull()
        expect(native.stop).toHaveBeenCalled()
      } finally {
        controller.dispose()
      }
    }
  )

  it('keeps the latest confirmed hand on Tab, ignores late readings and shares a pinned choice with the shop', async () => {
    const { state, controller, read, key, hand, overlay } = setup()
    try {
      await vi.advanceTimersByTimeAsync(0)
      key(0)
      hand()
      expect(state.match?.deal).toBe(0)
      hand()
      hand()
      expect(state.match?.deal).toBe(1)
      expect(read().guide?.id).toBe('route2')
      key(1, 2)
      expect(native.update).toHaveBeenLastCalledWith(16 | 32)
      expect(state.match?.cards).toHaveLength(0)
      expect(read().guide?.id).toBe('route2')
      key(1 | 8, 2)
      expect(state.match?.planId).toBe('route1')
      key(0, 3)
      hand(2)
      hand(2)
      expect(state.match?.cards).toHaveLength(0)
      const shop = { x: 0.3, y: 0.2, w: 0.5, h: 0.6, covered: false }
      const showShop = () => native.send({ type: 'frame', generation: 3, cards: [], shop })
      showShop()
      showShop()
      expect(state.match?.shop).toEqual(shop)
      expect(read().guide?.id).toBe('route1')
      key(32 | 16, 3)
      expect(state.match?.planId).toBe('route2')
      expect(controller.command({ type: 'pin' })).toBe(true)
      expect(state.match).toMatchObject({ book: 'pinned', shop: null })
      expect(read().guide?.id).toBe('route2')
      key(0, 4, false)
      expect(overlay.hide).toHaveBeenCalled()
      expect(controller.command({ type: 'auto' })).toBe(false)
      expect(state.match).toMatchObject({ tab: false, shop: null, book: null, cards: [] })
    } finally {
      controller.dispose()
    }
  })

  it('uses a visible scoreboard without physical Tab, and processes a registered shortcut only once', async () => {
    const { state, controller, key, read } = setup()
    try {
      await vi.advanceTimersByTimeAsync(0)
      key(0)
      const first = read().guide?.id
      const board = (keys: number, paging = true) =>
        native.send({
          type: 'keys',
          keys,
          area: [0, 0, 3440, 1440],
          generation: 2,
          visual: true,
          paging
        })
      const page = (generation = 2) => native.send({ type: 'page', generation, direction: 1 })
      board(1, false)
      expect(native.update).toHaveBeenLastCalledWith(16 | 32)
      expect(state.match?.tab).toBe(true)
      expect(state.controls.scoreboard).toBe('image')
      board(1)
      board(1 | 32 | 16)
      page(1)
      expect(state.match?.planId).toBeNull()
      page()
      const selected = state.match?.planId
      expect(selected).toBeTruthy()
      expect(selected).not.toBe(first)
      board(1 | 32 | 16)
      board(1)
      expect(state.match?.planId).toBe(selected)
      expect(state.controls.switching).toBe('registered')
      key(0, 3)
      expect(state.match?.tab).toBe(false)
      expect(state.controls.registration).toBe('inactive')
      expect(native.update.mock.lastCall?.[0] & 32).toBe(0)
      page(3)
      expect(state.match?.planId).toBe(selected)
    } finally {
      controller.dispose()
    }
  })

  it('releases paging after a panel closes or the game blurs, and falls back if registration fails', async () => {
    const { state, controller, key, hand } = setup()
    try {
      await vi.advanceTimersByTimeAsync(0)
      key(0)
      hand()
      hand()
      expect(native.update.mock.lastCall?.[0] & 32).toBe(32)
      native.send({
        type: 'keys',
        keys: 32 | 16,
        area: [0, 0, 3440, 1440],
        generation: 1,
        conflict: true
      })
      expect(state.match?.planId).toBeTruthy()
      expect(state.controls).toMatchObject({ registration: 'busy', switching: 'keyboard' })
      key(0)
      controller.command({ type: 'pin' })
      expect(native.update).toHaveBeenLastCalledWith(32)
      native.send({ type: 'keys', keys: 0, area: [0, 0, 3440, 1440], generation: 1, paging: true })
      expect(state.controls.registration).toBe('ready')
      const id = state.match?.planId
      key(0, 2, false)
      expect(native.update.mock.lastCall?.[0] & 32).toBe(0)
      expect(state.controls.registration).toBe('inactive')
      native.send({ type: 'page', generation: 2, direction: -1 })
      expect(state.match?.planId).toBe(id)
      key(0, 3)
      runInAction(() => {
        state.preferences = { ...state.preferences, shiftPaging: false }
      })
      controller.command({ type: 'pin' })
      expect(native.update).toHaveBeenLastCalledWith(0)
      key(32 | 8, 3)
      expect(state.match?.planId).not.toBe(id)
    } finally {
      controller.dispose()
    }
  })

  it('preserves saved display options from before compatibility mode was introduced', () => {
    const old = { ...new HextechState().preferences, enabled: true, death: false, volume: 17 }
    const { shiftPaging, ...saved } = old
    expect(preferencesSchema.parse(saved)).toEqual({ ...saved, shiftPaging: true })
    expect(preferencesSchema.parse({ ...old, shiftPaging: false }).shiftPaging).toBe(false)
  })

  it('keeps rapid arrow taps distinct across the scoreboard, held and pinned handbook', async () => {
    const { state, controller, key, read } = setup()
    try {
      await vi.advanceTimersByTimeAsync(0)
      key(0)
      const first = read().guide?.id
      key(1, 2)
      key(1 | 16, 2)
      const second = state.match?.planId
      expect(second).toBeTruthy()
      expect(second).not.toBe(first)
      key(1 | 16, 2)
      expect(state.match?.planId).toBe(second)
      key(1, 2)
      key(1 | 8, 2)
      expect(state.match?.planId).toBe(first)
      key(0, 3)
      key(2, 4)
      key(2 | 32 | 16, 4)
      expect(state.match).toMatchObject({ planId: second, book: 'hold' })
      expect(controller.command({ type: 'pin' })).toBe(true)
      key(0, 5)
      key(32 | 8, 5)
      expect(state.match).toMatchObject({ planId: first, book: 'pinned' })
    } finally {
      controller.dispose()
    }
  })

  it('accepts presses only from the focused match and ignores the scoreboard and stale windows', async () => {
    const { controller, key, overlay } = setup()
    const press = (generation: number) =>
      native.send({ type: 'press', generation, target: '123', x: 0.98, y: 0.35, at: Date.now() })

    try {
      await vi.advanceTimersByTimeAsync(0)
      press(1)
      key(0)
      press(1)
      expect(overlay.press).toHaveBeenCalledTimes(1)
      expect(overlay.press).toHaveBeenCalledWith(
        '123',
        expect.objectContaining({ x: 0.98, y: 0.35 })
      )
      key(1, 2)
      press(2)
      key(0, 3)
      press(1)
      key(0, 4, false)
      press(4)
      expect(overlay.press).toHaveBeenCalledTimes(1)
      key(0, 5)
      controller.command({ type: 'pin' })
      press(5)
      expect(overlay.press).toHaveBeenCalledTimes(2)
    } finally {
      controller.dispose()
    }
  })

  it('dismisses the board for one death, including across panels and a brief reconnect', async () => {
    const { state, controller, key, live, request } = setup()
    try {
      await vi.advanceTimersByTimeAsync(0)
      key(0)
      expect(controller.command({ type: 'dismissDeath' })).toBe(false)
      live.allPlayers[0].isDead = true
      await vi.advanceTimersByTimeAsync(750)
      expect(controller.command({ type: 'dismissDeath' })).toBe(true)
      expect(controller.command({ type: 'dismissDeath' })).toBe(false)
      key(1, 2)
      key(0, 3)
      key(2, 4)
      key(0, 5)
      await vi.advanceTimersByTimeAsync(750)
      expect(state.match).toMatchObject({ dead: true, deathDismissed: true })
      request.mockRejectedValueOnce(new Error('disconnected'))
      await vi.advanceTimersByTimeAsync(750 + 1800)
      key(0)
      expect(state.match).toMatchObject({ dead: true, deathDismissed: true })
      live.allPlayers[0].isDead = false
      await vi.advanceTimersByTimeAsync(750)
      live.allPlayers[0].isDead = true
      await vi.advanceTimersByTimeAsync(750)
      expect(state.match).toMatchObject({ dead: true, deathDismissed: false })
      key(4)
      expect(state.match?.deathDismissed).toBe(true)
    } finally {
      controller.dispose()
    }
  })

  it('closes on a transport failure, resumes only manual choices and clears them for a different game', async () => {
    const { state, controller, key, hand, request, live, gameflow, overlay } = setup()
    try {
      await vi.advanceTimersByTimeAsync(0)
      key(0)
      hand()
      hand()
      controller.command({ type: 'choose', id: 'route2' })
      controller.command({ type: 'mark', id: 2 })
      expect(state.match?.inventory).toEqual([10])
      request.mockRejectedValueOnce(new Error('disconnected'))
      await vi.advanceTimersByTimeAsync(750)
      expect(state.match).toBeNull()
      expect(native.stop).toHaveBeenCalled()
      expect(overlay.close).toHaveBeenCalled()
      live.gameData.gameTime += 3
      live.allPlayers[0].items = []
      await vi.advanceTimersByTimeAsync(1800)
      expect(state.match).toMatchObject({
        planId: 'route2',
        marked: [2],
        lastHand: [2, 3, 4],
        inventory: [],
        cards: [],
        confirmed: []
      })
      runInAction(() => {
        gameflow.session.gameData.gameId++
      })
      await vi.advanceTimersByTimeAsync(0)
      expect(state.match).toMatchObject({ planId: null, marked: [], lastHand: [] })
      runInAction(() => {
        gameflow.session.map.gameMode = 'ARAM'
      })
      await vi.advanceTimersByTimeAsync(2000)
      expect(state.match).toBeNull()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      controller.dispose()
    }
  })
})
