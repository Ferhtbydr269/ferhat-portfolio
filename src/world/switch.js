import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const PORTS = 48
const C = {
  off: new THREE.Color('#24344d'), green: new THREE.Color('#2bff8a'), amber: new THREE.Color('#ffae1a'),
  red: new THREE.Color('#ff3b30'), blue: new THREE.Color('#4c8dff'), white: new THREE.Color('#f2fbff'), pink: new THREE.Color('#ff6ad5'),
}

export function haloTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  const f = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  f.addColorStop(0, 'rgba(255,255,255,1)')
  f.addColorStop(0.25, 'rgba(255,255,255,.35)')
  f.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = f
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }
const blink = (i, t, rate = 7) => (hash(i * 3.7 + Math.floor(t * rate + hash(i) * 9) * 1.3) > 0.45 ? 1 : 0.28)

/** Her konu, 48 ışığın üstünde küçük bir gösteri. Dönüş: [renk, parlaklık]. */
const SHOWS = {
  idle: (i, t) => [C.green, blink(i, t)],
  vlan: (i, t, p) => {
    const v = Math.floor(i / 12)
    const talk = Math.floor(t * 1.6) % 4 === v
    return [[C.green, C.amber, C.blue, C.pink][v], talk ? 0.45 + 0.55 * blink(i, t, 12) : 0.4]
  },
  stp: (i, t) => {
    const k = t % 6
    if (k < 2.2) return [C.white, hash(i + Math.floor(t * 26)) > 0.4 ? 1 : 0.15]
    if (i === 23) return [C.amber, 1]
    return [C.green, blink(i, t, 5)]
  },
  etherchannel: (i, t) => {
    const four = i >= 16 && i < 24
    if (!four) return [C.green, 0.16]
    const k = t % 4
    if (k > 2 && i === 18) return [C.red, 0.9]
    return [C.green, 0.55 + 0.45 * Math.sin(t * 9 - (i - 16) * 0.15)]
  },
  ospf: (i, t, p) => {
    const k = t % 4.6
    const d = Math.hypot((p.col - 2) * 1, (p.row - 0) * 2)
    if (k < 2.6) return [C.blue, Math.max(0.14, 1 - Math.abs(d - k * p.cols * 0.42) / 2.6)]
    return p.row === 0 ? [C.green, 0.4 + 0.6 * Math.max(0, Math.sin(p.col * 0.55 - t * 9))] : [C.blue, 0.16]
  },
  hsrp: (i, t, p) => {
    const k = t % 5
    const left = p.col < p.cols / 2
    if (left) return k < 2 ? [C.green, blink(i, t, 9)] : k < 2.5 ? [C.red, 1] : [C.red, 0.12]
    return k < 2.5 ? [C.amber, 0.3] : [C.green, blink(i, t, 9)]
  },
  dhcp: (i, t) => {
    if (i === 0) return [C.blue, 0.6 + 0.4 * Math.sin(t * 5)]
    const bad = 5 + Math.floor(hash(Math.floor(t / 1.4)) * 40)
    if (i === bad) return [C.red, t % 1.4 < 0.8 ? 1 : 0.2]
    return [C.green, 0.3]
  },
  dai: (i, t) => {
    const k = (t % 5) / 3.4
    const at = k * PORTS
    if (i === 29 && at > 29) return [C.red, k < 1 ? 1 : 0.35]
    if (Math.abs(i - at) < 2) return [C.white, 1]
    return [C.green, i < at ? 0.75 : 0.18]
  },
  gre: (i, t, p) => {
    const end = p.col === 0 || p.col === p.cols - 1
    if (p.row !== 0) return [C.blue, 0.1]
    if (end) return [C.green, 1]
    return [C.blue, Math.max(0.18, 1 - Math.abs(((t * p.cols * 0.7) % (p.cols * 1.2)) - p.col) / 2)]
  },
  wlan: (i, t, p) => {
    const d = Math.hypot(p.col - (p.cols - 1) / 2, (p.row - (p.rows - 1) / 2) * 1.6)
    return [C.blue, Math.max(0.12, 0.5 + 0.5 * Math.sin(d * 0.9 - t * 5))]
  },
}

