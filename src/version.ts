// Version aus package.json (über vite.config.ts eingebettet)
declare const __APP_VERSION__: string
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'
export const IS_ALPHA = true
