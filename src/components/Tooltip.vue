<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Tooltip as BsTooltip } from 'bootstrap'

// Wraps Bootstrap's native Tooltip component. Bundle.js's React Tooltip also
// wraps its trigger in an outer span, so this matches that shape.
const props = defineProps({
  content: { type: String, required: true },
  shortcut: { type: String, default: '' },
  side: { type: String, default: 'top' }, // top | bottom
})

const wrapEl = ref(null)
let instance = null

function titleHtml() {
  return props.shortcut
    ? `${props.content} <kbd class="omb-tip-kbd">${props.shortcut}</kbd>`
    : props.content
}

function create() {
  instance = new BsTooltip(wrapEl.value, {
    title: titleHtml(),
    html: true,
    placement: props.side === 'bottom' ? 'bottom' : 'top',
    trigger: 'hover focus',
  })
}

function destroy() {
  instance?.dispose()
  instance = null
}

onMounted(create)
onBeforeUnmount(destroy)

watch([() => props.content, () => props.shortcut, () => props.side], () => {
  destroy()
  create()
})
</script>

<template>
  <span ref="wrapEl" class="d-inline-flex">
    <slot />
  </span>
</template>

<style>
/* Not scoped: Bootstrap's Tooltip JS renders the bubble into document.body,
   outside this component's DOM, so a scoped/:deep() selector can't reach it.
   Bootstrap's tooltip has no built-in "keyboard shortcut" chip, so the kbd
   gets a hairline border to read as a key — the one bit of custom CSS. */
.omb-tip-kbd {
  padding: 1px 5px;
  border: 1px solid currentColor;
  border-radius: 4px;
  font-family: var(--bs-font-monospace);
  font-size: 11px;
}
</style>
