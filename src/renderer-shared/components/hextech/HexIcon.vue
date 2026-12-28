<template>
  <span
    class="hex-icon"
    :class="{ round: kind !== 'i' }"
    :data-tier="tier"
    :style="{ width: size, height: size }"
    :title="entry?.name"
  >
    <img v-if="path" :src="path" :alt="entry?.name || ''" draggable="false" @error="onError" />
    <span v-else>{{ entry?.name.slice(0, 1) || '?' }}</span>
  </span>
</template>

<script setup lang="ts">
import { useHextechStore } from '@renderer-shared/shards/hextech/store'
import { GTIMG_BASE_URL } from '@shared/data-sources/gtimg/urls'
import { computed, ref, watch } from 'vue'
const {
  kind,
  id,
  size = '28px'
} = defineProps<{ kind: 'h' | 'a' | 'i'; id: number; size?: string }>()
const { state } = useHextechStore()
const fallback = ref(0)
const entry = computed(() =>
  kind === 'h'
    ? state.catalog?.heroes[id]
    : kind === 'i'
      ? state.catalog?.items[id]
      : state.catalog?.augments[id]
)
const tier = computed(() => (kind === 'a' ? state.catalog?.augments[id]?.tier : undefined))
const path = computed(() => {
  if (!entry.value?.icon || fallback.value > 1) return ''
  if (fallback.value) return GTIMG_BASE_URL + 'images/lol/act/img/' + entry.value.icon
  return 'akari://hextech/' + kind + id + '?v=' + state.catalog?.digest.slice(0, 10)
})
const onError = () => {
  fallback.value++
}
watch(entry, () => {
  fallback.value = 0
})
</script>

<style scoped>
.hex-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  vertical-align: middle;
  background: color-mix(in srgb, var(--la-color-tint) 10%, transparent);
  border-radius: 20%;
  overflow: hidden;
}
.round {
  border-radius: 50%;
}
.hex-icon[data-tier] {
  box-shadow: inset 0 0 0 1px #ffffff20;
  color: white;
}
.hex-icon[data-tier='silver'] {
  background: #424c5b;
}
.hex-icon[data-tier='gold'] {
  background: #58452e;
}
.hex-icon[data-tier='prismatic'] {
  background: linear-gradient(135deg, #395572, #514273);
}
img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
