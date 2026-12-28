import {
  type MainWindowNavigationOptions,
  type MainWindowTargetId,
  mainWindowTargets
} from './main-window'
import type { NavigationTargetGroup } from './types'

export type MainWindowTarget = {
  window: 'main-window'
  targetId: MainWindowTargetId
  payload?: MainWindowNavigationOptions
}

export type NavigationTargetAddress = MainWindowTarget

function searchableTargets(groups: readonly NavigationTargetGroup<MainWindowTargetId>[]) {
  return groups.flatMap(({ groupKeys, targets }) =>
    targets
      .filter((target) => target.searchable !== false)
      .map((target) => ({
        address: { window: 'main-window' as const, targetId: target.id },
        groupKeys,
        labelKey: target.labelKey,
        descriptionKey: target.descriptionKey,
        keywordKeys: target.keywordKeys
      }))
  )
}

const mainWindowSearchTargets = searchableTargets(mainWindowTargets)

export function getSearchableNavigationTargets() {
  return mainWindowSearchTargets
}

export type { MainWindowNavigationOptions, MainWindowTargetId }
