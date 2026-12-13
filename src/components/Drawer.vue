<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Offcanvas } from 'bootstrap'

// Bootstrap's Offcanvas component, imperatively driven by the `open` prop —
// this is a controlled wrapper, not a from-scratch overlay.
const props = defineProps({
  open: { type: Boolean, required: true },
  title: { type: String, required: true },
  side: { type: String, default: 'right' }, // right | left | bottom
  width: { type: [Number, String], default: null },
})

const emit = defineEmits(['close'])

const titleId = `drawer-title-${Math.random().toString(36).slice(2, 9)}`
const el = ref(null)
let instance = null

function onHidden() {
  emit('close')
}

onMounted(() => {
  instance = new Offcanvas(el.value, { backdrop: true })
  el.value.addEventListener('hidden.bs.offcanvas', onHidden)
  if (props.open) instance.show()
})

onBeforeUnmount(() => {
  el.value?.removeEventListener('hidden.bs.offcanvas', onHidden)
  instance?.dispose()
  instance = null
})

watch(
  () => props.open,
  (isOpen) => {
    if (!instance) return
    if (isOpen) instance.show()
    else instance.hide()
  },
)

const widthStyle = (() => {
  if (!props.width || props.side === 'bottom') return undefined
  return { '--bs-offcanvas-width': typeof props.width === 'number' ? `${props.width}px` : props.width }
})()
</script>

<template>
  <div
    ref="el"
    class="offcanvas"
    :class="`offcanvas-${side}`"
    tabindex="-1"
    :style="widthStyle"
    :aria-labelledby="titleId"
  >
    <div class="offcanvas-header">
      <h2 class="offcanvas-title fs-5 fw-semibold" :id="titleId">{{ title }}</h2>
      <button type="button" class="btn-close" aria-label="Close" @click="$emit('close')" />
    </div>
    <div class="offcanvas-body d-flex flex-column gap-3">
      <slot />
    </div>
    <div v-if="$slots.footer" class="p-3 border-top d-flex justify-content-end gap-2">
      <slot name="footer" />
    </div>
  </div>
</template>
