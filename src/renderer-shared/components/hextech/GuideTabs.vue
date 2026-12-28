<template>
  <div class="hx-line guide-tabs">
    <button
      v-for="g in session.guides"
      :key="g.id"
      type="button"
      :aria-pressed="g.id === session.guide?.id"
      @click="emit('action', { type: 'choose', id: g.id })"
    >
      {{ title(g) }}
    </button>
    <button type="button" :disabled="!session.chosen" @click="emit('action', { type: 'auto' })">
      {{ t('hextech.follow') }}
    </button>
  </div>
</template>
<script setup lang="ts">
import type { GuideSession, OverlayCommand } from '@shared/shards/hextech'
import { useTranslation } from 'i18next-vue'

import { useGuideLabel } from './use-guide-label'

defineProps<{ session: GuideSession }>()
const emit = defineEmits<{ action: [command: OverlayCommand] }>()
const { t } = useTranslation()
const { title } = useGuideLabel()
</script>
<style scoped>
.guide-tabs {
  flex-wrap: wrap;
}
</style>
