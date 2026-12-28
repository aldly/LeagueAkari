import {
  type Match,
  type Observation,
  type OverlayCommand,
  type Preferences,
  TitleReader,
  changePanel,
  guideSession,
  matchGuides,
  newMatch,
  newShortcutStatus,
  openingFestival,
  readFestival
} from '@shared/shards/hextech'
import { reaction, runInAction } from 'mobx'

import type { GameClientMain } from '../game-client'
import type { LeagueClientMain } from '../league-client'
import type { AkariLogger } from '../logger-factory'
import type { HextechOverlayWindow } from '../window-manager/hextech-overlay/window'
import type { DataLoader } from './data-loader'
import { onKeys, readLiveGame } from './live-data'
import { GameObserver } from './observer'
import type { HextechState } from './state'

export class MatchController {
  private readonly _observer: GameObserver
  private _dispose?: () => void
  private _timer?: NodeJS.Timeout
  private _session?: AbortController
  private _reader?: TitleReader
  private _seconds = 0
  private _interrupted?: { time: number; match: Match }
  private _generation = -1
  private _keys = 0
  private _focused = false
  private _lastEvent = ''
  private _lastShop = ''
  private _lastBonus = false
  private _dealKey = ''

  constructor(
    private readonly _state: HextechState,
    private readonly _data: DataLoader,
    private readonly _game: GameClientMain,
    private readonly _client: LeagueClientMain,
    private readonly _overlay: HextechOverlayWindow,
    logger: AkariLogger
  ) {
    this._observer = new GameObserver(
      logger,
      (event) => this._receive(event),
      () => {
        this._blur()
        runInAction(() => {
          this._state.status = 'error'
        })
      },
      () => this._overlay.controlsHandle
    )
  }

  start() {
    if (process.platform !== 'win32') {
      runInAction(() => {
        this._state.status = 'unsupported'
      })
      return
    }
    this._dispose = reaction(
      () => {
        const { phase, session } = this._client.data.gameflow
        if (!this._state.preferences.enabled) return 'off'
        if (phase !== 'InProgress' && phase !== 'Reconnect' && phase !== 'GameStart')
          return 'waiting'
        // A Mayhem queue may share the ordinary ARAM map. Live Client Data must
        // still confirm KIWI before the observer or overlay can start.
        const queue = session?.gameData?.queue
        const mode = queue?.gameMode || session?.map?.gameMode
        if (mode && mode !== 'KIWI' && queue?.id !== 2400 && queue?.id !== 3270) return 'waiting'
        return 'live-' + (session?.gameData?.gameId ?? '')
      },
      (mode) => {
        this._stop()
        if (mode === 'off' || mode === 'waiting') {
          runInAction(() => {
            this._state.status = mode
          })
        } else {
          this._session = new AbortController()
          void this._poll(this._session.signal)
        }
      },
      { fireImmediately: true }
    )
  }

  private _canRegisterPaging(live: Match, p: Preferences) {
    if (!this._focused || !p.shiftPaging) return false
    const panel = live.tab
      ? p.tab
      : live.book
        ? p.manual
        : live.shop
          ? p.shop
          : live.cards.length > 0 && (p.cards || p.banner)
    if (!panel) return false
    const library = this._data.library
    const book = library.book(live.heroId)
    return !!book && matchGuides(book, this._state.plans, library.catalog).length > 1
  }

  private _flags(p: Preferences) {
    const live = this._state.match
    if (!live) return 0
    // Keep sampling the header while the scoreboard is open. Otherwise a
    // visually detected board would turn off its own close detection.
    const input = (p.tab && !live.book ? 16 : 0) | (this._canRegisterPaging(live, p) ? 32 : 0)
    if (live.book || live.tab) return input
    return (
      input |
      (p.cards || p.banner || p.events ? 1 : 0) |
      (p.shop ? 2 : 0) |
      (p.events && (!live.festival || live.festival.inferred) && this._seconds < 105 ? 4 : 0) |
      (p.events ? 8 : 0)
    )
  }

