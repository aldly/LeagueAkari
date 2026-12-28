<template>
  <div
    class="pick"
    :class="[
      prefs.effects,
      { sample: preview, core: choice.core, best: choice.best, hoverable: prefs.hover }
    ]"
    :style="position"
  >
    <div v-if="preview && augment" class="card-face">
      <div class="gem"><HexIcon :id="choice.row?.id ?? 0" kind="a" size="35cqw" /></div>
      <b>{{ augment.name }}</b>
      <span>{{ t('hextech.tiers.' + augment.tier) }}</span>
      <div class="copy">{{ augment.effect }}</div>
    </div>
    <template v-if="choice.row">
      <template v-if="prefs.effects !== 'off'">
        <div v-if="choice.core" class="beam">
          <i v-if="prefs.effects === 'full'" v-for="i in 6" :key="i" :style="{ '--n': i }" />
        </div>
        <div v-if="choice.best" class="arrow" />
        <div v-if="choice.best && choice.core && prefs.effects === 'full'" class="burst" />
      </template>
      <div class="placement">
        <span v-if="choice.core" class="core-mark">◆</span>
        <strong>#{{ choice.row.rank }}</strong
        ><span> / {{ choice.row.pool }}</span>
        <span v-if="choice.row.games < 3000" class="warning">{{ t('hextech.low') }}</span>
        <span v-if="choice.best && prefs.effects === 'off'" class="best-mark">★</span>
      </div>
      <div
        class="summary"
        :class="[prefs.layout, { outside: !fits }]"
        :style="{ '--win': percent(choice.row.win) }"
      >
        <div class="metric win">
          <div class="score">
            <HexIcon v-if="prefs.portrait" kind="h" :id="heroId" size="1.12em" />
            <b>{{ percent(choice.row.win) }}</b>
          </div>
          <span>{{ t('hextech.win') }}</span>
        </div>
        <div v-for="key in comparisons" :key="key" class="metric delta">
          <b :class="sign(choice.row[key])">{{ delta(choice.row[key]) }}</b>
          <span>{{ t('hextech.' + key) }}</span>
        </div>
        <div v-if="prefs.layout === 'samples'" class="count">
          {{ t('hextech.games', { n: choice.row.games.toLocaleString() }) }}
        </div>
        <div v-if="prefs.layout === 'meter'" class="scale" />
      </div>
      <div
        v-if="choice.reason !== 'none' && choice.reason !== 'held'"
        class="why"
        :class="{ low: !fits }"
      >
        {{ t('hextech.reason.' + choice.reason)
        }}<span v-if="choice.title"> · {{ choice.title }}</span>
      </div>
      <div v-else-if="choice.reason === 'held'" class="why" :class="{ low: !fits }">
        {{ t('hextech.reason.held') }}
      </div>
    </template>
    <div v-else-if="choice.card.label" class="event">
      {{ t('hextech.reward') }} · {{ choice.card.label }}
    </div>
    <div v-else-if="choice.card.id" class="event">{{ t('hextech.low') }}</div>
  </div>
</template>
<script setup lang="ts">
import { useHextechStore } from '@renderer-shared/shards/hextech/store'
import { delta, percent, type Preferences, type Recommendation } from '@shared/shards/hextech'
import { useTranslation } from 'i18next-vue'
import { computed } from 'vue'

import HexIcon from './HexIcon.vue'

const { choice, prefs, preview, heroId } = defineProps<{
  choice: Recommendation
  prefs: Preferences
  preview?: boolean
  heroId: number
}>()
const { t } = useTranslation()
const { state } = useHextechStore()
const comparisons = ['tierDiff', 'heroDiff'] as const
const augment = computed(() =>
  choice.card.id ? state.catalog?.augments[choice.card.id] : undefined
)
const fits = computed(
  () =>
    choice.card.footer >=
    { standard: 0.155, samples: 0.188, compact: 0.09, meter: 0.178, minimal: 0.075 }[prefs.layout]
)
const position = computed(() => {
  const { x, y, w, h } = choice.card
  return { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }
})
const sign = (n: number | null) =>
  n === null || Math.abs(n) < 0.0005 ? '' : n > 0 ? 'plus' : 'minus'
