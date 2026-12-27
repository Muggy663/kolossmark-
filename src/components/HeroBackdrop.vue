<script setup lang="ts">
// Animierter Hintergrund für Start- und Beitrittsbildschirm: ein Sternenwal mit Stadt auf dem Rücken.
const lights = Array.from({ length: 22 }, (_, i) => ({ x: 300 + i * 22 + (i % 3) * 6, y: 205 - Math.sin((i / 22) * Math.PI) * 34 - (i % 4) * 5, d: (i * 0.37) % 2 }))
</script>

<template>
  <div class="hero" aria-hidden="true">
    <div class="planet" />
    <div class="orb o1" /><div class="orb o2" /><div class="orb o3" />
    <svg class="whale" viewBox="0 0 1000 420">
      <defs>
        <linearGradient id="body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#3b2a7a" /><stop offset="1" stop-color="#0d1236" />
        </linearGradient>
        <radialGradient id="aura" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stop-color="rgba(160,120,255,0.45)" /><stop offset="1" stop-color="rgba(160,120,255,0)" />
        </radialGradient>
        <filter id="glow"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>
      <ellipse cx="520" cy="230" rx="480" ry="190" fill="url(#aura)" />
      <g class="tail"><path d="M160 230 Q90 150 30 120 Q80 230 30 340 Q90 310 160 230 Z" fill="url(#body)" stroke="#8a7aff" stroke-width="2" /></g>
      <path d="M160 230 Q260 140 470 150 Q760 150 880 210 Q930 235 880 260 Q760 320 470 310 Q260 320 160 230 Z" fill="url(#body)" stroke="#9f8cff" stroke-width="2.5" />
      <g class="fin"><path d="M520 290 Q560 380 470 400 Q490 340 450 300 Z" fill="url(#body)" stroke="#8a7aff" stroke-width="2" /></g>
      <circle cx="830" cy="215" r="6" fill="#e8f4ff" filter="url(#glow)" />
      <g filter="url(#glow)">
        <circle v-for="(l, i) in lights" :key="i" :cx="l.x" :cy="l.y + 40" r="3" class="light" :style="{ animationDelay: l.d + 's' }" />
      </g>
      <!-- Stadt-Silhouette auf dem Rücken -->
      <g class="city" fill="#1a1f4a" stroke="#ffd76a" stroke-width="1.2">
        <path d="M380 160 l8 -40 l8 40 Z" /><path d="M420 158 h18 v-26 h-18 Z" /><path d="M470 152 l6 -55 l6 55 Z" />
        <circle cx="530" cy="140" r="14" /><path d="M590 150 h22 v-20 h-22 Z" /><path d="M640 158 l5 -30 l5 30 Z" />
      </g>
      <circle cx="530" cy="140" r="6" fill="#d8b8ff" class="core" filter="url(#glow)" />
    </svg>
  </div>
</template>

<style scoped>
.hero { position: absolute; inset: 0; z-index: 1; pointer-events: none; overflow: hidden; }
.planet { position: absolute; width: 520px; height: 520px; right: -160px; bottom: -220px; border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #ffb36a, #8a3a1a 45%, #1a0a10 75%); box-shadow: 0 0 120px rgba(255,140,60,0.35); opacity: 0.85; }
.orb { position: absolute; border-radius: 50%; filter: blur(40px); opacity: 0.5; animation: float 16s ease-in-out infinite; }
.o1 { width: 340px; height: 340px; background: #6a3aff; left: -80px; top: 10%; }
.o2 { width: 260px; height: 260px; background: #1a8aff; right: 10%; top: -60px; animation-delay: -5s; }
.o3 { width: 200px; height: 200px; background: #ff4ad0; left: 40%; bottom: -80px; animation-delay: -9s; opacity: 0.3; }
@keyframes float { 50% { transform: translate(40px, -30px) scale(1.1); } }
.whale { position: absolute; width: min(1100px, 150vw); left: 50%; top: 52%; transform: translate(-50%, -50%); opacity: 0.55;
  animation: swim 26s ease-in-out infinite; }
@keyframes swim {
  0% { transform: translate(-62%, -46%) rotate(-3deg); }
  50% { transform: translate(-38%, -56%) rotate(2deg); }
  100% { transform: translate(-62%, -46%) rotate(-3deg); }
}
.tail { transform-origin: 160px 230px; animation: tail 3.2s ease-in-out infinite; }
@keyframes tail { 50% { transform: rotate(9deg) scaleY(0.92); } }
.fin { transform-origin: 500px 300px; animation: fin 3.2s ease-in-out infinite; }
@keyframes fin { 50% { transform: rotate(-12deg); } }
.light { fill: #ffe9a8; animation: blink 2s ease-in-out infinite; }
@keyframes blink { 50% { opacity: 0.2; } }
.core { animation: blink 1.4s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .orb, .whale, .tail, .fin, .light, .core { animation: none; } }
</style>
