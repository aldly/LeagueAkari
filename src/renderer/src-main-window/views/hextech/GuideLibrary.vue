<template>
  <NScrollbar class="h-full">
    <div
      v-if="catalog && book && hero"
      class="@container mx-auto flex max-w-250 flex-col gap-4 px-6 pt-4 pb-6"
    >
      <div class="flex flex-wrap items-center gap-3">
        <HeroSelect class="max-w-64" :hero="book.heroId" @select="chooseHero" />
        <span class="text-la-fg/65 text-xs tabular-nums">
          {{ t('hextech.heroWin') }}
          <b class="text-la-fg text-sm">{{ percent(hero.wins / hero.games) }}</b> · #{{
            book.rank
          }}
          / {{ Object.keys(catalog.heroes).length }} ·
          {{ t('hextech.games', { n: hero.games.toLocaleString() }) }}
        </span>
        <NButton
          v-if="store.state.match && store.state.match.heroId !== book.heroId"
          size="small"
          secondary
          @click="chooseHero(store.state.match.heroId)"
        >
          {{ t('hextech.current') }}
        </NButton>
      </div>
      <NAlert v-if="store.state.plansProtected" type="warning">{{
        t('hextech.error.protected')
      }}</NAlert>
      <div class="flex flex-col items-start gap-4 @2xl:flex-row">
        <div class="box-border w-full shrink-0 @2xl:w-52">
          <div class="mb-2 flex items-center justify-between gap-2">
            <span class="text-la-fg/65 text-xs">{{ t('hextech.slotsUsed', { n: enabled }) }}</span>
            <NButton
              size="small"
              type="primary"
              secondary
              :disabled="store.state.plansProtected"
              @click="start()"
            >
              <template #icon><NIcon :component="Add" /></template>
              {{ t('hextech.create') }}
            </NButton>
          </div>
          <div class="grid grid-cols-2 gap-1.5 @2xl:grid-cols-1">
            <button
              v-for="g in options"
              :key="g.id"
              type="button"
              class="route focus-visible:ring-la-accent flex min-w-0 cursor-pointer items-center gap-2 rounded-xl border-0 px-2.5 py-2 text-left text-[inherit] outline-hidden focus-visible:ring-2"
              :class="
                g.id === selected?.id
                  ? 'bg-la-accent/10 text-la-accent'
                  : 'bg-la-card hover:bg-la-tint/5 text-la-fg'
              "
              :aria-pressed="g.id === selected?.id"
              @click="selectedId = g.id"
            >
              <HexIcon v-if="g.core.length" :id="g.core[0]" kind="a" size="32px" />
              <NIcon v-else size="32" :component="DocumentTextOutline" />
              <div class="flex min-w-0 flex-col gap-0.5">
                <b class="truncate text-sm">{{ title(g) }}</b>
                <span class="text-la-fg/60 truncate text-xs"
                  >{{ source(g)
                  }}<template v-if="g.kind === 'personal'">
                    ·
                    {{
                      t(
                        'hextech.' +
                          (g.isDefault ? 'default' : visible.has(g.id) ? 'enabled' : 'draft')
                      )
                    }}</template
                  ></span
                >
              </div>
            </button>
          </div>
          <div class="text-la-fg/55 mt-2 text-xs/5">{{ t('hextech.cap') }}</div>
        </div>
        <section v-if="selected" class="bg-la-card box-border w-full min-w-0 flex-1 rounded-2xl">
          <header class="border-la-line/10 flex flex-wrap items-center gap-2 border-b px-4 py-3">
            <div class="mr-auto min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <strong class="text-base">{{ title(selected) }}</strong>
                <NTag
                  v-if="visible.has(selected.id) && !stale"
                  type="success"
                  size="small"
                  :bordered="false"
                  >{{ t('hextech.inMatch') }}</NTag
                >
                <NTag v-if="stale" type="warning" size="small" :bordered="false">{{
                  t(visible.has(selected.id) ? 'hextech.partial' : 'hextech.stale')
                }}</NTag>
              </div>
              <div class="text-la-fg/60 mt-1 flex flex-wrap items-center gap-2 text-xs">
                {{ source(selected) }}
                <NButton
                  v-if="selected.video"
                  text
                  type="primary"
                  size="tiny"
                  @click="api.openSource(selected.video)"
                >
                  <template #icon><NIcon :component="PlayCircleOutline" /></template
                  >{{ t('hextech.video') }}
                </NButton>
              </div>
            </div>
            <NButton
              size="small"
              secondary
              :disabled="store.state.plansProtected"
              @click="start(selected)"
              >{{ t('hextech.copy') }}</NButton
            >
            <NButton
              v-if="personal"
              size="small"
              secondary
              type="primary"
              @click="start(personal, true)"
              >{{ t('hextech.edit') }}</NButton
            >
            <NPopconfirm v-if="personal" @positive-click="remove">
              <template #trigger
                ><NButton size="small" secondary type="error" :aria-label="t('hextech.delete')"
                  ><NIcon :component="TrashOutline" /></NButton
              ></template>
              {{ t('hextech.confirmDelete', { title: personal.title }) }}
            </NPopconfirm>
          </header>
          <div
            v-if="personal"
            class="border-la-line/10 flex flex-wrap items-center gap-4 border-b px-4 py-2"
          >
            <label class="inline-flex items-center gap-2 text-sm"
              ><NSwitch
                :disabled="busy"
                :value="personal.enabled"
                size="small"
                @update:value="(enabled) => update({ enabled })"
              />{{ t('hextech.enabled') }}</label
            >
            <NCheckbox
              :disabled="busy || !personal.enabled"
              :checked="personal.isDefault"
              @update:checked="(isDefault) => update({ isDefault })"
              >{{ t('hextech.makeDefault') }}</NCheckbox
            >
          </div>
          <div v-if="stale" class="text-la-fg/65 px-4 pt-3 text-xs">
            {{ t(visible.has(selected.id) ? 'hextech.partialNote' : 'hextech.staleNote') }}
          </div>
          <div class="flex flex-col gap-4 p-4">
            <div v-for="slot in SLOTS" :key="slot" class="flex items-start gap-2">
              <div class="text-la-fg/60 min-w-14 shrink-0 pt-1 text-xs">
                {{ t('hextech.slots.' + slot) }}
              </div>
              <div
                v-if="selected[slot].length"
                class="grid min-w-0 flex-1 grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-x-2 gap-y-3"
              >
                <NPopover
                  v-for="(id, index) in selected[slot]"
                  :key="index + '-' + id"
                  :width="265"
                  :delay="80"
                  placement="top"
                  :disabled="!isAugmentSlot(slot) || !catalog.augments[id]"
                >
                  <template #trigger>
                    <div
                      class="flex min-w-0 items-center gap-2 text-[13px]"
                      :class="{ 'cursor-help': isAugmentSlot(slot) }"
                    >
                      <span v-if="slot === 'items'" class="text-la-fg/45 text-xs">{{
                        index + 1
                      }}</span>
                      <HexIcon :kind="isAugmentSlot(slot) ? 'a' : 'i'" :id="id" size="30px" />
                      <div class="min-w-0 leading-snug">
                        <div class="truncate" :title="entry(slot, id)?.name">
                          {{ entry(slot, id)?.name || '#' + id }}
                        </div>
                        <div v-if="isAugmentSlot(slot)" class="text-la-fg/60 text-xs tabular-nums">
                          <template v-if="book.rows[id]"
                            >{{ percent(book.rows[id].win) }} · #{{ book.rows[id].rank }}</template
                          >
                          <template v-else>{{ t('hextech.stale') }}</template>
                        </div>
                      </div>
                    </div>
                  </template>
                  <Insight :id="id" :book="book" :guide="selected" />
                </NPopover>
              </div>
              <span v-else class="text-la-fg/40">—</span>
            </div>
            <div class="bg-la-tint/5 rounded-xl px-3 py-2 text-[13px]/6">
              <b>{{ t('hextech.how') }}</b>
              <div class="wrap-anywhere whitespace-pre-line">{{ detail(selected) }}</div>
              <div v-if="selected.avoid" class="text-la-fg/70">
                {{ t('hextech.avoid') }} {{ selected.avoid }}
              </div>
              <div v-for="rule in selected.substitutions" :key="rule.augment" class="text-la-fg/70">
                {{ catalog.augments[rule.augment]?.name }} ·
                {{
                  t(rule.first ? 'hextech.prioritize' : 'hextech.swap', {
                    from: catalog.items[rule.from]?.name,
                    to: catalog.items[rule.to]?.name
                  })
                }}
              </div>
            </div>
          </div>
        </section>
        <NEmpty v-else class="my-8" :description="t('hextech.none')" />
      </div>
      <div class="text-la-fg/55 text-xs/5">{{ t('hextech.metricsNote') }}</div>
    </div>
    <NSpin v-else class="m-8" />
  </NScrollbar>
  <PlanEditor v-if="editor" :plan="editor" @close="editor = null" @saved="onSaved" />
