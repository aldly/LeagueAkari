<template>
  <NModal
    :show="true"
    preset="card"
    :title="t('hextech.' + (plan.revision ? 'edit' : 'create'))"
    :mask-closable="false"
    :closable="!busy"
    :close-on-esc="!busy"
    class="max-w-[min(740px,94vw)]"
    @close="emit('close')"
    @esc="emit('close')"
  >
    <NScrollbar style="max-height: calc(100vh - 188px)">
      <div v-if="catalog" class="flex flex-col gap-3 px-1.5">
        <div class="grid grid-cols-2 gap-3">
          <label class="flex flex-col gap-1"
            >{{ t('hextech.hero')
            }}<HeroSelect :hero="draft.heroId" @select="(id) => (draft.heroId = id)"
          /></label>
          <label class="flex flex-col gap-1"
            >{{ t('hextech.planName')
            }}<NInput
              v-model:value="draft.title"
              :maxlength="18"
              show-count
              :placeholder="t('hextech.titleHint')"
          /></label>
        </div>
        <NInput
          v-model:value="draft.how"
          type="textarea"
          :maxlength="120"
          show-count
          :autosize="{ minRows: 2, maxRows: 3 }"
          :placeholder="t('hextech.howHint')"
        />
        <div class="grid grid-cols-2 gap-2">
          <div
            v-for="slot in SLOTS"
            :key="slot"
            class="min-w-0 rounded-xl px-3 py-2"
            :class="
              active === slot
                ? 'bg-la-accent/10 ring-la-accent/35 ring-1 ring-inset'
                : 'bg-la-tint/5'
            "
          >
            <button
              type="button"
              class="flex w-full cursor-pointer justify-between border-0 bg-transparent p-0 text-left font-[inherit]"
              :class="active === slot ? 'text-la-accent' : 'text-la-fg'"
              @click="selectSlot(slot)"
            >
              <b>{{ t('hextech.slots.' + slot) }}</b>
              <span class="text-xs">{{ draft[slot].length }} / {{ SLOT_LIMITS[slot] }} ＋</span>
            </button>
            <div class="mt-1.5 flex min-h-7 flex-wrap items-center gap-1">
              <NPopover v-for="(id, i) in draft[slot]" :key="id + '-' + i" trigger="click">
                <template #trigger>
                  <button
                    type="button"
                    class="cursor-pointer rounded-md border-0 bg-transparent p-0"
                    :aria-label="entry(slot, id)?.name || '#' + id"
                    :class="{
                      'ring-2 ring-amber-500':
                        !entry(slot, id) || (isAugmentSlot(slot) && book && !book.rows[id])
                    }"
                  >
                    <HexIcon :kind="isAugmentSlot(slot) ? 'a' : 'i'" :id="id" size="29px" />
                  </button>
                </template>
                <div class="flex flex-col gap-2">
                  <strong>{{ entry(slot, id)?.name || '#' + id }}</strong>
                  <NButton size="tiny" :disabled="i === 0" @click="move(slot, i)">{{
                    t('hextech.earlier')
                  }}</NButton>
                  <NButton size="tiny" type="error" secondary @click="draft[slot].splice(i, 1)">{{
                    t('hextech.remove')
                  }}</NButton>
                </div>
              </NPopover>
              <NButton v-if="!draft[slot].length" text size="tiny" @click="selectSlot(slot)">{{
                t('hextech.add')
              }}</NButton>
            </div>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <strong class="shrink-0">{{ t('hextech.slots.' + active) }}</strong>
          <NInput
            v-model:value="search"
            clearable
            size="small"
            :placeholder="t('hextech.search')"
          />
          <NSelect
            v-if="augments"
            v-model:value="tier"
            size="small"
            class="max-w-28"
            :options="tierOptions"
          />
        </div>
        <div class="text-la-fg/55 text-xs">{{ t('hextech.orderHint') }}</div>
        <div class="bg-la-tint/5 rounded-xl p-1.5">
          <NScrollbar :key="active + search + tier" style="height: 155px">
            <div class="grid grid-cols-3 gap-1">
              <button
                v-for="row in pool"
                :key="row.id"
                type="button"
                class="text-la-fg enabled:hover:bg-la-tint/10 flex min-w-0 cursor-pointer items-center gap-2 rounded-lg border-0 bg-transparent p-1.5 text-left font-[inherit] text-xs disabled:cursor-default disabled:opacity-45"
                :disabled="
                  draft[active].length >= SLOT_LIMITS[active] || row.used || row.unavailable
                "
                :title="row.hint"
                @click="draft[active].push(row.id)"
              >
                <HexIcon :kind="augments ? 'a' : 'i'" :id="row.id" size="27px" />
                <div class="min-w-0">
                  <div class="truncate">{{ row.name }}</div>
                  <div v-if="row.caption" class="text-la-fg/55 truncate text-[11px]">
                    {{ row.caption }}
                  </div>
                </div>
              </button>
            </div>
            <NEmpty v-if="!pool.length" class="my-6" :description="t('hextech.noResults')" />
          </NScrollbar>
        </div>
        <NAlert v-if="error" type="warning">{{ t('hextech.error.' + error) }}</NAlert>
      </div>
    </NScrollbar>
    <template #footer>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <NCheckbox v-model:checked="draft.isDefault" class="mr-auto">{{
          t('hextech.makeDefault')
        }}</NCheckbox>
        <NButton :disabled="busy" @click="emit('close')">{{ t('hextech.cancel') }}</NButton>
        <NButton :disabled="busy" secondary @click="save(false)">{{
          t('hextech.saveDraft')
        }}</NButton>
        <NButton :disabled="busy || !book" type="primary" @click="save(true)">{{
          t('hextech.saveEnable')
        }}</NButton>
      </div>
    </template>
  </NModal>
