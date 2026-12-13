<script setup>
// The transport's live position: bar.beat.sixteenth, in the mono face so
// digits never jitter while the music runs, plus a beat dial and BPM/time
// signature readout.
const props = defineProps({
  bar: { type: Number, default: 1 },
  beat: { type: Number, default: 1 },
  sixteenth: { type: Number, default: 1 },
  beatsPerBar: { type: Number, default: 4 },
  bpm: { type: Number, default: undefined },
  running: { type: Boolean, default: true },
})

function pad2(n) {
  return (n < 10 ? '0' : '') + n
}
</script>

<template>
  <div class="d-inline-flex align-items-center gap-3 px-3 py-2 rounded-3 border bg-body-tertiary" role="timer" :aria-label="`Bar ${bar}, beat ${beat}`">
    <span class="font-monospace fs-3 fw-medium">{{ pad2(bar) }}.{{ beat }}.{{ sixteenth }}</span>
    <span class="d-flex align-items-center gap-1" aria-hidden="true">
      <span
        v-for="i in beatsPerBar"
        :key="i"
        class="omb-beat-dot"
        :class="{ 'omb-beat-dot-one': i === 1, 'omb-beat-dot-on': running && i === beat }"
      />
    </span>
    <span class="d-flex flex-column font-monospace small text-body-secondary lh-sm">
      <span v-if="bpm">{{ bpm }} BPM</span>
      <span>{{ beatsPerBar }}/4</span>
    </span>
  </div>
</template>

<style scoped>
/* Bootstrap has no small-fixed-dot primitive for a beat dial. */
.omb-beat-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background-color: var(--bs-secondary-bg);
}
.omb-beat-dot-one {
  width: 14px;
  height: 14px;
}
.omb-beat-dot-on {
  background-color: var(--bs-primary);
}
</style>