</template>
<script setup lang="ts">
import HexIcon from '@renderer-shared/components/hextech/HexIcon.vue'
import Insight from '@renderer-shared/components/hextech/Insight.vue'
import { useGuideLabel } from '@renderer-shared/components/hextech/use-guide-label'
import { useHeroBook } from '@renderer-shared/shards/hextech/use-hero-book'
import {
  isAugmentSlot,
  isStale,
  matchGuides,
  percent,
  SLOTS,
  type Guide,
  type PersonalPlan,
  type Slot
} from '@shared/shards/hextech'
import { Add, DocumentTextOutline, PlayCircleOutline, TrashOutline } from '@vicons/ionicons5'
import { useTranslation } from 'i18next-vue'
import {
  NAlert,
  NButton,
  NCheckbox,
  NEmpty,
  NIcon,
  NPopconfirm,
  NPopover,
  NScrollbar,
  NSpin,
  NSwitch,
  NTag,
  useMessage
} from 'naive-ui'
import { computed, ref, shallowRef } from 'vue'

import HeroSelect from './HeroSelect.vue'
import PlanEditor from './PlanEditor.vue'

const { t } = useTranslation()
const message = useMessage()
const { book, store, api } = useHeroBook()
const { title, source, detail } = useGuideLabel()
const selectedId = ref('')
const busy = ref(false)
const editor = shallowRef<PersonalPlan | null>(null)
const catalog = computed(() => store.state.catalog)
const hero = computed(() => book.value && catalog.value?.heroes[book.value.heroId])
const plans = computed(() => store.state.plans.filter((p) => p.heroId === book.value?.heroId))
const enabled = computed(() => plans.value.filter((p) => p.enabled).length)
const options = computed<Guide[]>(() => [
  ...plans.value.map((p) => ({ ...p, kind: 'personal' as const })),
  ...(book.value?.guides ?? [])
])
const selected = computed(
  () =>
    options.value.find((g) => g.id === selectedId.value) ??
    options.value.find((g) => g.isDefault) ??
    options.value[0]
)
const personal = computed(() => plans.value.find((p) => p.id === selected.value?.id))
const stale = computed(
  () => selected.value && catalog.value && isStale(selected.value, catalog.value, book.value?.rows)
)
const visible = computed(
  () =>
    new Set(
      catalog.value && book.value
        ? matchGuides(book.value, plans.value, catalog.value).map((g) => g.id)
        : []
    )
)

