<script setup>
import { computed } from 'vue'

// A small round chip marking which loop layer (1-6, cycling) something
// belongs to. Track colours never carry meaning alone — the number is always
// shown alongside the colour.
const props = defineProps({
  track: { type: Number, required: true },
  size: { type: String, default: 'md' }, // sm | md
})

const trackIndex = computed(() => ((Math.max(1, props.track) - 1) % 6) + 1)
</script>

<template>
  <span
    class="badge rounded-circle border border-2 bg-transparent text-body p-0 d-inline-flex align-items-center justify-content-center font-monospace fw-medium omb-chip"
    :class="['border-track-' + trackIndex, size === 'sm' ? 'omb-chip-sm' : '']"
    :aria-label="'Track ' + track"
  >
    {{ track }}
  </span>
</template>

<style scoped>
/* Bootstrap has no fixed-diameter circle utility, so the chip's exact size is
   the one bit of custom CSS here. */
.omb-chip {
  width: 28px;
  height: 28px;
  font-size: 12px;
}
.omb-chip-sm {
  width: 22px;
  height: 22px;
  font-size: 11px;
}
</style>