</template>

<script setup lang="ts">
import HexIcon from '@renderer-shared/components/hextech/HexIcon.vue'
import { useHeroBook } from '@renderer-shared/shards/hextech/use-hero-book'
import {
  SLOT_LIMITS,
  SLOTS,
  TIERS,
  isAugmentSlot,
  percent,
  validatePlan,
  type PersonalPlan,
  type Slot
} from '@shared/shards/hextech'
import { useTranslation } from 'i18next-vue'
import {
  NAlert,
  NButton,
  NCheckbox,
  NEmpty,
  NInput,
  NModal,
  NPopover,
  NScrollbar,
  NSelect
} from 'naive-ui'
import { computed, reactive, ref, toRaw } from 'vue'

import HeroSelect from './HeroSelect.vue'

const { plan } = defineProps<{ plan: PersonalPlan }>()
const emit = defineEmits<{ close: []; saved: [value: PersonalPlan] }>()
const { t } = useTranslation()
const draft = reactive(structuredClone(toRaw(plan)))
const { book, store, api } = useHeroBook(() => draft.heroId)
const catalog = computed(() => store.state.catalog)
const busy = ref(false)
const error = ref('')
const search = ref('')
const active = ref<Slot>('core')
const tier = ref('all')
const tierOptions = computed(() =>
  ['all', ...TIERS].map((value) => ({ value, label: t('hextech.tiers.' + value) }))
)
const augments = computed(() => isAugmentSlot(active.value))
const pool = computed(() => {
  const entries = augments.value ? catalog.value?.augments : catalog.value?.items
  const used = new Set([...draft.core, ...draft.backup])
  const query = search.value.trim().toLowerCase()
  return Object.entries(entries ?? {})
    .flatMap(([key, item]) => {
      const id = +key
      const aug = augments.value ? catalog.value?.augments[id] : undefined
      if (aug && tier.value !== 'all' && aug.tier !== tier.value) return []
      if (![key, item.name, aug?.effect].join(' ').toLowerCase().includes(query)) return []
      const stat = book.value?.rows[id]
      const unavailable = !!aug && !stat
      const caption = aug
        ? t('hextech.tiers.' + aug.tier) +
          ' · ' +
          (!stat ? t('hextech.stale') : stat.games < 3000 ? t('hextech.low') : percent(stat.win))
        : ''
      const rank = stat ? (stat.games >= 3000 ? stat.win : stat.games / 3000 - 1) : -2
      return [
        {
          id,
          name: item.name,
          used: !!aug && used.has(id),
          unavailable,
          caption,
          hint: item.name + ' ' + (aug?.effect ?? ''),
          rank
        }
      ]
    })
    .sort((a, b) => (augments.value ? b.rank - a.rank : 0) || a.name.localeCompare(b.name, 'zh-CN'))
})

const entry = (slot: Slot, id: number) =>
  isAugmentSlot(slot) ? catalog.value?.augments[id] : catalog.value?.items[id]

const selectSlot = (slot: Slot) => {
  if (augments.value !== isAugmentSlot(slot)) search.value = ''
  active.value = slot
}

const move = (slot: Slot, i: number) => {
  if (i > 0) draft[slot].splice(i - 1, 0, ...draft[slot].splice(i, 1))
}

const save = async (enabled: boolean) => {
  if (!catalog.value || busy.value) return
  const value = { ...structuredClone(toRaw(draft)), enabled, isDefault: enabled && draft.isDefault }
  error.value = validatePlan(value, store.state.plans, catalog.value, book.value?.rows) ?? ''
  if (error.value) return
  busy.value = true
  try {
    error.value = (await api.save(value)) ?? ''
    if (!error.value) emit('saved', value)
  } catch {
    error.value = 'storage'
  } finally {
    busy.value = false
  }
}
</script>
