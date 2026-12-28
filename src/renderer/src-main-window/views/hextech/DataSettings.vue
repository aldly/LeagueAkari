<template>
  <NScrollbar class="h-full">
    <div v-if="catalog" class="mx-auto flex max-w-200 flex-col gap-6 px-6 pt-4 pb-6">
      <SettingsSection :title="t('hextech.data.snapshot')" :footer="t('hextech.data.note')">
        <template #headerSuffix
          ><NTag size="small" :bordered="false" type="success"
            >{{ catalog.patch }} · #{{ catalog.seq }}</NTag
          ></template
        >
        <SettingsRow
          :label="t('hextech.data.games', { n: catalog.matches.toLocaleString() })"
          :label-description="
            t('hextech.data.span', {
              start: catalog.start.slice(0, 10),
              end: catalog.asOf.slice(0, 16).replace('T', ' ')
            })
          "
        >
          <div class="flex flex-wrap items-center gap-4">
            <div v-for="(count, key) in counts" :key="key" class="text-center">
              <b class="text-base tabular-nums">{{ count }}</b>
              <div class="text-la-fg/60 text-xs">{{ t('hextech.data.' + key) }}</div>
            </div>
          </div>
        </SettingsRow>
        <SettingsRow
          :label="t('hextech.data.source')"
          :label-description="t('hextech.data.credits')"
          control-full-line
        >
          <div class="flex flex-wrap gap-x-5 gap-y-1">
            <NButton
              v-for="link in links"
              :key="link"
              text
              type="primary"
              size="small"
              @click="api.openSource(link)"
              >{{ t('hextech.data.links.' + link) }}</NButton
            >
          </div>
        </SettingsRow>
      </SettingsSection>
      <SettingsSection :title="t('hextech.data.sync')" :footer="t('hextech.data.cache')">
        <SettingsRow
          :label="t('hextech.data.autoSync')"
          :label-description="t('hextech.data.schedule')"
        >
          <NSwitch
            size="small"
            :value="state.preferences.autoSync"
            @update:value="(autoSync) => api.configure({ autoSync })"
          />
        </SettingsRow>
        <SettingsRow
          :label="t('hextech.data.last')"
          :label-description="
            latest ? time(latest.at) + ' · ' + summary(latest) : t('hextech.data.never')
          "
        >
          <NButton
            secondary
            type="primary"
            size="small"
            :loading="state.syncing"
            @click="api.sync()"
            >{{ t('hextech.data.now') }}</NButton
          >
        </SettingsRow>
        <SettingsRow
          :label="t('hextech.data.repository')"
          :label-description="t('hextech.data.repoHint')"
          control-full-line
        >
          <div class="flex flex-wrap items-center gap-2">
            <NInput
              v-model:value="repository"
              class="max-w-80"
              size="small"
              :status="valid ? undefined : 'error'"
              clearable
              :placeholder="t('hextech.data.repoPlaceholder')"
            />
            <NButton
              size="small"
              secondary
              :disabled="
                state.syncing || !valid || repository.trim() === state.preferences.repository
              "
              @click="save"
              >{{ t('hextech.data.apply') }}</NButton
            >
          </div>
        </SettingsRow>
      </SettingsSection>
      <SettingsSection :title="t('hextech.data.history')">
        <NEmpty v-if="!state.history.length" class="py-5" :description="t('hextech.data.never')" />
        <div
          v-for="entry in rows"
          :key="entry.at"
          class="border-la-line/10 flex flex-wrap items-center gap-3 border-b px-4 py-3 text-xs tabular-nums last:border-b-0"
        >
          <span class="text-la-fg/60">{{ time(entry.at) }}</span>
          <span>{{ entry.patch }} · #{{ entry.seq }}</span>
          <span v-if="entry.source" class="text-la-fg/65">{{
            t('hextech.data.origins.' + entry.source)
          }}</span>
          <NTag
            :type="
              entry.status === 'failed' ? 'error' : entry.status === 'busy' ? 'warning' : 'success'
            "
            class="ml-auto"
            size="small"
            :bordered="false"
            >{{ summary(entry) }}</NTag
          >
        </div>
        <NPagination
          v-if="state.history.length > 10"
          v-model:page="page"
          class="justify-end p-3"
          size="small"
          :item-count="state.history.length"
          :page-size="10"
        />
      </SettingsSection>
    </div>
  </NScrollbar>
</template>
<script setup lang="ts">
import SettingsRow from '@renderer-shared/components/settings-navigation/SettingsRow.vue'
import SettingsSection from '@renderer-shared/components/settings-navigation/SettingsSection.vue'
import { useInstance } from '@renderer-shared/shards'
import { HextechRenderer } from '@renderer-shared/shards/hextech'
import { useHextechStore } from '@renderer-shared/shards/hextech/store'
import { repositoryPattern, type SyncEntry } from '@shared/shards/hextech'
import dayjs from 'dayjs'
import { useTranslation } from 'i18next-vue'
import {
  NButton,
  NEmpty,
  NInput,
  NPagination,
  NScrollbar,
  NSwitch,
  NTag,
  useMessage
} from 'naive-ui'
import { computed, ref, watch } from 'vue'

const api = useInstance(HextechRenderer)
const { state } = useHextechStore()
const { t } = useTranslation()
const message = useMessage()
const links = ['source', 'guides', 'license', 'popularity']
const repository = ref(state.preferences.repository)
const page = ref(1)
const catalog = computed(() => state.catalog)
const latest = computed(() => state.history[0])
const rows = computed(() => state.history.slice((page.value - 1) * 10, page.value * 10))
const valid = computed(() => repositoryPattern.test(repository.value.trim()))
const counts = computed(() => ({
  heroes: Object.keys(catalog.value?.heroes ?? {}).length,
  augments: Object.keys(catalog.value?.augments ?? {}).length,
  items: Object.keys(catalog.value?.items ?? {}).length,
  authors: state.authorCount
}))
const time = (value: number) => dayjs(value).format('YYYY-MM-DD HH:mm')
const summary = (entry: SyncEntry) => t('hextech.data.result.' + (entry.reason ?? entry.status))
const save = async () => {
  try {
    await api.configure({ repository: repository.value.trim() })
    message.success(t('hextech.saved'))
  } catch {
    message.error(t('hextech.error.storage'))
  }
}

watch(
  () => state.preferences.repository,
  (value) => {
    repository.value = value
  }
)
watch(latest, () => {
  page.value = 1
})
</script>
