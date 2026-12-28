<template>
  <div
    class="flex items-center gap-1"
    role="group"
    tabindex="0"
    :aria-label="t('hextech.appearance.layout')"
    @keydown.left.stop.prevent="step(-1)"
    @keydown.right.stop.prevent="step(1)"
  >
    <NButton size="small" quaternary :aria-label="t('hextech.previous')" @click="step(-1)"
      >‹</NButton
    >
    <NSelect
      class="w-35!"
      size="small"
      :value="layout"
      :options="options"
      @update:value="(value) => api.configure({ layout: value })"
    />
    <NButton size="small" quaternary :aria-label="t('hextech.next')" @click="step(1)">›</NButton>
  </div>
</template>
<script setup lang="ts">
import { useInstance } from '@renderer-shared/shards'
import { HextechRenderer } from '@renderer-shared/shards/hextech'
import { useHextechStore } from '@renderer-shared/shards/hextech/store'
import { LAYOUTS } from '@shared/shards/hextech'
import { useTranslation } from 'i18next-vue'
import { NButton, NSelect } from 'naive-ui'
import { computed } from 'vue'

const { t } = useTranslation()
const api = useInstance(HextechRenderer)
const { state } = useHextechStore()
const layout = computed(() => state.preferences.layout)
const options = computed(() =>
  LAYOUTS.map((value) => ({ value, label: t('hextech.layouts.' + value) }))
)
const step = (offset: number) => {
  const current = LAYOUTS.indexOf(layout.value)
  void api.configure({ layout: LAYOUTS[(current + offset + LAYOUTS.length) % LAYOUTS.length] })
}
</script>
