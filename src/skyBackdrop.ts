// Lebendiger Weltraum-Hintergrund für die 3D-Ansichten (Stadt und Kolossansicht).
// Farbverlauf-Himmel, treibende Nebel, Sterne in drei Größen mit Funkeln, Milchstraße, Sonne mit Korona,
// Asteroiden, Sternschnuppen und Ereignisse (Sturm-Blitze, Komet, Piratenschwarm). Ohne Nachbearbeitung, damit der Akku geschont wird.
import * as THREE from 'three'
import { cometAt } from './shared/fields'
import { eventAt } from './shared/events'
import { saver } from './powerSaver'

export interface SkyState { storm?: boolean; now: number }
export interface Sky { update: (t: number, camera: THREE.Camera, s: SkyState) => void; dispose: () => void }

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h
  draw(cv.getContext('2d')!)
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace
  return t
}
const radial = (col: string) => canvasTex(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, col); g.addColorStop(0.35, col.replace(/[\d.]+\)$/, '0.35)')); g.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = g; c.fillRect(0, 0, 128, 128)
})
/** Wolke aus mehreren überlagerten weichen Flecken (kein perfekter Kreis). */
const cloud = (h: number, s: number, l: number, seed: number) => canvasTex(256, 256, (c) => {
  let r = seed * 9301 + 49297
  const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280 }
  for (let i = 0; i < 16; i++) {
    const x = 60 + rnd() * 136, y = 70 + rnd() * 116, rad = 34 + rnd() * 56
    const g = c.createRadialGradient(x, y, 0, x, y, rad)
    g.addColorStop(0, `hsla(${h + (rnd() * 40 - 20)},${s}%,${l}%,${0.16 + rnd() * 0.14})`); g.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = g; c.fillRect(0, 0, 256, 256)
  }
})

