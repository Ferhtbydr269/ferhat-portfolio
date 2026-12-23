import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const ZONES = {
  ofis: { name: 'Ofis', at: [-5.4, 3.7], size: [7, 5], color: '#1c4fff' },
  idmz: { name: 'IDMZ', at: [5.4, 3.7], size: [6, 5], color: '#7a5cff' },
  yonetim: { name: 'Yönetim', at: [-5.4, -4.1], size: [5.4, 4.4], color: '#13a35b' },
  uretim: { name: 'Üretim', at: [4.9, -4.1], size: [9, 5.6], color: '#ff7a1a' },
}

/**
 * Purdue modelinin sade kuralı: ofis ile üretim asla doğrudan konuşmaz,
 * ikisi de aradaki tampon bölgeye (IDMZ) uğrar. Yönetim ağı cihazlara erişebilir.
 */
export const POLICY = {
  'ofis>idmz': [true, 'Ofis, üretim verisini tampon bölgedeki sunucudan okur. İzin var.'],
  'ofis>uretim': [false, 'Ofis bilgisayarı üretim hattına doğrudan ulaşamaz. Veri lazımsa IDMZ’ye bakacak.'],
  'ofis>yonetim': [false, 'Yönetim ağına ofisten girilmez.'],
  'idmz>ofis': [false, 'Oturumu ofis başlatır. IDMZ kendiliğinden içeri bağlantı açamaz.'],
  'idmz>uretim': [false, 'IDMZ ele geçirilse bile üretime sıçrayamaz. Bölgenin varlık sebebi bu.'],
  'idmz>yonetim': [false, 'Tampon bölgeden yönetim ağına yol yok.'],
  'uretim>idmz': [true, 'Üretim, verisini IDMZ’ye bırakır. Ofis oradan alır, hatta dokunmaz.'],
  'uretim>ofis': [false, 'Bir PLC’nin ofis ağında işi yok.'],
  'uretim>yonetim': [false, 'Üretim cihazı yönetim ağına bağlantı başlatamaz.'],
  'yonetim>ofis': [true, 'Yönetim VLAN’ı cihazları yapılandırmak için ulaşabilir.'],
  'yonetim>idmz': [true, 'Yönetim VLAN’ı sunucuları yapılandırmak için ulaşabilir.'],
  'yonetim>uretim': [true, 'Yönetim VLAN’ı üretim switch’lerine ulaşabilir.'],
}

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o })
const box = (w, d, h, m, r = 0.06) => new THREE.Mesh(new RoundedBoxGeometry(w, d, h, 2, Math.min(r, w / 2.1, d / 2.1, h / 2.1)), m)
const put = (o, x, y, z) => (o.position.set(x, y, z), o)

function label(text, color) {
  const c = document.createElement('canvas')
  c.width = 512; c.height = 128
  const g = c.getContext('2d')
  g.fillStyle = color
  g.font = '650 92px "Familjen Grotesk Variable", sans-serif'
  g.textBaseline = 'middle'
  g.fillText(text, 6, 68)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }))
  m.userData.flat = true
  return m
}

const ink = mat('#17294a'), steel = mat('#aab8c0', { metalness: 0.4, roughness: 0.4 }), white = mat('#f7f9f9'), wood = mat('#d9b98a')
const screen = new THREE.MeshStandardMaterial({ color: '#0d1830', emissive: '#3f7bff', emissiveIntensity: 0.55, roughness: 0.3 })

