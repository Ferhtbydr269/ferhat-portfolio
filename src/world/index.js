import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { Cable } from './cable.js'
import { makePlug } from './plug.js'
import { Switch48 } from './switch.js'
import { Jack } from './jack.js'
import { Factory } from './factory.js'
import { catmull, namePath, relax, resample, stackCrossings } from './path.js'

const EYE = 1500 // kameranın duvara uzaklığı
const PAD = 140 // tuval ekrandan bu kadar taşar; kaydırma sırasında kenar görünmez
const STEP = 4

/**
 * Sayfanın kendisi sahnenin duvarı: 1 birim = 1 CSS pikseli.
 * Tuval sayfayla birlikte kaydığı için 3B nesneler yazıya göre titremez.
 */
export class World {
  constructor(page, canvas, { reduced }) {
    this.page = page
    this.canvas = canvas
    this.reduced = reduced
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap

    this.scene = new THREE.Scene()
    const pm = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
    this.camera = new THREE.PerspectiveCamera(30, 1, 300, 2600)

    this.sun = new THREE.DirectionalLight('#fffaf0', 2.75)
    this.sun.castShadow = true
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 1.2
    this.sun.shadow.radius = 5
    this.fill = new THREE.HemisphereLight('#ffffff', '#9fb0ba', 0.7)
    this.torch = new THREE.PointLight('#ffe2a8', 0, 1100, 1.1)
    this.scene.add(this.sun, this.sun.target, this.fill, this.torch)

    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: '#0b1a33', opacity: 0.34 }))
    this.floor.receiveShadow = true
    this.scene.add(this.floor)

    this.ptr = { x: -9999, y: 9999, k: 0, tx: -9999, ty: 9999, tk: 0 }
    this.night = 0
    this.nightTarget = 0
    this.clock = 0
    this.intro = reduced ? 1 : 0
    this.awake = 0
    this.listeners = { link: [], end: [] }
    this.tmp = { a: new THREE.Vector3(), b: new THREE.Vector3(), m: new THREE.Matrix4(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3() }
  }

  on(name, fn) { this.listeners[name].push(fn) }
  emit(name, v) { this.listeners[name].forEach((f) => f(v)) }

  rect(el) {
    const p = this.page.getBoundingClientRect(), r = el.getBoundingClientRect()
    return { left: r.left - p.left, top: r.top - p.top, width: r.width, height: r.height }
  }

  /** Sahneyi HTML'deki yer tutuculara göre kurar. */
  layout() {
    const W = this.page.clientWidth
    if (W !== this.W) this.rebuild(W)
    this.vh = this.measureVh()
    this.H = this.vh + PAD * 2
    this.canvas.style.width = `${W}px`
    this.canvas.style.height = `${this.H}px`
    const cap = Math.sqrt((matchMedia('(pointer: coarse)').matches ? 2.6e6 : 4.2e6) / (W * this.H))
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2, Math.max(1, cap)))
    this.renderer.setSize(W, this.H, false)
    this.camera.aspect = W / this.H
    this.camera.fov = (Math.atan(this.H / 2 / EYE) * 360) / Math.PI
    this.camera.updateProjectionMatrix()
    this.floor.scale.set(W * 1.6, this.H * 1.6, 1)

    const c = this.sun.shadow.camera
    c.left = -W * 0.62; c.right = W * 0.62; c.top = this.H * 0.62; c.bottom = -this.H * 0.62
    c.near = 200; c.far = 2400
    c.updateProjectionMatrix()
    const map = W < 720 ? 1536 : 2048
    if (this.sun.shadow.mapSize.x !== map) {
      this.sun.shadow.mapSize.set(map, map)
      this.sun.shadow.map?.dispose()
      this.sun.shadow.map = null
    }

    const sw = this.rect(this.page.querySelector('[data-slot="switch"]'))
    this.sw.group.position.set(sw.left, -sw.top, 0)
    const fa = this.rect(this.page.querySelector('[data-slot="factory"]'))
    this.factory.group.position.set(fa.left + fa.width / 2, -(fa.top + fa.height * 0.47), this.factory.unit * 2.75)
    this.factoryY = [fa.top, fa.top + fa.height]
    this.switchY = [sw.top, sw.top + sw.height]
    const ja = this.rect(this.page.querySelector('[data-slot="jack"]'))
    this.jack.group.position.set(ja.left + ja.width / 2, -(ja.top + ja.height / 2), 0)
    this.route()
    this.wake()
  }

  measureVh() {
    // Mobilde adres çubuğu açılıp kapanınca sahneyi yeniden kurma
    const h = innerHeight
    return this.vh && Math.abs(h - this.vh) < 130 && matchMedia('(pointer: coarse)').matches ? Math.max(this.vh, h) : h
  }

  rebuild(W) {
    this.W = W
    this.things?.forEach((o) => {
      this.scene.remove(o)
      o.traverse?.((m) => { m.geometry?.dispose() })
    })
    const r = (this.r = Math.max(5.6, Math.min(12.5, W * 0.0083)))
    const box = this.page.querySelector('[data-slot="switch"]')
    this.sw = new Switch48({ width: box.clientWidth })
    box.style.height = `${this.sw.height}px`
    this.jack = new Jack({ size: Math.min(190, Math.max(130, W * 0.13)), hole: r * 3.5 })
    this.factory = new Factory(Math.min(this.page.querySelector('[data-slot="factory"]').clientWidth, 980))
    this.a = new Cable({ color: '#ffcd0a', ink: '#6b4a00', glow: '#fff1b8', radius: r })
    this.b = new Cable({ color: '#1c4fff', ink: '#dfe8ff', glow: '#a9c4ff', radius: r })
    this.plugA = makePlug(r, '#ffcd0a')
    this.plugB = makePlug(r, '#1c4fff')
    this.plugB0 = makePlug(r, '#1c4fff')
    // Fiş, switch'in port genişliğine otursun
    this.dockScale = Math.min(1, (this.sw.hole * 0.94) / this.plugA.userData.width)
    this.plugB0.scale.setScalar(this.dockScale)
    this.things = [this.sw.group, this.jack.group, this.factory.group, this.a.mesh, this.b.mesh, this.plugA, this.plugB, this.plugB0]
    this.scene.add(...this.things)
    this.sw.instant = this.reduced
    this.linkedA = this.linkedB = undefined
  }

  waypoints(id) {
    return [...this.page.querySelectorAll(`[data-wp="${id}"]`)]
      .filter((e) => e.offsetParent !== null)
      .map((e) => { const q = this.rect(e); return [q.left + q.width / 2, -(q.top + q.height / 2), this.r] })
  }

  route() {
    const { r } = this
    const len = this.plugA.userData.length
    const seat = r * 2.4 // fişin prizin içine giren kısmı

    const slot = this.rect(this.page.querySelector('[data-slot="name"]'))
    const name = namePath(slot, r)
    const p1 = this.sw.portAt(0)
    const reach = len * this.dockScale - seat * this.dockScale
    const inA = [
      [p1.x - r * 2, p1.y + 190, r], [p1.x - r, p1.y + 96, p1.z + r * 5], [p1.x, p1.y + 22, p1.z + reach + r * 7],
      [p1.x, p1.y, p1.z + reach + r * 3.4], [p1.x, p1.y, p1.z + reach + r * 1.4], [p1.x, p1.y, p1.z + reach],
    ]
    const entry = [[-160, name[0][1] - 40, r], [-70, name[0][1] - 12, r]]
    let a = [...catmull([...entry, name[0]], 10), ...name.slice(1)]
    a = a.concat(catmull([name[name.length - 1], ...this.waypoints('a'), ...inA], 26).slice(1))
    a = resample(relax(a, 10), STEP)
    this.nameEnd = a.findIndex((p) => p[1] < name[0][1] - slot.height * 0.6) * STEP
    a = stackCrossings(a, r, STEP, a.length - 90)
    this.a.build(relax(a, 10), STEP, { stiffEnd: 260 })

    const p2 = this.sw.portAt(47)
    const j = this.jack.portAt()
    const reachJ = len - seat
    let b = [
      [p2.x, p2.y, p2.z + reach], [p2.x, p2.y, p2.z + reach + r * 1.4], [p2.x, p2.y, p2.z + reach + r * 3.4],
      [p2.x, p2.y - 26, p2.z + reach + r * 7], [p2.x - r, p2.y - 110, p2.z + r * 4], [p2.x - r * 3, p2.y - 210, r],
      ...this.waypoints('b'),
      [j.x + r * 4, j.y + 210, r], [j.x + r, j.y + 105, j.z + r * 5], [j.x, j.y + 24, j.z + reachJ + r * 7],
      [j.x, j.y, j.z + reachJ + r * 3.4], [j.x, j.y, j.z + reachJ + r * 1.4], [j.x, j.y, j.z + reachJ],
    ]
    b = resample(relax(catmull(b, 40), 10), STEP)
    b = stackCrossings(b, r, STEP, b.length - 90)
    this.b.build(relax(b, 10), STEP, { stiffStart: 260, stiffEnd: 260 })
    this.a.setHead(Math.min(this.a.head, this.a.length), 34)
    this.b.setHead(Math.min(this.b.head, this.b.length), 34)
    this.plugB0.position.set(...b[0])
    this.orient(this.plugB0, this.tmp.z.set(0, 0, -1), this.tmp.y.set(0, 1, 0))
    this.jackY = -j.y
  }

  orient(obj, dir, up) {
    const { m, x } = this.tmp
    x.crossVectors(up, dir).normalize()
    m.makeBasis(x, up.clone().crossVectors(dir, x).normalize(), dir)
    obj.quaternion.setFromRotationMatrix(m)
  }

  placePlug(plug, cable, scaleEnd) {
    const { a, b, z, y } = this.tmp
    const up = cable.sample(cable.head, a)
    cable.sample(cable.head - 16, b)
    z.subVectors(a, b).normalize()
    y.copy(up).addScaledVector(z, -up.dot(z)).normalize()
    this.orient(plug, z, y)
    plug.position.copy(a).addScaledVector(z, -this.r * 0.4)
    const near = Math.min(1, Math.max(0, 1 - (cable.length - cable.head) / 300))
    plug.scale.setScalar(1 + (scaleEnd - 1) * near)
    plug.visible = cable.head > 4
  }

  pointer(x, y) {
    const p = this.page.getBoundingClientRect()
    if (this.ptr.tx === -9999) { this.ptr.x = x - p.left; this.ptr.y = -(y - p.top) }
    this.ptr.cx = x; this.ptr.cy = y
    this.ptr.tk = 1
    this.wake()
  }
  pointerOut() { this.ptr.tk = 0; this.wake() }

  setNight(on) { this.nightTarget = on ? 1 : 0; this.wake() }
  wake(s = 0.6) { this.awake = Math.max(this.awake, s) }

  start() {
    let last = performance.now()
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (this.frame(dt)) this.renderer.render(this.scene, this.camera)
    }
    this.raf = requestAnimationFrame(loop)
  }

  /** true dönerse çizim gerekir. Hiçbir şey kıpırdamıyorsa GPU dinlenir. */
  frame(dt) {
    const y = Math.max(0, scrollY)
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight)
    const seen = ([a, b]) => b > y - 60 && a < y + this.vh + 60
    this.clock += dt

    if (y !== this.lastY) { this.lastY = y; this.wake(0.4) }

    // Kablo ne kadar döşensin?
    const eye = y + this.vh * (0.74 + 0.3 * Math.pow(y / max, 3))
    if (this.intro < 1 && this.ready) { this.intro = Math.min(1, this.intro + dt / 2.6); this.wake() }
    let goalA = this.a.lengthAtY(eye)
    if (this.intro < 1) {
      const e = this.intro
      goalA *= e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2
      this.a.setHead(goalA, 34)
    } else this.follow(this.a, goalA, dt)
    const linkedA = this.a.head > this.a.length - 3
    if (linkedA !== this.linkedA) { this.linkedA = linkedA; this.sw.setLinked(linkedA); this.emit('link', linkedA) }
    const goalB = linkedA && eye > this.switchY[1] ? this.b.lengthAtY(eye) : 0
    this.follow(this.b, goalB, dt)
    const linkedB = this.b.head > this.b.length - 3
    if (linkedB !== this.linkedB) { this.linkedB = linkedB; this.emit('end', linkedB) }

    const seeSwitch = seen(this.switchY), seeFactory = seen(this.factoryY)
    const seeJack = this.jackY > y - 200 && this.jackY < y + this.vh + 200
    if (!this.reduced && ((seeSwitch && linkedA) || seeFactory || (seeJack && linkedB))) this.wake(0.05)
    if (this.factory.job) this.wake(0.05)
    if (Math.abs(this.night - this.nightTarget) > 0.002) { this.night += (this.nightTarget - this.night) * Math.min(1, dt * 5); this.wake(0.1) } else this.night = this.nightTarget
    if (this.night > 0.5 && !this.reduced) this.wake(0.05)

    if (this.awake <= 0) return false
    this.awake -= dt

    // İmleç
    const p = this.ptr
    if (p.cx !== undefined) {
      const pr = this.page.getBoundingClientRect()
      p.tx = p.cx - pr.left; p.ty = -(p.cy - pr.top)
      const f = Math.min(1, dt * 9)
      p.x += (p.tx - p.x) * f; p.y += (p.ty - p.y) * f
      p.k += (p.tk - p.k) * Math.min(1, dt * 6)
      if (Math.hypot(p.tx - p.x, p.ty - p.y) > 0.4 || Math.abs(p.tk - p.k) > 0.01) this.wake(0.1)
    }
    for (const c of [this.a, this.b]) {
      c.uniforms.uPtr.value.set(p.x, p.y, this.reduced ? 0 : p.k * this.r * 2.6)
      c.uniforms.uReach.value = this.r * 9
      c.uniforms.uTime.value = this.clock
      c.uniforms.uNight.value = this.night
    }

    this.placePlug(this.plugA, this.a, this.dockScale)
    this.placePlug(this.plugB, this.b, 1)
    this.plugB0.visible = linkedA

    // Kamera ve tuval sayfayla birlikte
    const top = y - PAD
    this.canvas.style.transform = `translate3d(0,${top}px,0)`
    const cy = -(top + this.H / 2)
    this.camera.position.set(this.W / 2, cy, EYE)
    this.camera.lookAt(this.W / 2, cy, 0)
    this.floor.position.set(this.W / 2, cy, 0)
    this.sun.target.position.set(this.W / 2, cy, 0)
    this.sun.position.set(this.W / 2 - 520, cy + 620, 1000)

    // Işık
    const n = this.night
    this.sun.intensity = 2.75 - 2.57 * n
    this.fill.intensity = 0.6 - 0.5 * n
    this.scene.environmentIntensity = 0.5 - 0.38 * n
    this.floor.material.opacity = 0.34 + 0.2 * n
    this.torch.intensity = n * 900
    this.torch.position.set(p.k > 0.05 ? p.x : this.W * 0.7, p.k > 0.05 ? p.y : cy + this.vh * 0.2, 240)

    this.a.mesh.visible = y < this.switchY[1] + this.vh
    this.b.mesh.visible = this.b.head > 2
    this.sw.group.visible = seen([this.switchY[0] - 100, this.switchY[1] + 100])
    this.factory.group.visible = seen([this.factoryY[0] - 300, this.factoryY[1] + 300])
    if (this.sw.group.visible) this.sw.update(this.reduced ? 3 : this.clock, n > 0.5)
    if (this.factory.group.visible) this.factory.update(this.reduced ? 1.2 : this.clock, dt)
    this.jack.update(this.reduced ? 0 : this.clock, linkedB)
    return true
  }

  follow(cable, goal, dt) {
    const d = goal - cable.head
    if (Math.abs(d) < 0.5) { if (d) cable.setHead(goal, 34); return }
    cable.setHead(this.reduced ? goal : cable.head + d * Math.min(1, dt * 6.5), 34)
    this.wake(0.1)
  }
}