  async _poll(signal: AbortSignal) {
    try {
      const { data } = await this._game.api.getAllGameData({
        signal: AbortSignal.any([signal, AbortSignal.timeout(1600)])
      })
      if (signal.aborted) return
      const library = this._data.library
      const live = readLiveGame(data, library.catalog)
      if (!live) {
        this._interrupted = undefined
        this._reset()
        return
      }
      const { seconds, ...player } = live
      const previous = this._state.match
      const fresh = previous?.heroId !== player.heroId || seconds + 8 < this._seconds
      if (fresh) this._reset()
      this._seconds = seconds
      const match = this._state.match ?? newMatch(live.heroId)
      if (fresh) {
        this._reader = new TitleReader(library.catalog, library.archive.events)
        const resume = this._interrupted
        this._interrupted = undefined
        if (
          resume &&
          resume.match.heroId === live.heroId &&
          seconds >= resume.time - 2 &&
          seconds <= resume.time + 20
        ) {
          const { marked, planId, festival, lastHand, deal, deathDismissed } = resume.match
          Object.assign(match, { marked, planId, festival, lastHand, deal, deathDismissed })
        } else {
          runInAction(() => {
            this._state.controls = newShortcutStatus()
          })
          match.planId =
            this._state.plans.find((p) => p.heroId === live.heroId && p.enabled && p.isDefault)
              ?.id ?? null
        }
      }
      const pref = this._state.preferences
      this._publish({
        ...match,
        ...player,
        deathDismissed: player.dead && match.deathDismissed,
        book: pref.manual ? match.book : null,
        festival: pref.events ? match.festival : null,
        bonus: pref.events && match.bonus,
        shop: pref.shop ? match.shop : null,
        cards: pref.cards || pref.banner || pref.events ? match.cards : []
      })
      this._observer.update(this._flags(pref))
    } catch {
      if (!signal.aborted) {
        // Stop observation immediately. A brief transport failure must not discard manual choices.
        if (this._state.match) this._interrupted = { time: this._seconds, match: this._state.match }
        this._reset()
      }
    } finally {
      if (!signal.aborted)
        this._timer = setTimeout(() => void this._poll(signal), this._state.match ? 750 : 1800)
    }
  }

  private _publish(match: Match) {
    runInAction(() => {
      this._state.match = match
    })
  }

  private _blur() {
    this._focused = false
    this._keys = 0
    this._overlay.hide()
    this._reader?.read([])
    this._lastShop = ''
    this._lastEvent = ''
    const match = this._state.match
    this._lastBonus = false
    this._releasePaging()
    if (match)
      this._publish({ ...match, tab: false, book: null, cards: [], bonus: false, shop: null })
  }

  private _releasePaging() {
    if (this._state.controls.registration === 'ready') {
      runInAction(() => {
        this._state.controls = { ...this._state.controls, registration: 'inactive' }
      })
    }
  }

  private _page(command: OverlayCommand, registered: boolean) {
    const switched = this.command(command)
    runInAction(() => {
      this._state.controls = {
        ...this._state.controls,
        switching: switched ? (registered ? 'registered' : 'keyboard') : 'single'
      }
    })
  }

