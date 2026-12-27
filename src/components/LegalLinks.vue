<script setup lang="ts">
import { openLegal } from '../legal'
</script>

<template>
  <span class="legal-links" role="navigation" :aria-label="$t('Rechtliches')">
    <a href="#impressum" @click.prevent="openLegal('impressum')">{{ $t('Impressum') }}</a>
    <a href="#datenschutz" @click.prevent="openLegal('datenschutz')">{{ $t('Datenschutz') }}</a>
    <a href="#nutzung" @click.prevent="openLegal('nutzung')">{{ $t('Nutzungsbedingungen') }}</a>
  </span>
</template>

<style scoped>
.legal-links { display: inline-flex; gap: 14px; flex-wrap: wrap; justify-content: center; }
.legal-links a { color: inherit; text-decoration: underline; text-underline-offset: 2px; opacity: 0.85; }
.legal-links a:hover { opacity: 1; color: var(--cyan); }
</style>
