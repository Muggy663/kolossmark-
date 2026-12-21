// Gebäude-Modelle (Three.js) für die kleine 3D-Ansicht und die Stadt im Querschnitt.
import * as THREE from 'three'
import type { BuildingKey, PlayerState } from '../shared/economy'

export const ACCENT: Record<BuildingKey, number> = {
  erzbohrer: 0xffb36a, kristallsieb: 0x7fe3ff, plasmazapfer: 0xff8ae0, lager: 0x9fb4ff, nervenzentrum: 0xffd76a,
  genlabor: 0x7dffb0, heilnest: 0x8dffcf, werft: 0xa6f0ff, sonar: 0xffe39a, hangar: 0xd6b48a,
  replikator: 0xb9a8ff, traktor: 0x6affd8, warpkern: 0x5ab8ff, subraum: 0xc6ff7a, deflektor: 0x8f9bff, holokammer: 0xffcf5a, tresor: 0xff9f7a,
}

export const std = (color: number, emissive = 0, ei = 0.6, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: ei, roughness: 0.35, metalness: 0.15, ...opts })
export const glow = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity })

/** Ein Gebäude als Gruppe primitiver Formen. */
export function makeBuilding(b: BuildingKey, level: number, holo: boolean, anim: ((t: number) => void)[], live: () => PlayerState): THREE.Group {
  const g = new THREE.Group()
  const c = holo ? 0x9fe8ff : ACCENT[b]
  const mat = holo
    ? new THREE.MeshBasicMaterial({ color: 0x9fe8ff, wireframe: true, transparent: true, opacity: 0.55 })
    : std(c, c, 0.35)
  const glass = holo ? mat : new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.25, transparent: true, opacity: 0.45, roughness: 0.1 })
  const bright = holo ? mat : glow(c)
  switch (b) {
    case 'erzbohrer': {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.7, 8), mat); tower.position.y = 0.35; g.add(tower)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 8, 24), bright); ring.rotation.x = Math.PI / 2; ring.position.y = 0.45; g.add(ring)
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), bright); tip.position.y = 0.74; g.add(tip)
      anim.push((t) => { ring.rotation.z = t / 300 })
      break
    }
    case 'kristallsieb': {
      const n = Math.min(3 + Math.floor(level / 2), 7)
      for (let i = 0; i < n; i++) {
        const k = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), glass)
        const a = (i / n) * Math.PI * 2
        k.scale.set(0.7, 2 + (i % 3) * 0.6, 0.7); k.position.set(Math.cos(a) * 0.12, 0.2 + (i % 3) * 0.05, Math.sin(a) * 0.12); g.add(k)
      }
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), bright); core.position.y = 0.32; g.add(core)
      anim.push((t) => { core.rotation.y = t / 800; core.position.y = 0.32 + Math.sin(t / 600) * 0.03 })
      break
    }
    case 'plasmazapfer': {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.3, 6, 16), glass); tank.position.y = 0.3; g.add(tank)
      const fluid = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.18, 6, 16), bright); fluid.position.y = 0.24; g.add(fluid)
      anim.push((t) => { fluid.scale.y = 0.85 + Math.sin(t / 900) * 0.15 })
      break
    }
    case 'lager': {
      const n = Math.min(Math.max(1, level), 5)
      for (let i = 0; i < n; i++) {
        const d = new THREE.Mesh(new THREE.SphereGeometry(0.1 + (i % 2) * 0.03, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat)
        d.position.set((i - (n - 1) / 2) * 0.17, 0.02, (i % 2) * 0.08); g.add(d)
      }
      break
    }
    case 'nervenzentrum': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.14, 16), holo ? mat : std(0x3a2a5a, 0x6a4aa0, 0.4)); base.position.y = 0.07; g.add(base)
      const heart = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 16), holo ? mat : std(0xffe0a0, 0xffb060, 1.4)); heart.position.y = 0.33; g.add(heart)
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.012, 8, 48), bright); halo.rotation.x = Math.PI / 2.4; halo.position.y = 0.33; g.add(halo)
      const light = new THREE.PointLight(0xffc070, holo ? 0 : 1.6, 2.2); light.position.y = 0.4; g.add(light)
      anim.push((t) => {
        const ph = (t % 1400) / 1400
        const beat = Math.exp(-(((ph - 0.1) / 0.05) ** 2)) + 0.7 * Math.exp(-(((ph - 0.28) / 0.05) ** 2))
        heart.scale.setScalar(1 + beat * 0.18); halo.rotation.z = t / 2000; light.intensity = holo ? 0 : 1.2 + beat * 1.5
      })
      break
    }
    case 'genlabor': {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.55, 16, 1, true), glass); tube.position.y = 0.28; g.add(tube)
      const helix = new THREE.Group()
      for (let i = 0; i < 14; i++) {
        for (const s of [1, -1]) {
          const p = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), holo ? mat : glow(s > 0 ? 0x7dffb0 : 0xff8ae0))
          const a = i * 0.55 + (s > 0 ? 0 : Math.PI)
          p.position.set(Math.cos(a) * 0.06, 0.05 + i * 0.034, Math.sin(a) * 0.06); helix.add(p)
        }
      }
      g.add(helix)
      anim.push((t) => { helix.rotation.y = t / (live().research ? 250 : 900) })
      break
    }
    case 'heilnest': {
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), glass); pod.scale.y = 1.2; pod.position.y = 0.2; g.add(pod)
      const v = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.04), bright); v.position.y = 0.2; g.add(v)
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), bright); h.position.y = 0.2; g.add(h)
      const bots = new THREE.Group(); g.add(bots)
      for (let i = 0; i < Math.min(1 + Math.floor(level / 2), 5); i++) {
        const bot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), holo ? mat : glow(0xc8f6ff))
        const a = (i / 5) * Math.PI * 2; bot.position.set(Math.cos(a) * 0.26, 0.2, Math.sin(a) * 0.26); bots.add(bot)
      }
      anim.push((t) => { bots.rotation.y = t / 700 })
      break
    }
    case 'werft': {
      for (const r of [0.22, 0.15]) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(r, 0.02, 8, 32, Math.PI), mat); arch.position.y = 0.01; g.add(arch)
      }
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), holo ? mat : std(0xfff1c4, 0xffe6a0, 1.2)); egg.scale.y = 1.3; egg.position.y = 0.08; g.add(egg)
      anim.push((t) => { egg.visible = holo || live().unitQueue.length > 0; egg.scale.setScalar(1 + Math.sin(t / 250) * 0.08); egg.scale.y = 1.3 })
      break
    }
    case 'hangar': {
      const vault = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 20, 1, false, 0, Math.PI), mat)
      vault.rotation.z = Math.PI / 2; vault.rotation.y = Math.PI / 2; vault.position.y = 0.0; g.add(vault)
      const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20, 0, Math.PI), bright); mouth.position.set(0, 0.0, 0.171); g.add(mouth)
      anim.push((t) => { (mouth.material as THREE.MeshBasicMaterial).transparent = true; (mouth.material as THREE.MeshBasicMaterial).opacity = holo ? 0.5 : 0.5 + 0.3 * Math.sin(t / 900) })
      break
    }
    case 'replikator': {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.22), glass); box.position.y = 0.15; g.add(box)
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.015, 0.14), bright); pad.position.y = 0.06; g.add(pad)
      const sparks = new THREE.Group(); g.add(sparks)
      for (let i = 0; i < 8; i++) { const sp = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), holo ? mat : glow(0xeee6ff)); sp.position.set(((i * 37) % 7 - 3) * 0.022, 0.07, ((i * 53) % 5 - 2) * 0.02); sparks.add(sp) }
      anim.push((t) => { sparks.children.forEach((sp, i) => { const k = (t / 600 + i / 8) % 1; sp.position.y = 0.07 + k * 0.18; sp.scale.setScalar(1.4 - k) }) })
      break
    }
    case 'warpkern': {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.78, 16, 1, true), glass); tube.position.y = 0.39; g.add(tube)
      const segs: THREE.Mesh[] = []
      for (let i = 0; i < 8; i++) { const sgm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), holo ? mat : glow(0x7ac8ff, 0.9)); sgm.position.y = 0.07 + i * 0.09; g.add(sgm); segs.push(sgm) }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.015, 8, 32), bright); ring.rotation.x = Math.PI / 2; ring.position.y = 0.42; g.add(ring)
      const light = new THREE.PointLight(0x5ab8ff, holo ? 0 : 1.2, 1.8); light.position.y = 0.42; g.add(light)
      anim.push((t) => { segs.forEach((sgm, i) => { const p = 0.5 + 0.5 * Math.sin(t / 170 - i * 0.9); (sgm.material as THREE.MeshBasicMaterial).opacity = holo ? 0.5 : 0.35 + p * 0.65; (sgm.material as THREE.MeshBasicMaterial).transparent = true }); ring.scale.setScalar(1 + Math.sin(t / 170) * 0.08); light.intensity = holo ? 0 : 0.9 + Math.sin(t / 170) * 0.4 })
      break
    }
    case 'traktor': {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.25, 10), mat); stem.position.y = 0.12; g.add(stem)
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.05, 0.05, 16), mat); dish.position.y = 0.27; g.add(dish)
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.1, 0.8, 20, 1, true), holo ? mat : new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }))
      beam.position.y = 0.7; g.add(beam)
      anim.push((t) => { if (!holo) (beam.material as THREE.MeshBasicMaterial).opacity = 0.12 + 0.08 * Math.sin(t / 400); beam.rotation.y = t / 1500 })
      break
    }
    case 'subraum': {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 0.7, 8), mat); mast.position.y = 0.35; g.add(mast)
      const rings3: THREE.Mesh[] = []
      for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.12 - i * 0.025, 0.008, 6, 28), bright); r.position.y = 0.3 + i * 0.13; g.add(r); rings3.push(r) }
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), bright); tip.position.y = 0.72; g.add(tip)
      anim.push((t) => { rings3.forEach((r, i) => { r.rotation.x = t / (700 + i * 200); r.rotation.y = t / (900 - i * 150) }); tip.visible = holo || Math.sin(t / 260) > -0.3 })
      break
    }
    case 'deflektor': {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), holo ? mat : new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.5, transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false }))
      g.add(dome)
      const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(0.245, 1), new THREE.MeshBasicMaterial({ color: 0xc8d0ff, wireframe: true, transparent: true, opacity: 0.25 }))
      wire.scale.y = 1; wire.position.y = 0; g.add(wire)
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), bright); core.position.y = 0.05; g.add(core)
      anim.push((t) => { const p = 0.5 + 0.5 * Math.sin(t / 800); if (!holo) (dome.material as THREE.MeshStandardMaterial).opacity = 0.2 + p * 0.2; (wire.material as THREE.MeshBasicMaterial).opacity = 0.15 + p * 0.25; wire.rotation.y = t / 4000; wire.visible = !holo })
      break
    }
    case 'holokammer': {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.3), holo ? mat : std(0x141008, 0x000000, 0)); box.position.y = 0.14; g.add(box)
      const grid = new THREE.Mesh(new THREE.BoxGeometry(0.345, 0.285, 0.305, 4, 3, 4), new THREE.MeshBasicMaterial({ color: 0xffcf5a, wireframe: true, transparent: true, opacity: 0.6 }))
      grid.position.y = 0.14; g.add(grid)
      const door = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.16), bright); door.position.set(0, 0.09, 0.153); g.add(door)
      anim.push((t) => { (grid.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.3 * Math.sin(t / 900) })
      break
    }
    case 'tresor': {
      // Achteckiger Panzertresor mit Goldtür, Drehrad und Kern auf dem Dach
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.26, 8), holo ? mat : std(0x48557c, 0x000000, 0, { metalness: 0.3, roughness: 0.45 })); body.position.y = 0.13; body.rotation.y = Math.PI / 8; g.add(body)
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.226, 0.226, 0.03, 8), mat); band.position.y = 0.2; band.rotation.y = Math.PI / 8; g.add(band)
      const door = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.016, 6, 20), holo ? mat : std(0xffc766, 0x3a2400, 0.4, { metalness: 0.9, roughness: 0.3 })); door.position.set(0, 0.12, 0.2); g.add(door)
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 4, 12), bright); wheel.position.set(0, 0.12, 0.206); g.add(wheel)
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), bright); core.position.y = 0.33; g.add(core)
      anim.push((t) => { wheel.rotation.z = Math.sin(t / 2200) * 2.2; core.rotation.y = t / 900; core.position.y = 0.33 + Math.sin(t / 700) * 0.015 })
      break
    }
    case 'sonar': {
      const dish = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 10, 0, Math.PI * 2, 0, Math.PI / 3), glass); dish.rotation.x = Math.PI; dish.position.y = 0.3; g.add(dish)
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.3, 8), mat); mast.position.y = 0.15; g.add(mast)
      const ping = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 6, 32), glow(c, 0.7)); ping.rotation.x = Math.PI / 2; ping.position.y = 0.3; g.add(ping)
      anim.push((t) => { const k = (t / 1400) % 1; ping.scale.setScalar(1 + k * 4); (ping.material as THREE.MeshBasicMaterial).opacity = holo ? 0 : 0.7 * (1 - k); dish.rotation.z = Math.sin(t / 1600) * 0.3 })
      break
    }
  }
  return g
}

