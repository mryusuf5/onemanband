<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Modal } from 'bootstrap'

// Bootstrap's Modal component, imperatively driven by the `open` prop.
const props = defineProps({
  open: { type: Boolean, required: true },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  alert: { type: Boolean, default: false },
  width: { type: Number, default: null },
})

const emit = defineEmits(['close'])

const titleId = `dialog-title-${Math.random().toString(36).slice(2, 9)}`
const descId = `dialog-desc-${Math.random().toString(36).slice(2, 9)}`
const el = ref(null)
let instance = null

function onHidden() {
  emit('close')
}

onMounted(() => {
  instance = new Modal(el.value)
  el.value.addEventListener('hidden.bs.modal', onHidden)
  if (props.open) instance.show()
})

onBeforeUnmount(() => {
  el.value?.removeEventListener('hidden.bs.modal', onHidden)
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
</script>

<template>
  <div
    ref="el"
    class="modal"
    tabindex="-1"
    :role="alert ? 'alertdialog' : 'dialog'"
    :aria-labelledby="titleId"
    :aria-describedby="description ? descId : undefined"
  >
    <div class="modal-dialog modal-dialog-centered" :style="width ? { '--bs-modal-width': `${width}px` } : undefined">
      <div class="modal-content">
        <div class="modal-header border-0 pb-0">
          <h1 class="modal-title fs-5 fw-semibold" :id="titleId">{{ title }}</h1>
          <button type="button" class="btn-close" aria-label="Close" @click="$emit('close')" />
        </div>
        <div class="modal-body">
          <p v-if="description" class="text-body-secondary" :id="descId">{{ description }}</p>
          <slot />
        </div>
        <div v-if="$slots.actions" class="modal-footer border-0 pt-0">
          <slot name="actions" />
        </div>
      </div>
    </div>
  </div>
</template>