const entry = (slot: Slot, id: number) =>
  isAugmentSlot(slot) ? catalog.value?.augments[id] : catalog.value?.items[id]

const chooseHero = (id: number) => {
  selectedId.value = ''
  store.chosenHero = id
}

const start = (from?: Guide | PersonalPlan, edit = false) => {
  if (!book.value) return
  if (edit && from && 'revision' in from) {
    editor.value = structuredClone(from)
    return
  }
  const name = from && 'kind' in from ? title(from) : from?.title
  editor.value = {
    id: crypto.randomUUID(),
    heroId: book.value.heroId,
    title: name ? t('hextech.duplicate', { title: name }).slice(0, 18) : '',
    how: from?.how ?? '',
    core: from?.core.slice() ?? [],
    backup: from?.backup.slice() ?? [],
    items: from?.items.slice() ?? [],
    alternatives: from?.alternatives.slice() ?? [],
    isDefault: false,
    enabled: false,
    revision: 0
  }
}

const update = async (changes: Partial<PersonalPlan>) => {
  if (!personal.value || busy.value) return
  busy.value = true
  try {
    const error = await api.save({ ...personal.value, ...changes })
    if (error) message.warning(t('hextech.error.' + error))
  } catch {
    message.error(t('hextech.error.storage'))
  } finally {
    busy.value = false
  }
}

const remove = async () => {
  if (!personal.value) return
  const error = await api.remove(personal.value).catch(() => 'storage')
  if (error) message.error(t('hextech.error.' + error))
  else selectedId.value = ''
}

const onSaved = (plan: PersonalPlan) => {
  chooseHero(plan.heroId)
  selectedId.value = plan.id
  editor.value = null
  message.success(t('hextech.saved'))
}
</script>
<style scoped>
.route {
  font-family: inherit;
  transition: background-color 0.16s;
}
</style>
