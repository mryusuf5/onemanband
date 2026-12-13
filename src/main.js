import { createApp } from 'vue'
import App from './App.vue'

import './assets/scss/main.scss'
// Bare `bootstrap` specifier (not bootstrap/dist/js/...): see src/components'
// own note in onemanband-components — importing the dist bundle here as well
// would register a second set of data-API listeners.
import 'bootstrap'

document.documentElement.dataset.bsTheme = 'dark'

createApp(App).mount('#app')
