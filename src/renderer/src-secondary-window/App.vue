<template>
  <div class="flex h-full min-h-(--la-app-min-height) min-w-(--la-app-min-width) flex-col">
    <SetupInAppScope />
    <SecondaryWindowTitlebar />
    <ActivityView class="h-0 min-h-0 flex-1" />
  </div>
</template>

<script setup lang="ts">
import { SetupInAppScope } from '@renderer-shared/shards/setup-in-app-scope/setup-in-app-scope-component'
import { useTitle } from '@vueuse/core'
import { useTranslation } from 'i18next-vue'

import ActivityView from './activity/ActivityView.vue'
import SecondaryWindowTitlebar from './components/SecondaryWindowTitlebar.vue'

const { t } = useTranslation()
useTitle(() => t('activity.title'))
</script>