function desk() {
  const g = new THREE.Group()
  g.add(put(box(1.7, 0.9, 0.09, wood), 0, 0, 0.72))
  for (const x of [-0.75, 0.75]) g.add(put(box(0.07, 0.75, 0.7, steel), x, 0, 0.35))
  g.add(put(box(0.95, 0.07, 0.58, ink), 0, 0.18, 1.2), put(box(0.85, 0.02, 0.48, screen, 0.01), 0, 0.135, 1.2), put(box(0.1, 0.1, 0.2, steel), 0, 0.2, 0.85))
  g.add(put(box(0.65, 0.22, 0.04, white), 0, -0.18, 0.79))
  g.add(put(box(0.55, 0.55, 0.08, mat('#1c4fff')), 0, -0.85, 0.45), put(box(0.55, 0.08, 0.5, mat('#1c4fff')), 0, -1.12, 0.75), put(box(0.08, 0.08, 0.4, steel), 0, -0.85, 0.2))
  return g
}

export class Factory {
  constructor(width) {
    const u = (this.unit = width / 25)
    // Derinliği basıyoruz: maket duvara yakın durur, perspektif kenarları şişirmez
    this.group = new THREE.Group()
    this.group.scale.set(u, u, u * 0.3)
    const g = new THREE.Group()
    g.rotation.set(-0.86, 0, 0.4)
    this.group.add(g)
    this.anim = []

    const base = box(20.5, 15, 0.5, mat('#eef2f2'), 0.24)
    g.add(put(base, 0, -0.2, -0.25))

    this.pads = {}
    for (const [id, z] of Object.entries(ZONES)) {
      const m = mat(z.color, { roughness: 0.75 })
      const pad = put(box(z.size[0], z.size[1], 0.22, m, 0.1), z.at[0], z.at[1], 0.11)
      const top = put(box(z.size[0] - 0.24, z.size[1] - 0.24, 0.08, white, 0.04), z.at[0], z.at[1], 0.22)
      const l = put(label(z.name, z.color), z.at[0] - z.size[0] / 2 + 1.95, z.at[1] - z.size[1] / 2 + 0.6, 0.275)
      g.add(pad, top, l)
      this.pads[id] = m
    }

    // Ofis
    const [ox, oy] = ZONES.ofis.at
    for (const [x, y] of [[-2, 1.2], [0.3, 1.2], [2.4, 1.2]]) { const d = desk(); d.position.set(ox + x, oy + y, 0.25); g.add(d) }

    // IDMZ: sunucu dolapları
    const [ix, iy] = ZONES.idmz.at
    this.blink = []
    for (const x of [-1.5, 0, 1.5]) {
      g.add(put(box(1.15, 1.2, 2.5, ink), ix + x, iy + 0.9, 1.5))
      for (let k = 0; k < 6; k++) {
        g.add(put(box(0.95, 0.05, 0.24, steel, 0.02), ix + x, iy + 0.28, 0.65 + k * 0.34))
        const led = put(box(0.09, 0.04, 0.07, new THREE.MeshBasicMaterial({ color: '#2bff8a' }), 0.01), ix + x + 0.34, iy + 0.24, 0.65 + k * 0.34)
        this.blink.push(led)
        g.add(led)
      }
    }

    // Yönetim: konsol
    const [yx, yy] = ZONES.yonetim.at
    const d = desk(); d.position.set(yx - 0.9, yy + 0.7, 0.25); g.add(d)
    g.add(put(box(1.2, 0.9, 1.5, ink), yx + 1.4, yy + 0.8, 1))
    for (let k = 0; k < 4; k++) g.add(put(box(1, 0.05, 0.2, steel, 0.02), yx + 1.4, yy + 0.33, 0.6 + k * 0.3))

    // Üretim: bant, koliler, robot kol, PLC dolabı
    const [ux, uy] = ZONES.uretim.at
    g.add(put(box(6.6, 1.1, 0.16, ink), ux - 0.5, uy + 0.2, 0.95))
    for (const x of [-3, -1, 1, 2.2]) g.add(put(box(0.12, 0.9, 0.7, steel), ux + x, uy + 0.2, 0.58))
    const card = mat('#d9a35f')
    const crates = [0, 1, 2, 3].map(() => { const c = box(0.62, 0.62, 0.52, card, 0.03); g.add(c); return c })
    this.anim.push((t) => crates.forEach((c, i) => {
      const k = ((t * 0.09 + i / 4) % 1)
      c.position.set(ux - 3.6 + k * 6.2, uy + 0.2, 1.3)
      const s = Math.min(1, k * 14, (1 - k) * 14)
      c.scale.setScalar(Math.max(0.001, s))
    }))
    const orange = mat('#ff7a1a', { roughness: 0.45 })
    const arm = new THREE.Group(); arm.position.set(ux - 0.4, uy + 1.75, 0.25)
    arm.add(put(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.4, 28).rotateX(Math.PI / 2), ink), 0, 0, 0.2))
    const turn = new THREE.Group(); turn.position.z = 0.4; arm.add(turn)
    turn.add(put(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 28).rotateX(Math.PI / 2), orange), 0, 0, 0.25))
    const lower = new THREE.Group(); lower.position.z = 0.5; turn.add(lower)
    lower.add(put(box(0.38, 0.42, 1.7, orange, 0.16), 0, 0, 0.8))
    const upper = new THREE.Group(); upper.position.z = 1.55; lower.add(upper)
    upper.add(put(box(0.32, 0.34, 1.5, orange, 0.14), 0, 0, 0.65), new THREE.Mesh(new THREE.SphereGeometry(0.29, 20, 14), ink))
    const grip = new THREE.Group(); grip.position.z = 1.4; upper.add(grip)
    grip.add(put(box(0.5, 0.2, 0.14, ink), 0, 0, 0), put(box(0.08, 0.2, 0.4, steel), -0.2, 0, 0.2), put(box(0.08, 0.2, 0.4, steel), 0.2, 0, 0.2))
    g.add(arm)
    this.anim.push((t) => {
      turn.rotation.z = Math.sin(t * 0.8) * 0.9
      lower.rotation.x = 0.35 + Math.sin(t * 1.6) * 0.16
      upper.rotation.x = 1.75 + Math.sin(t * 1.6 + 0.6) * 0.25
    })
    g.add(put(box(1, 0.8, 1.7, steel), ux + 3.4, uy + 1.5, 1.1), put(box(0.7, 0.03, 0.5, screen, 0.01), ux + 3.4, uy + 1.09, 1.45))

    // Merkez: L3 core switch, arkasında ASA güvenlik duvarı
    this.core = [0, -0.6], this.asa = [0, 1.9]
    g.add(put(box(2.5, 1.3, 0.5, ink), 0, -0.6, 0.3))
    for (let k = 0; k < 8; k++) g.add(put(box(0.18, 0.05, 0.16, steel, 0.01), -0.95 + k * 0.27, -1.26, 0.32))
    this.wall = mat('#e2543a', { roughness: 0.7 })
    const brick = new THREE.Group()
    for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
      const w = 0.62, off = r % 2 ? 0.3 : 0
      brick.add(put(box(w - 0.05, 0.5, 0.3, this.wall, 0.04), -0.93 + c * w + off - 0.15, 0, r * 0.34))
    }
    brick.position.set(0, 1.9, 0.18)
    g.add(brick)
    const t1 = label('L3 core', '#17294a'); t1.scale.setScalar(0.72); g.add(put(t1, 0.05, -1.75, 0.03))
    const t2 = label('ASA', '#ffffff'); t2.scale.setScalar(0.8); t2.rotation.x = Math.PI / 2; g.add(put(t2, 0.6, 1.63, 1.42))

    // Kablolar
    this.routes = {}
    for (const [id, z] of Object.entries(ZONES)) {
      const sx = Math.sign(z.at[0]), sy = Math.sign(z.at[1])
      const edge = [z.at[0] - (sx * z.size[0]) / 2 + sx * 0.5, z.at[1] - sy * 0.6]
      const pts = [[...edge, 0.42], [edge[0] - sx * 0.8, edge[1], 0.2], [sx * 1.7, z.at[1] - sy * 1.6, 0.13], [sx * 1.6, sy > 0 ? 0.5 : -1.2, 0.13], [sx * 1.2, -0.6 + sy * 0.25, 0.3]]
      // Üretim adası çekirdeğe çok yakın; kablosu üst kenardan girer
      const via = id === 'uretim' ? [[2.7, -1.9, 0.42], [2.65, -1.05, 0.2], [2.1, -0.62, 0.14], [1.2, -0.6, 0.3]] : pts
      const curve = new THREE.CatmullRomCurve3(via.map((p) => new THREE.Vector3(...p)), false, 'centripetal')
      this.routes[id] = curve
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.1, 8), mat(z.color, { roughness: 0.45 })))
    }
    this.up = new THREE.CatmullRomCurve3([[0, -0.6, 0.65], [0, 0.4, 0.8], [0, 1.6, 0.9]].map((p) => new THREE.Vector3(...p)))
    g.add(new THREE.Mesh(new THREE.TubeGeometry(this.up, 20, 0.1, 8), mat('#17294a')))

    this.packetMat = new THREE.MeshStandardMaterial({ color: '#ffc400', emissive: '#ffc400', emissiveIntensity: 0.6, roughness: 0.3 })
    this.packet = box(0.52, 0.52, 0.4, this.packetMat, 0.1)
    this.packet.visible = false
    g.add(this.packet)

    g.traverse((o) => { if (o.isMesh && !o.userData.flat) o.castShadow = o.receiveShadow = true })
    this.job = null
    this.v = new THREE.Vector3()
  }

  /** Paketi yola çıkarır; done(izin) kararı güvenlik duvarında verir. */
  send(from, to, done) {
    const [ok] = POLICY[`${from}>${to}`]
    this.job = { from, to, ok, t: 0, done, told: false }
    this.packetMat.color.set('#ffc400')
    this.packetMat.emissive.set('#ffc400')
  }

  update(t, dt) {
    for (const f of this.anim) f(t)
    this.blink.forEach((l, i) => (l.visible = Math.sin(t * (5 + (i % 5)) + i * 2.1) > -0.4))
    this.wall.emissive.set('#000000')
    for (const m of Object.values(this.pads)) m.emissive.set('#000000')
    const j = this.job
    this.packet.visible = !!j
    if (!j) return
    j.t += dt
    const { v } = this
    const A = 1.0, B = 0.55, ease = (k) => k * k * (3 - 2 * k)
    let k = j.t
    if (k < A) this.routes[j.from].getPointAt(ease(k / A), v)
    else if ((k -= A) < B) this.up.getPointAt(ease(k / B), v)
    else {
      k -= B
      if (!j.told) { j.told = true; j.done(j.ok) }
      if (!j.ok) {
        // Reddedildi: duvardan seker, düşer
        this.packetMat.color.set('#e2262e'); this.packetMat.emissive.set('#e2262e')
        this.wall.emissive.set('#ff2a10'); this.wall.emissiveIntensity = Math.max(0, 1 - k * 1.2)
        v.set(k * 1.5, 1.45 - k * 2.6, Math.max(0.3, 0.9 + k * 3.2 - k * k * 5.6))
        this.packet.rotation.set(k * 5, k * 3, 0)
        if (k > 1.5) this.job = null
      } else if (k < B) this.up.getPointAt(1 - ease(k / B), v)
      else if ((k -= B) < A) this.routes[j.to].getPointAt(1 - ease(k / A), v)
      else {
        k -= A
        this.routes[j.to].getPointAt(0, v)
        this.packetMat.color.set('#12d66a'); this.packetMat.emissive.set('#12d66a')
        const m = this.pads[j.to]
        m.emissive.set(ZONES[j.to].color); m.emissiveIntensity = Math.max(0, 1 - k)
        if (k > 1.2) this.job = null
      }
    }
    if (!j || j.ok) this.packet.rotation.set(0, 0, 0)
    this.packet.position.copy(v).setZ(v.z + 0.18)
  }
}
