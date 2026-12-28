<template>
  <SetupInAppScope />
  <OverlayScene
    v-if="state.match && book && book.heroId === state.match.heroId"
    :match="state.match"
    :book="book"
    :prefs="state.preferences"
    :layer="layer"
    @action="api.command($event)"
  />
</template>
<script setup lang="ts">
import OverlayScene from '@renderer-shared/components/hextech/OverlayScene.vue'
import { useColorThemeAttr } from '@renderer-shared/composables/useColorThemeAttr'
import { useAppCommonStore } from '@renderer-shared/shards/app-common/store'
import { useHextechStore } from '@renderer-shared/shards/hextech/store'
import { useHeroBook } from '@renderer-shared/shards/hextech/use-hero-book'
import { SetupInAppScope } from '@renderer-shared/shards/setup-in-app-scope/setup-in-app-scope-component'
import type { Rect } from '@shared/shards/hextech'
import { useEventListener, useMutationObserver } from '@vueuse/core'
import { onMounted, onScopeDispose, watch } from 'vue'

import { useControlPress } from './use-control-press'

const layer =
  new URLSearchParams(location.search).get('layer') === 'controls' ? 'controls' : 'surface'
const app = useAppCommonStore()
const { state } = useHextechStore()
const { book, api } = useHeroBook(() => state.match?.heroId)
useColorThemeAttr(() => app.resolvedTheme)

const observed = new Set<Element>()
let last = ''
const update = () => {
  const targets =
    state.match && !state.match.tab
      ? Array.from(document.querySelectorAll('[data-interactive], [data-hit-extension]'))
      : []
  for (const element of observed) {
    if (!targets.includes(element)) {
      sizes.unobserve(element)
      observed.delete(element)
    }
  }

  const regions: Rect[] = []
  for (const target of targets) {
    if (!observed.has(target)) {
      observed.add(target)
      sizes.observe(target)
    }
    const bounds = target.getBoundingClientRect()
    const x = Math.max(0, bounds.left)
    const y = Math.max(0, bounds.top)
    const w = Math.min(innerWidth, bounds.right) - x
    const h = Math.min(innerHeight, bounds.bottom) - y
    if (w > 0 && h > 0)
      regions.push({ x: x / innerWidth, y: y / innerHeight, w: w / innerWidth, h: h / innerHeight })
  }
  const key = JSON.stringify(regions)
  if (last === key) return
  last = key
  void api.setHitRegions(regions)
}
const sizes = new ResizeObserver(update)
if (layer === 'controls') {
  useControlPress(api, () => !!state.match && !state.match.tab)
  onMounted(update)
  onScopeDispose(() => sizes.disconnect())
  watch(() => state.match?.tab, update, { flush: 'post' })
  useMutationObserver(document.body, update, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['data-interactive', 'class', 'style']
  })
  useEventListener(window, 'resize', update)
  useEventListener(document, 'visibilitychange', update)
}
</script>
<style>
html,
body,
#app {
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: transparent;
  margin: 0;
  padding: 0;
  user-select: none;
}
body {
  font-family: 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
}
</style>
