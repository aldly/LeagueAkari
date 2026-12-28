<template>
  <NSelect
    :value="hero"
    :options="options"
    :filter="filter"
    filterable
    :render-label="label"
    :placeholder="t('hextech.heroSearch')"
    :aria-label="t('hextech.heroSearch')"
    @update:value="(v: number) => emit('select', v)"
  />
</template>
<script setup lang="ts">
import HexIcon from '@renderer-shared/components/hextech/HexIcon.vue'
import { useHextechStore } from '@renderer-shared/shards/hextech/store'
import { useTranslation } from 'i18next-vue'
import { NSelect, type SelectOption } from 'naive-ui'
import { computed, h } from 'vue'

defineProps<{ hero: number }>()
const emit = defineEmits<{ select: [value: number] }>()
const { t } = useTranslation()
const { state } = useHextechStore()
const options = computed(() =>
  Object.entries(state.catalog?.heroes ?? {})
    .map(([id, hero]) => ({
      value: +id,
      label: hero.name + ' · ' + hero.title,
      search: [hero.name, hero.title, hero.alias, hero.keywords].join(' ').toLowerCase()
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'))
)
const filter = (input: string, option: SelectOption) =>
  String(option.search).includes(input.trim().toLowerCase())
const label = (option: SelectOption) =>
  h('span', { class: 'inline-flex items-center gap-2' }, [
    h(HexIcon, { id: Number(option.value), kind: 'h', size: '21px' }),
    String(option.label)
  ])
</script>
