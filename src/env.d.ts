/// <reference types="vite/client" />
declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<object, object, unknown>
  export default component
}

// Übersetzung in Templates: {{ $t('Bauen') }}, v-html="$tr('Text mit <b>fett</b>')"
declare module 'vue' {
  interface ComponentCustomProperties {
    $t: typeof import('./i18n').t
    $tr: typeof import('./i18n').tr
  }
}
export {}
