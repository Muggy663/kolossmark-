import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import { initPwa } from './pwa'
initPwa()
createApp(App).mount('#app')
