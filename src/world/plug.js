import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// T568B, 1'den 8'e. Tırnak arkada, uç yukarıda bakınca soldan sağa.
const T568B = [
  ['#f4f1ea', '#f07c1e'], ['#f07c1e'], ['#f4f1ea', '#1f9e4f'], ['#1f5fd6'],
  ['#f4f1ea', '#1f5fd6'], ['#1f9e4f'], ['#f4f1ea', '#7a4a26'], ['#7a4a26'],
]

/** RJ45 fiş. Kablo -z'den girer, uç +z'ye bakar, +y ziyaretçiye. r = kablo yarıçapı. */
export function makePlug(r, color) {
  const g = new THREE.Group()
  const w = r * 3.1, h = r * 2.2, len = r * 5.4, boot = r * 4.2
  const jacket = new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.2 })

  const profile = [[r * 1.02, 0], [r * 1.3, r * 0.25], [r * 1.34, r * 1.5], [r * 1.42, boot]].map((p) => new THREE.Vector2(...p))
  const sleeve = new THREE.Mesh(new THREE.LatheGeometry(profile, 24), jacket)
  sleeve.rotation.x = Math.PI / 2
  sleeve.scale.set(1.04, 1, 0.8)
  g.add(sleeve)
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(r * 1.33, r * 0.13, 8, 24), jacket)
    rib.position.z = r * (0.7 + i * 0.75)
    rib.scale.y = 0.82
    g.add(rib)
  }

  const clear = new THREE.MeshPhysicalMaterial({
    color: '#eaf3f6', roughness: 0.08, transparent: true, opacity: 0.38, clearcoat: 1, depthWrite: false,
  })
  const body = new THREE.Mesh(new RoundedBoxGeometry(w, h, len, 3, r * 0.18), clear)
  body.position.z = boot + len / 2 - r * 0.3
  body.renderOrder = 2
  g.add(body)
  const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, h * 0.32, len * 0.86), new THREE.MeshStandardMaterial({ color: '#cfdadf', roughness: 0.6 }))
  core.position.set(0, -h * 0.16, boot + len / 2 - r * 0.3)
  g.add(core)

  const pitch = (w * 0.84) / 8
  const wire = new THREE.CylinderGeometry(pitch * 0.42, pitch * 0.42, len * 0.9, 8)
  wire.rotateX(Math.PI / 2)
  const band = new THREE.CylinderGeometry(pitch * 0.45, pitch * 0.45, len * 0.1, 8)
  band.rotateX(Math.PI / 2)
  const gold = new THREE.MeshStandardMaterial({ color: '#e2b23c', metalness: 1, roughness: 0.28 })
  T568B.forEach(([base, stripe], i) => {
    const x = w * 0.42 - pitch * (i + 0.5)
    const m = new THREE.Mesh(wire, new THREE.MeshStandardMaterial({ color: base, roughness: 0.5 }))
    m.position.set(x, h * 0.14, boot + len * 0.46)
    g.add(m)
    if (stripe) for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(band, new THREE.MeshStandardMaterial({ color: stripe, roughness: 0.5 }))
      b.position.set(x, h * 0.14, boot + len * (0.16 + k * 0.22))
      g.add(b)
    }
    const pin = new THREE.Mesh(new THREE.BoxGeometry(pitch * 0.5, h * 0.3, len * 0.26), gold)
    pin.position.set(x, h * 0.36, boot + len * 0.78)
    g.add(pin)
  })

  const latch = new THREE.Mesh(new RoundedBoxGeometry(w * 0.42, h * 0.12, len * 0.95, 2, r * 0.06), clear)
  latch.position.set(0, -h * 0.68, boot + len * 0.36)
  latch.rotation.x = -0.12
  g.add(latch)

  g.traverse((o) => { if (o.isMesh) { o.castShadow = o !== core; o.receiveShadow = true } })
  g.userData = { length: boot + len - r * 0.3, width: w, boot, height: h }
  return g
}
