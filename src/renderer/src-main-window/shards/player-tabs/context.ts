export const PLAYER_TABS_RENDERER_NAMESPACE = 'player-tabs-renderer'

export interface SearchResult {
  puuid: string
  gameName: string
  tagLine: string
  profileIconId: number
  sgpServerId: string
  privacy: string
  summonerLevel: number
}

export interface MatchHistoryInitParams {
  collectByChampionId?: number
  collectByPosition?: string
  expectedCount?: number
}

export interface InitParams {
  matchHistory?: MatchHistoryInitParams
}

export interface CreateTabOptions {
  setCurrent?: boolean
  initParams?: InitParams
}