export class Switch48 {
  constructor({ width, dark }) {
    const compact = width < 720
    this.cols = compact ? 12 : 24
    this.rows = compact ? 4 : 2
    this.width = width
    const padX = compact ? 14 : 34
    const side = compact ? 0 : 92
    const cell = (this.cell = (width - padX * 2 - side) / (this.cols + (compact ? 0.4 : 1.2)))
    this.hole = cell * 0.8
    const rowH = cell * 1.12
    const top = compact ? 34 : 44
    const height = (this.height = top + this.rows * rowH + (compact ? 22 : 26))
    const depth = (this.depth = compact ? 30 : 46)
    this.group = new THREE.Group()

    // Ön panel: gerçek delikler
    const face = new THREE.Shape()
    const rr = 7
    face.moveTo(rr, 0)
    face.lineTo(width - rr, 0); face.quadraticCurveTo(width, 0, width, -rr)
    face.lineTo(width, -height + rr); face.quadraticCurveTo(width, -height, width - rr, -height)
    face.lineTo(rr, -height); face.quadraticCurveTo(0, -height, 0, -height + rr)
    face.lineTo(0, -rr); face.quadraticCurveTo(0, 0, rr, 0)
    this.ports = []
    const hw = this.hole / 2, hh = hw * 0.8
    for (let i = 0; i < PORTS; i++) {
      const block = Math.floor(i / (this.cols * 2))
      const inBlock = i % (this.cols * 2)
      const col = Math.floor(inBlock / 2), row = (inBlock % 2) + block * 2
      const x = padX + (col + 0.5) * cell + (compact ? 0.2 * cell * (col >= 6) * 2 : Math.floor(col / 6) * cell * 0.4)
      const y = -(top + (row + 0.5) * rowH)
      this.ports.push({ x, y, col, row, cols: this.cols, rows: this.rows })
      const s = row % 2 ? -1 : 1
      const hole = new THREE.Path()
      // Tırnak çentiğiyle RJ45 kesiti
      const pts = [[-hw, -hh], [-hw, hh * 0.75], [-hw * 0.45, hh * 0.75], [-hw * 0.45, hh], [hw * 0.45, hh], [hw * 0.45, hh * 0.75], [hw, hh * 0.75], [hw, -hh]]
      pts.forEach(([a, b], k) => (k ? hole.lineTo(x + a, y + b * s) : hole.moveTo(x + a, y + b * s)))
      hole.closePath()
      face.holes.push(hole)
    }
    const metal = new THREE.MeshPhysicalMaterial({ color: '#1c2b45', roughness: 0.55, metalness: 0.25, clearcoat: 0.25, clearcoatRoughness: 0.6 })
    const panel = new THREE.Mesh(new THREE.ExtrudeGeometry(face, { depth: 20, bevelEnabled: true, bevelSize: 1.2, bevelThickness: 1.2, bevelSegments: 2 }), metal)
    panel.position.z = depth - 21.2
    const back = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth - 20, 3, 6), metal)
    back.position.set(width / 2, -height / 2, (depth - 20) / 2)
    const pit = new THREE.Mesh(new THREE.PlaneGeometry(width - 20, height - 20), new THREE.MeshBasicMaterial({ color: '#05080f' }))
    pit.position.set(width / 2, -height / 2, depth - 19.8)
    this.group.add(panel, back, pit)

    // Priz içindeki altın pinler
    const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(this.hole * 0.045, this.hole * 0.34, 3), new THREE.MeshStandardMaterial({ color: '#c99a35', metalness: 1, roughness: 0.35 }), PORTS * 8)
    const m = new THREE.Matrix4()
    this.ports.forEach((p, i) => {
      const s = p.row % 2 ? -1 : 1
      for (let k = 0; k < 8; k++) pins.setMatrixAt(i * 8 + k, m.makeTranslation(p.x + (k - 3.5) * this.hole * 0.085, p.y - s * this.hole * 0.2, depth - 14))
    })
    this.group.add(pins)

    // Işıklar
    const lw = Math.max(4, cell * 0.2), lh = Math.max(3, cell * 0.1)
    this.leds = new THREE.InstancedMesh(new RoundedBoxGeometry(lw, lh, 3, 2, 1.2), new THREE.MeshBasicMaterial({ toneMapped: false }), PORTS)
    this.halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(cell * 1.5, cell * 1.5), new THREE.MeshBasicMaterial({ map: haloTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), PORTS)
    this.ports.forEach((p, i) => {
      const s = p.row % 2 ? -1 : 1
      const y = p.y + s * (this.hole * 0.4 + lh * 1.15)
      this.leds.setMatrixAt(i, m.makeTranslation(p.x, y, depth + 0.6))
      this.halos.setMatrixAt(i, m.makeTranslation(p.x, y, depth + 3))
      this.leds.setColorAt(i, C.off)
      this.halos.setColorAt(i, C.off)
    })
    this.leds.frustumCulled = this.halos.frustumCulled = pins.frustumCulled = false
    this.group.add(this.leds, this.halos)

    this.group.add(this.labels(width, height, depth, compact, side))
    this.group.traverse((o) => { if (o.isMesh && o !== this.halos && o !== pit) { o.castShadow = true; o.receiveShadow = true } })
    this.leds.castShadow = pins.castShadow = false
    this.show = 'idle'
    this.power = 0
    this.tmp = new THREE.Color()
  }

  labels(width, height, depth, compact, side) {
    const k = 2
    const c = document.createElement('canvas')
    c.width = width * k
    c.height = height * k
    const g = c.getContext('2d')
    g.scale(k, k)
    g.fillStyle = 'rgba(226,236,244,.92)'
    g.textBaseline = 'middle'
    g.font = `650 ${compact ? 12 : 16}px "Familjen Grotesk Variable", sans-serif`
    g.fillText('FB-48', compact ? 48 : 34, compact ? 14 : 18)
    g.font = `500 ${compact ? 9 : 11}px "Familjen Grotesk Variable", sans-serif`
    g.fillStyle = 'rgba(226,236,244,.6)'
    g.fillText('CCNA 200-301 lab switch', compact ? 90 : 90, compact ? 14.5 : 18.5)
    if (!compact) {
      g.textAlign = 'center'
      g.font = '500 10px "Familjen Grotesk Variable", sans-serif'
      this.ports.forEach((p, i) => { if (p.row === 0 && p.col % 6 === 0) g.fillText(`${i + 1}`, p.x - this.cell * 0.36, -p.y - this.cell * 0.62) })
      g.strokeStyle = 'rgba(226,236,244,.35)'
      g.strokeRect(width - side - 4, 48, side - 26, 28)
      g.strokeRect(width - side - 4, 86, side - 26, 28)
      g.fillText('uplink', width - side + 29, 62)
      g.fillText('konsol', width - side + 29, 100)
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    const p = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }))
    p.position.set(width / 2, -height / 2, depth + 0.5)
    p.userData.flat = true
    return p
  }

  /** Port ağzının sayfadaki yeri */
  portAt(i) {
    const p = this.ports[i]
    return new THREE.Vector3(this.group.position.x + p.x, this.group.position.y + p.y, this.depth)
  }

  setLinked(on) {
    if (on === this.linked) return
    this.linked = on
    this.since = null
  }

  update(t, night) {
    if (this.since === null) this.since = t
    const age = this.linked ? t - this.since + (this.instant ? 5 : 0) : -1
    const fn = SHOWS[this.show] || SHOWS.idle
    for (let i = 0; i < PORTS; i++) {
      const p = this.ports[i]
      const boot = age - 0.15 - (p.col + p.row * 0.5) * (1.1 / this.cols)
      let col = C.off, k = 0
      if (boot > 0) {
        // Önce turuncu (öğreniyor), sonra yeşil (iletiyor): STP'yi bilen gülümser
        if (boot < 0.55) { col = C.amber; k = 1 } else [col, k] = fn(i, t, p)
      }
      this.leds.setColorAt(i, this.tmp.copy(C.off).lerp(col, k))
      this.halos.setColorAt(i, this.tmp.copy(col).multiplyScalar(k * (night ? 0.75 : 0.3)))
    }
    this.leds.instanceColor.needsUpdate = this.halos.instanceColor.needsUpdate = true
  }
}