</script>
<style scoped>
.pick {
  position: absolute;
  container-type: inline-size;
  color: #f7f8fd;
  pointer-events: none;
  font-variant-numeric: tabular-nums;
}
.hoverable {
  pointer-events: auto;
}
.hoverable::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 5cqw;
  transition: box-shadow 0.16s ease;
  pointer-events: none;
}
.hoverable:hover::after {
  box-shadow:
    0 0 0 1.35cqw #81daff,
    0 0 8cqw #3aa8ffb0,
    inset 0 0 7cqw #54b8ff9c;
}
.card-face {
  position: absolute;
  inset: 0;
  border-radius: 5cqw;
  overflow: hidden;
  box-sizing: border-box;
  border: 0.9cqw solid #9caebf;
  background: radial-gradient(circle at 50% 18%, #293d54 2%, #111d2b 52%, #121c2b);
  display: flex;
  align-items: center;
  flex-direction: column;
  box-shadow:
    inset 0 0 0 1.6cqw #172636,
    inset 0 0 0 1.9cqw #7990a7,
    0 2cqw 6cqw #0005;
}
.gem {
  margin-top: 12cqw;
  display: grid;
  place-items: center;
  width: 39cqw;
  height: 39cqw;
  border-radius: 50%;
  border: 0.4cqw solid #bfcad45e;
}
.card-face > b {
  max-width: 91%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  position: absolute;
  top: 44.2%;
  font-size: 6.2cqw;
}
.card-face > span {
  position: absolute;
  top: 50.6%;
  color: #b7cdde;
  font-size: 4cqw;
}
.copy {
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
  position: absolute;
  top: 56%;
  width: 81%;
  text-align: center;
  font-size: 4.3cqw;
  line-height: 1.49;
  color: #e3ebf3;
}
.placement,
.why,
.event {
  display: block;
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  max-width: 96%;
  box-sizing: border-box;
  box-shadow: 0 1cqw 2.6cqw #0208103d;
  border-radius: 8cqw;
  background: #0e1827ea;
  padding: 1cqw 3.8cqw;
  line-height: 1.3;
  white-space: nowrap;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
}
.placement {
  top: 35%;
  font-size: 5.1cqw;
  color: #c6d2e2;
}
.placement strong {
  color: #fff;
  font-size: 6cqw;
}
.core-mark,
.best-mark {
  color: #ffda8d;
  padding-inline: 1cqw;
}
.summary {
  display: flex;
  justify-content: space-evenly;
  align-items: center;
  box-sizing: border-box;
  position: absolute;
  bottom: 8.8%;
  left: 7%;
  width: 86%;
  height: 14.8%;
  padding: 0.6cqw 1cqw;
  gap: 1cqw;
  border-radius: 3cqw;
  font-size: 4.7cqw;
  line-height: 1.21;
  background: #101b2bef;
}
.outside {
  top: 117.5%;
  bottom: auto;
  left: 2%;
  width: 96%;
  box-shadow: 0 1cqw 3cqw #0005;
}
.metric {
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.65cqw;
}
.metric > span {
  font-size: 3.8cqw;
  opacity: 0.82;
}
.warning {
  margin-left: 0.8em;
  color: #ffd799;
  font-size: 4cqw;
}
.win .score {
  color: white;
  font-size: 6.3cqw;
  display: flex;
  align-items: center;
  gap: 1.3cqw;
}
.delta b {
  font-size: 5.6cqw;
}
.plus {
  color: #72e3b3;
}
.minus {
  color: #ffa2a8;
}
.compact,
.minimal {
  height: 8.1%;
  gap: 0.4cqw;
}
.compact .delta {
  flex-direction: row-reverse;
  gap: 0.9cqw;
}
.compact .delta b,
.compact .win .score {
  font-size: 4.9cqw;
}
.compact .delta span {
  font-size: 3.1cqw;
}
.compact .win > span,
.minimal .metric > span {
  display: none;
}
.minimal {
  height: 7%;
  background: #060f1bd9;
}
.minimal .win .score {
  font-size: 5.3cqw;
}
.samples {
  height: 18%;
  padding-bottom: 5cqw;
}
.count {
  position: absolute;
  bottom: 1.2cqw;
  font-size: 3.7cqw;
  color: #b3c3d4;
}
.meter {
  height: 16.9%;
  padding-bottom: 3.7cqw;
}
.scale {
  position: absolute;
  height: 1.1cqw;
  bottom: 1.6cqw;
  width: 87%;
  border-radius: 2cqw;
  background: linear-gradient(to right, #88cdf4 var(--win), #415163 var(--win));
}
.why,
.event {
  top: 117.5%;
  font-weight: 600;
  font-size: 4.5cqw;
  color: #ffd799;
  padding-block: 1.35cqw;
}
.why.low {
  top: 137%;
}
.beam,
.burst,
.arrow {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  pointer-events: none;
}
.beam {
  top: -9%;
  width: 47%;
  height: 33%;
  background: linear-gradient(
    90deg,
    transparent,
    #ffd57847 31%,
    #ffd478ba 48%,
    #fff5d8 50%,
    #ffc85480 53%,
    transparent 75%
  );
  mask-image: linear-gradient(transparent, #000 35%, transparent 96%);
}
.static.core::before,
.full.core::before {
  content: '';
  position: absolute;
  inset: 0;
  box-shadow:
    0 0 0 0.72cqw #ffde8b,
    0 0 8cqw #ffc84e80;
  border-radius: 5cqw;
}
.full .beam {
  animation:
    enter 0.58s ease-out,
    shimmer 2.1s 0.65s ease-in-out infinite alternate;
}
.beam i {
  position: absolute;
  top: 70%;
  left: calc(var(--n) * 12%);
  width: 1.2cqw;
  height: 1.2cqw;
  background: #fff5cc;
  box-shadow: 0 0 2cqw 1cqw #ffc95a78;
  animation: drift 1.9s calc(-0.5s * var(--n)) linear infinite;
}
.arrow {
  top: -6%;
  width: 13cqw;
  height: 13cqw;
  background: #95ead4;
  clip-path: polygon(31% 0, 69% 0, 69% 45%, 100% 45%, 50% 100%, 0 45%, 31% 45%);
  filter: drop-shadow(0 1cqw 1cqw #031a0d);
}
.full .arrow {
  animation: bounce 1.15s ease-in-out infinite alternate;
}
.burst {
  top: 2%;
  width: 69%;
  height: 17%;
  background: radial-gradient(ellipse, white, #ffe79d8c 32%, transparent 70%);
  opacity: 0;
  animation: hit 0.78s 0.1s ease-out;
}
@keyframes hit {
  0% {
    opacity: 0;
    scale: 0.5;
  }
  30% {
    opacity: 1;
    scale: 1.38;
  }
  100% {
    opacity: 0;
    scale: 1;
  }
}
@keyframes enter {
  0% {
    opacity: 0.1;
    scale: 0.3 0.2;
  }
  35% {
    opacity: 1;
    scale: 1.7 1.2;
  }
  100% {
    scale: 1;
  }
}
@keyframes shimmer {
  to {
    opacity: 0.55;
  }
}
@keyframes bounce {
  to {
    translate: 0 -2.5cqw;
  }
}
@keyframes drift {
  0% {
    opacity: 0;
    translate: 0 0;
  }
  40% {
    opacity: 0.95;
  }
  100% {
    opacity: 0;
    translate: 0 -27cqw;
  }
}
</style>