  private _receive(event: Observation) {
    const match = this._state.match
    if (!match) return
    const preferences = this._state.preferences
    if (event.type === 'ready') {
      runInAction(() => {
        this._state.status = event.ocr ? 'active' : 'noOcr'
      })
      return
    }
    if (event.type === 'keys') {
      this._generation = event.generation
      const [x, y, width, height] = event.area
      if (!width || !height) {
        this._blur()
        this._observer.update(this._flags(preferences))
        return
      }
      if (!this._focused) {
        this._focused = true
        this._keys = event.keys
      }
      this._overlay.show({ x, y, width, height })
      const { next, command } = onKeys(match, event.keys, this._keys, preferences, event.paging)
      this._keys = event.keys
      runInAction(() => {
        const status = this._state.controls
        // A frame of the old board can remain after physical Tab is released.
        const physical = !event.visual || (match.tab && status.scoreboard === 'keyboard')
        this._state.controls = {
          scoreboard:
            next.tab && preferences.tab ? (physical ? 'keyboard' : 'image') : status.scoreboard,
          switching: status.switching,
          registration: event.paging
            ? 'ready'
            : event.conflict || status.registration === 'busy'
              ? 'busy'
              : 'inactive'
        }
      })
      if (next.tab || next.book) {
        next.cards = []
        next.bonus = false
        this._lastBonus = false
        this._lastShop = ''
        this._lastEvent = ''
        next.shop = null
        this._reader?.read([])
      }
      this._publish(next)
      if (command) this._page(command, false)
      this._observer.update(this._flags(preferences))
      return
    }
    if (!this._focused || event.generation !== this._generation) return
    if (event.type === 'press') {
      if (!match.tab) this._overlay.press(event.target, event)
      return
    }
    if (event.type === 'page') {
      if (
        (event.direction === -1 || event.direction === 1) &&
        this._state.controls.registration === 'ready' &&
        this._canRegisterPaging(match, preferences)
      ) {
        this._page({ type: event.direction === 1 ? 'next' : 'previous' }, true)
      }
      return
    }
    if (match.tab || match.book) return
    const events = this._data.library.archive.festivals
    if (event.type === 'event') {
      if (!preferences.events || (match.festival && !match.festival.inferred)) return
      const found = readFestival(event.message, events)
      if (found && found.name === this._lastEvent) this._publish({ ...match, festival: found })
      this._lastEvent = found?.name ?? ''
      return
    }

    const shopKey = event.shop ? [event.shop.x, event.shop.y].join('/') : ''
    const shop =
      preferences.shop && this._lastShop === shopKey && event.shop && !event.shop.covered
        ? event.shop
        : null
    this._lastShop = shopKey
    const frames = preferences.cards || preferences.banner || preferences.events ? event.cards : []
    const cards = this._reader?.read(frames) ?? []
    for (const [i, card] of cards.entries()) {
      const old = match.cards[i]
      if (old && old.id === card.id && card.id !== null) card.footer = old.footer
    }
    const bonus = preferences.events && !!event.bonus && this._lastBonus && cards.length === 3
    this._lastBonus = !!event.bonus
    const kda = bonus ? events.find((event) => event.name === 'K/DA') : undefined
    const festival =
      kda && (!match.festival || match.festival.inferred)
        ? { name: kda.name, rule: kda.rule }
        : (match.festival ??
          (preferences.events ? openingFestival(cards, match.level, this._seconds, events) : null))
    const key = cards.map((c) => c.id ?? 0).join('/')
    let deal = match.deal
    if (!cards.length) this._dealKey = ''
    else if (cards.every((c) => c.id) && key !== this._dealKey) {
      this._dealKey = key
      deal++
    }
    const lastHand =
      cards.length && cards.every((c) => c.id)
        ? cards.flatMap((c) => (c.id && !c.label ? [c.id] : []))
        : match.lastHand
    this._publish({ ...match, deal, shop, cards, festival, bonus, lastHand })
    if (!!match.shop !== !!shop || !!match.cards.length !== !!cards.length) {
      this._observer.update(this._flags(preferences))
    }
  }

  command(command: OverlayCommand) {
    const match = this._state.match
    if (!match || !this._focused) return false
    const library = this._data.library
    const catalog = library.catalog
    const book = library.book(match.heroId)
    if (!book) return false
    if (!command || (command.type === 'pin' && !this._state.preferences.manual)) return false
    const session = guideSession(match, book, catalog, this._state.plans)
    const next = changePanel(match, command, session, catalog)
    if (!next) return false
    if (next.book && !match.book) {
      this._reader?.read([])
      this._lastShop = this._lastEvent = ''
      this._lastBonus = false
    }
    this._publish(next)
    this._observer.update(this._flags(this._state.preferences))
    return true
  }

  private _reset() {
    this._observer.stop()
    this._overlay.close()
    this._focused = false
    this._generation = -1
    this._reader = undefined
    this._lastShop = this._dealKey = this._lastEvent = ''
    this._lastBonus = false
    this._seconds = this._keys = 0
    this._releasePaging()
    runInAction(() => {
      this._state.match = null
      this._state.status = 'waiting'
    })
  }

  private _stop() {
    this._session?.abort()
    clearTimeout(this._timer)
    this._interrupted = undefined
    this._reset()
  }

  dispose() {
    this._dispose?.()
    this._stop()
  }
}
