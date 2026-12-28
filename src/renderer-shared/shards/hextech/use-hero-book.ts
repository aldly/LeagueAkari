import { useInstance } from '@renderer-shared/shards'
import type { HeroBook } from '@shared/shards/hextech'
import { computed, shallowRef, watch } from 'vue'

import { HextechRenderer } from '.'
import { useHextechStore } from './store'

export function useHeroBook(getHero?: () => number | undefined) {
  const store = useHextechStore()
  const api = useInstance(HextechRenderer)
  const book = shallowRef<HeroBook | null>(null)
  const heroId = computed(() => {
    if (getHero) return getHero()
    const heroes = store.state.catalog?.heroes
    const requested = store.chosenHero ?? store.state.match?.heroId ?? 119
    return heroes?.[requested] ? requested : Number(Object.keys(heroes ?? {})[0])
  })

  watch(
    [heroId, () => store.state.catalog],
    async ([id, catalog], _, onCleanup) => {
      let aborted = false
      onCleanup(() => {
        aborted = true
      })
      book.value = null
      if (!id || !catalog) return
      const current = await api.book(id)
      if (!aborted) book.value = current
    },
    { immediate: true }
  )

  return { book, store, api }
}