export function createSky(scene: THREE.Scene, opts: { hue: number; radius: number; mobile?: boolean; now: number }): Sky {
  const R = opts.radius, f = R / 150, hue = opts.hue, light = opts.mobile ? 0.55 : 1
  const root = new THREE.Group(); root.name = 'sky'; scene.add(root)
  const owned: { dispose: () => void }[] = []
  const own = <T extends { dispose: () => void }>(o: T) => { owned.push(o); return o }
  const layers: { g: THREE.Group; k: number }[] = []
  const layer = (k: number) => { const g = new THREE.Group(); root.add(g); layers.push({ g, k }); return g }

  // 1) Himmelskuppel mit Verlauf: Horizont leuchtet in der Kolossfarbe, Pole bleiben dunkel
  const base = 242 + (((hue - 200 + 540) % 360) - 180) * 0.12, glow = (hue + 20) % 360
  const domeTex = own(canvasTex(8, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512)
    g.addColorStop(0, `hsl(${base},50%,4%)`); g.addColorStop(0.28, `hsl(${base},52%,9%)`); g.addColorStop(0.44, `hsl(${glow},58%,16%)`)
    g.addColorStop(0.5, `hsl(${glow},62%,21%)`); g.addColorStop(0.58, `hsl(${(base + 20) % 360},50%,13%)`); g.addColorStop(0.8, `hsl(${base},50%,8%)`); g.addColorStop(1, `hsl(${base},45%,6%)`)
    c.fillStyle = g; c.fillRect(0, 0, 8, 512)
  }))
  const dome = new THREE.Mesh(own(new THREE.SphereGeometry(R * 1.9, 24, 16)), own(new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide, depthWrite: false, fog: false })))
  dome.renderOrder = -20; dome.frustumCulled = false; root.add(dome)

  // 2) Nebel: große weiche Wolken in Farben rund um die Kolossfarbe, treiben langsam
  const clouds = layer(0.8)
  const palette: [number, number, number][] = [[hue, 75, 50], [(hue + 35) % 360, 70, 52], [(hue + 325) % 360, 70, 48], [272, 65, 52], [300, 60, 50], [205, 70, 48]]
  const nebulae: THREE.Sprite[] = []
  for (let i = 0; i < Math.round(9 * light + 2); i++) {
    const [h, s, l] = palette[i % palette.length]
    const mat = own(new THREE.SpriteMaterial({ map: own(cloud(h, s, l, i + 3)), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 + (i % 3) * 0.1, fog: false }))
    const sp = new THREE.Sprite(mat)
    // Die Kamera blickt von oben herab: die ersten Wolken liegen als Ring unter dem Horizont, damit immer Nebel im Bild ist
    const ring = i < 6, ang = i * 1.05 + 0.4
    const d = ring ? new THREE.Vector3(Math.cos(ang), -0.55 - Math.random() * 0.35, Math.sin(ang)).normalize().multiplyScalar(R * (0.9 + Math.random() * 0.15)) : new THREE.Vector3().randomDirection().multiplyScalar(R * (0.85 + Math.random() * 0.25))
    sp.position.copy(d); const sz = R * (ring ? 1.1 + Math.random() * 0.8 : 0.9 + Math.random() * 0.9); sp.scale.set(sz, sz * (0.7 + Math.random() * 0.4), 1); sp.material.rotation = Math.random() * 6.28
    sp.renderOrder = -15; clouds.add(sp); nebulae.push(sp)
  }
  // Blitze im Sturm: großes violettes Aufleuchten
  const flash = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: own(radial('rgba(190,150,255,0.9)')), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false })))
  flash.scale.set(R * 1.6, R * 1.0, 1); flash.position.set(0, R * 0.2, -R * 0.7); flash.renderOrder = -14; clouds.add(flash)

  // 3) Sterne: drei Größen, runde weiche Punkte mit Farbe, die hellen funkeln
  const dot = own(radial('rgba(255,255,255,1)'))
  const stars = layer(0.97)
  const starLayer = (n: number, size: number, op: number, spread: number) => {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(R * (1.05 + Math.random() * spread))
      pos.set([v.x, v.y, v.z], i * 3)
      const r = Math.random()
      c.setHSL(r < 0.62 ? 0.6 : r < 0.85 ? 0.12 : 0.02, r < 0.62 ? 0.35 : 0.6, 0.78 + Math.random() * 0.2)
      col.set([c.r, c.g, c.b], i * 3)
    }
    const geo = own(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const mat = own(new THREE.PointsMaterial({ size: size * f, map: dot, vertexColors: true, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false }))
    const p = new THREE.Points(geo, mat); p.frustumCulled = false; p.renderOrder = -10; stars.add(p); return mat
  }
  starLayer(Math.round(1700 * light), 1.5, 0.9, 0.5)
  starLayer(Math.round(420 * light), 3.2, 1, 0.4)
  const twinkle = [starLayer(26, 8, 1, 0.3), starLayer(26, 8, 1, 0.3), starLayer(26, 8, 1, 0.3)]
  // Milchstraße: dichtes Band aus winzigen Punkten entlang eines geneigten Großkreises
  {
    const n = Math.round(2600 * light), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color()
    const tilt = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.9, 0.4, 0.5))
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, w = (Math.random() + Math.random() + Math.random() - 1.5) * 0.18
      const v = new THREE.Vector3(Math.cos(a), w, Math.sin(a)).normalize().multiplyScalar(R * 1.1).applyMatrix4(tilt)
      pos.set([v.x, v.y, v.z], i * 3)
      c.setHSL(((hue + 20) % 360) / 360, 0.3, 0.5 + Math.random() * 0.3); col.set([c.r, c.g, c.b], i * 3)
    }
    const geo = own(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const p = new THREE.Points(geo, own(new THREE.PointsMaterial({ size: 0.6 * f, map: dot, vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })))
    p.frustumCulled = false; p.renderOrder = -11; stars.add(p)
  }

  // 4) Sonne mit Korona; wandert im Tageslauf
  const sunG = layer(0.9)
  const sunHalo = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: own(radial('rgba(255,170,90,0.7)')), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8, fog: false })))
  const sunCore = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: own(radial('rgba(255,244,214,1)')), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 1, fog: false })))
  sunHalo.scale.setScalar(R * 0.9); sunCore.scale.setScalar(R * 0.22); sunHalo.renderOrder = sunCore.renderOrder = -9; sunG.add(sunHalo, sunCore)

  // 5) Asteroiden, die langsam vorbeiziehen (näher, damit sie Tiefe geben)
  const near = layer(0.35)
  const N = Math.round(18 * light)
  const rockGeo = own(new THREE.IcosahedronGeometry(1, 0)), rockMat = own(new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(hue / 360, 0.15, 0.13), emissive: new THREE.Color().setHSL(hue / 360, 0.4, 0.04), roughness: 0.95, flatShading: true }))
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, N); rocks.frustumCulled = false; near.add(rocks)
  const rd = Array.from({ length: N }, (_, i) => ({ x: (Math.random() - 0.5) * R * 1.0, y: -R * 0.18 - Math.random() * R * 0.3, z: -R * 0.45 - Math.random() * R * 0.4, s: (0.25 + Math.random() * 0.9) * f * 1.5, v: (0.4 + Math.random()) * f * 0.35, rx: Math.random() * 6, ry: Math.random() * 6, w: 0.1 + Math.random() * 0.3, i }))
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3()

  // 6) Sternschnuppen: zwei wiederverwendete Streifen
  const streakTex = own(canvasTex(128, 8, (c) => { const g = c.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,1)'); c.fillStyle = g; c.fillRect(0, 0, 128, 8) }))
  const shooters = [0, 1].map(() => {
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(R * 0.22, R * 0.006)), own(new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })))
    m.frustumCulled = false; m.renderOrder = -8; root.add(m)
    return { m, from: new THREE.Vector3(), dir: new THREE.Vector3(), t0: -1 }
  })
  let nextShoot = performance.now() + 4000 + Math.random() * 8000

  // 7) Ereignisse: Komet und Piratenschwarm
  const cometG = layer(0.6)
  const cometHead = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: own(radial('rgba(200,240,255,1)')), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })))
  const cometTail = new THREE.Mesh(own(new THREE.PlaneGeometry(R * 0.5, R * 0.05)), own(new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, color: 0x9fdcff })))
  cometHead.scale.setScalar(R * 0.1); cometG.add(cometHead, cometTail); cometG.visible = false
  // Zweiter, breiter Schweif in Blau: gibt dem Kometen Tiefe
  const cometTail2 = new THREE.Mesh(own(new THREE.PlaneGeometry(R * 0.9, R * 0.16)), own(new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, color: 0x6a8cff })))
  cometG.add(cometTail2)
  const swarmG = layer(0.5)
  const shipGeo = own(new THREE.ConeGeometry(0.5, 2, 4)), shipMat = own(new THREE.MeshBasicMaterial({ color: 0x0a0610 }))
  const glowMat = own(new THREE.SpriteMaterial({ map: dot, color: 0xff3a3a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }))
  const swarm: THREE.Mesh[] = []
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(shipGeo, shipMat); m.scale.setScalar(f * 5 * (0.7 + (i % 3) * 0.25)); m.rotation.z = -Math.PI / 2
    const g = new THREE.Sprite(glowMat); g.scale.setScalar(1.6); m.add(g); g.position.set(0, -0.9, 0)
    swarmG.add(m); swarm.push(m)
  }
  swarmG.visible = false

  // 8) Polarlicht (nur Desktop): zwei sanft wogende Lichtbänder in der Gegenfarbe zum Horizont
  const auroras: THREE.Sprite[] = []
  if (!opts.mobile) {
    const aTex = own(canvasTex(256, 64, (c) => {
      for (let x = 0; x < 256; x += 2) {
        const a = 0.25 + 0.75 * Math.abs(Math.sin(x * 0.07) * Math.sin(x * 0.021 + 1))
        const g = c.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'hsla(' + ((glow + 130) % 360) + ',85%,62%,' + (a * 0.5).toFixed(2) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)')
        c.fillStyle = g; c.fillRect(x, 0, 2, 64)
      }
    }))
    const ag = layer(0.88)
    for (let i = 0; i < 2; i++) {
      const sp = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: aTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.2, fog: false })))
      sp.scale.set(R * (1.5 - i * 0.3), R * 0.22, 1); sp.position.set((i ? 0.3 : -0.25) * R, R * (0.42 + i * 0.1), -R * 0.85); sp.renderOrder = -13; ag.add(sp); auroras.push(sp)
    }
  }
  // 9) Nahstaub: wenige helle Körnchen, die sich schneller bewegen als die Sterne (Tiefe beim Schwenken)
  const dustN = Math.round(70 * light), dpos = new Float32Array(dustN * 3)
  for (let i = 0; i < dustN; i++) dpos.set([(Math.random() - 0.5) * R * 1.4, (Math.random() - 0.3) * R * 0.7, (Math.random() - 0.5) * R * 1.4], i * 3)
  const dgeo = own(new THREE.BufferGeometry()); dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3))
  const dust = new THREE.Points(dgeo, own(new THREE.PointsMaterial({ size: 0.9 * f, map: dot, color: 0xcfe0ff, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })))
  dust.frustumCulled = false; dust.renderOrder = -7; layer(0.12).add(dust)

  const tmp = new THREE.Vector3()
  let lastT = 0, stormK = 0
  let skipOdd = false
  function update(t: number, camera: THREE.Camera, s: SkyState) {
    const cp = camera.position
    // Sparmodus: Zierwerk (Wolken, Felsen, Funkeln) nur jedes zweite Bild, die Kuppel folgt der Kamera trotzdem
    if (saver.value && (skipOdd = !skipOdd)) { dome.position.copy(cp); for (const l of layers) l.g.position.copy(cp).multiplyScalar(l.k); return }
    // Bewegung nach Zeit statt nach Bildern: gleiche Geschwindigkeit bei 30 und 60 fps
    const step = lastT ? Math.min(0.1, (t - lastT) / 1000) : 0.016; lastT = t
    dome.position.copy(cp)
    for (const l of layers) l.g.position.copy(cp).multiplyScalar(l.k)
    clouds.rotation.y = t * 0.000012; clouds.rotation.x = Math.sin(t * 0.000007) * 0.05
    stars.rotation.y = t * 0.0000035
    twinkle.forEach((m, i) => { m.opacity = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 0.0011 * (1 + i * 0.35) + i * 2)) })
    // Sonne im Tageslauf (aus der Spielzeit)
    const a = (s.now / 86_400_000) * Math.PI * 2
    sunG.position.set(Math.cos(a) * R * 0.9, R * (0.32 + 0.16 * Math.sin(a)), -Math.abs(Math.sin(a)) * R * 0.7 - R * 0.35)
    // Sturm: Sonne verblasst, Nebel flackern auf, Polarlicht wird stärker
    stormK += ((s.storm ? 1 : 0) - stormK) * Math.min(1, step * 1.5)
    sunHalo.material.opacity = (0.7 + 0.1 * Math.sin(t * 0.0008)) * (1 - 0.65 * stormK); sunCore.material.opacity = 1 - 0.7 * stormK
    nebulae.forEach((sp, i) => { sp.material.opacity = (0.55 + (i % 3) * 0.1) * (1 + stormK * (0.3 + 0.35 * Math.sin(t * 0.0021 + i * 1.7))) })
    auroras.forEach((sp, i) => { sp.material.opacity = 0.16 + 0.1 * Math.sin(t * 0.0003 + i * 2.2) + stormK * 0.18; sp.scale.x = R * (1.5 - i * 0.3) * (1 + 0.05 * Math.sin(t * 0.0002 + i)); sp.position.x = (i ? 0.3 : -0.25) * R + Math.sin(t * 0.00012 + i) * R * 0.08 })
    dust.rotation.y = t * 0.000015
    // Asteroiden
    for (const r of rd) {
      r.x += r.v * step; if (r.x > R * 0.5) r.x = -R * 0.5
      e.set(r.rx + t * 0.0001 * r.w * 10, r.ry + t * 0.0001 * r.w * 6, 0); q.setFromEuler(e)
      ps.set(r.x, r.y + Math.sin(t * 0.0004 + r.i) * f * 0.6, r.z); sc.setScalar(r.s)
      m4.compose(ps, q, sc); rocks.setMatrixAt(r.i, m4)
    }
    rocks.instanceMatrix.needsUpdate = true
    // Sternschnuppen
    if (t > nextShoot) {
      const sh = shooters.find((x) => x.t0 < 0)
      if (sh) {
        sh.from.randomDirection().multiplyScalar(R * 0.95); sh.from.y = Math.abs(sh.from.y) * 0.8 - R * 0.1
        sh.dir.set(Math.random() - 0.5, -0.25 - Math.random() * 0.25, Math.random() - 0.5).normalize(); sh.t0 = t
      }
      nextShoot = t + 18000 + Math.random() * 22000
    }
    for (const sh of shooters) {
      if (sh.t0 < 0) continue
      const k = (t - sh.t0) / 1300
      if (k >= 1) { sh.t0 = -1; sh.m.material.opacity = 0; continue }
      sh.m.position.copy(cp).multiplyScalar(0.97).addScaledVector(sh.from, 1).addScaledVector(sh.dir, k * R * 0.5)
      sh.m.lookAt(camera.position); sh.m.rotateZ(Math.atan2(sh.dir.y, sh.dir.x))
      sh.m.material.opacity = Math.sin(k * Math.PI) * 0.95
    }
    // Sturm: violette Blitze
    if (s.storm) {
      const ph = (t % 2600) / 2600
      flash.material.opacity = ph < 0.04 ? 0.8 : ph < 0.09 ? 0.15 : ph > 0.45 && ph < 0.48 ? 0.5 : flash.material.opacity * Math.pow(0.85, step * 60)
      flash.position.x = Math.sin(Math.floor(t / 2600)) * R * 0.6
    } else flash.material.opacity = 0
    // Komet
    const c = cometAt(s.now)
    cometG.visible = !!c
    if (c) {
      const k = Math.min(1, Math.max(0, (s.now - c.start) / Math.max(1, c.until - c.start)))
      cometG.position.copy(cp).multiplyScalar(0.6)
      cometHead.scale.setScalar(R * (0.1 + 0.012 * Math.sin(t * 0.006))); cometTail.material.opacity = 0.65 + 0.2 * Math.sin(t * 0.004 + 1)
      cometHead.position.set(-R * 0.5 + k * R * 1.0, R * 0.25 - k * R * 0.08, -R * 0.55)
      cometTail.position.copy(cometHead.position).add(tmp.set(-R * 0.26, R * 0.012, 0)); cometTail.lookAt(camera.position)
      cometTail2.position.copy(cometHead.position).add(tmp.set(-R * 0.5, R * 0.02, 0)); cometTail2.lookAt(camera.position); cometTail2.material.opacity = 0.18 + 0.08 * Math.sin(t * 0.003)
    }
    // Piratenschwarm
    const ev = eventAt(s.now)
    swarmG.visible = ev?.key === 'piratenschwarm'
    if (swarmG.visible) swarm.forEach((m, i) => { m.position.set(-R * 0.4 + ((t * 0.004 * f + i * 9 * f) % (R * 0.9)), R * 0.1 + Math.sin(t * 0.0005 + i) * f * 3 + i * f * 1.6, -R * 0.5 - (i % 3) * f * 6) })
  }
  function dispose() {
    scene.remove(root)
    for (const o of owned) o.dispose()
  }
  return { update, dispose }
}
