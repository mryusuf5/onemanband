<script setup>
import { computed } from 'vue'

// Small status chip: recording/overdub indicators on track lanes, state
// labels elsewhere. tone maps onto Bootstrap's own semantic colors so no new
// palette is needed — brand/play share the lime, record/overdub reuse the
// danger/warning theme colors wired up in _variables.scss.
const props = defineProps({
  tone: { type: String, default: 'neutral' }, // neutral | brand | play | record | overdub
  dot: { type: Boolean, default: false },
  pulse: { type: Boolean, default: false },
})

const toneClass = computed(() => ({
  neutral: 'border bg-body-tertiary text-body-secondary',
  brand: 'text-bg-primary',
  play: 'text-bg-success',
  record: 'text-bg-danger',
  overdub: 'text-bg-warning',
}[props.tone] || 'border bg-body-tertiary text-body-secondary'))
</script>

<template>
  <span class="badge rounded-pill d-inline-flex align-items-center gap-1 text-uppercase" :class="toneClass">
    <span v-if="dot" class="omb-badge-dot" :class="{ 'omb-badge-dot-pulse': pulse }" aria-hidden="true" />
    <slot />
  </span>
</template>

<style scoped>
/* Bootstrap's badge has no "status dot" utility, so this is the one bit of
   custom CSS: a small currentColor dot, optionally blinking while active. */
.omb-badge-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
}
.omb-badge-dot-pulse {
  animation: omb-badge-blink 1s steps(2, start) infinite;
}
@media (prefers-reduced-motion: reduce) {
  .omb-badge-dot-pulse {
    animation: none;
  }
}
@keyframes omb-badge-blink {
  to {
    visibility: hidden;
  }
}
</style>
