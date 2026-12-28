<template>
  <TabbedPage v-if="store.state.catalog" :tabs="tabs" route-name="hextech" default-tab="guides" />
  <NEmpty v-else class="mt-12" :description="t('hextech.data.unavailable')" />
</template>

<script setup lang="ts">
import { useHextechStore } from '@renderer-shared/shards/hextech/store'
import { Book, ColorPalette, PlayCircle, Server } from '@vicons/ionicons5'
import { useTranslation } from 'i18next-vue'
import { NEmpty } from 'naive-ui'
import { computed } from 'vue'

import TabbedPage, { type TabConfig } from '@main-window/components/TabbedPage.vue'
import GuideLibrary from './GuideLibrary.vue'
import DisplaySettings from './DisplaySettings.vue'
import Preview from './Preview.vue'
import DataSettings from './DataSettings.vue'

const store = useHextechStore()
const { t } = useTranslation()
const tabs = computed<TabConfig[]>(() => [
  { key: 'guides', name: t('hextech.guides'), icon: Book, component: GuideLibrary },
  { key: 'display', name: t('hextech.display'), icon: ColorPalette, component: DisplaySettings },
  { key: 'preview', name: t('hextech.preview'), icon: PlayCircle, component: Preview },
  { key: 'data', name: t('hextech.data.name'), icon: Server, component: DataSettings }
])
</script>
