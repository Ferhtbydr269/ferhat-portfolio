import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { haloTexture } from './switch.js'

/** Duvar prizi. Kablo burada biter. */
export class Jack {
  constructor({ size, hole }) {
    this.size = size
    this.depth = 16
    this.group = new THREE.Group()
    const plastic = new THREE.MeshPhysicalMaterial({ color: '#f6f7f5', roughness: 0.42, clearcoat: 0.3 })
    const s = size / 2, r = size * 0.1
    const shape = new THREE.Shape()
    shape.moveTo(-s + r, -s); shape.lineTo(s - r, -s); shape.quadraticCurveTo(s, -s, s, -s + r)
    shape.lineTo(s, s - r); shape.quadraticCurveTo(s, s, s - r, s)
    shape.lineTo(-s + r, s); shape.quadraticCurveTo(-s, s, -s, s - r)
    shape.lineTo(-s, -s + r); shape.quadraticCurveTo(-s, -s, -s + r, -s)
    const hw = hole / 2, hh = hole * 0.42
    const cut = new THREE.Path()
    ;[[-hw, -hh], [-hw, hh * 0.75], [-hw * 0.45, hh * 0.75], [-hw * 0.45, hh], [hw * 0.45, hh], [hw * 0.45, hh * 0.75], [hw, hh * 0.75], [hw, -hh]]
      .forEach(([a, b], k) => (k ? cut.lineTo(a, b) : cut.moveTo(a, b)))
    cut.closePath()
    shape.holes.push(cut)
    const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 13, bevelEnabled: true, bevelSize: 2, bevelThickness: 3, bevelSegments: 5 }), plastic)
    const pit = new THREE.Mesh(new THREE.PlaneGeometry(hole * 1.4, hole * 1.4), new THREE.MeshBasicMaterial({ color: '#0a0f1a' }))
    pit.position.z = 0.5
    this.group.add(plate, pit)
    for (const sy of [-1, 1]) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.03, size * 0.03, 2, 20), new THREE.MeshStandardMaterial({ color: '#c3cbcf', metalness: 0.9, roughness: 0.35 }))
      screw.rotation.x = Math.PI / 2
      screw.position.set(0, sy * size * 0.38, 16)
      const slot = new THREE.Mesh(new THREE.BoxGeometry(size * 0.05, size * 0.008, 1), new THREE.MeshBasicMaterial({ color: '#59656c' }))
      slot.position.set(0, sy * size * 0.38, 17.2)
      slot.rotation.z = sy * 0.6
      this.group.add(screw, slot)
    }
    this.led = new THREE.Mesh(new RoundedBoxGeometry(size * 0.07, size * 0.03, 3, 2, 1), new THREE.MeshBasicMaterial({ color: '#b9c2c6', toneMapped: false }))
    this.led.position.set(-size * 0.3, size * 0.2, 16.5)
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(size * 0.6, size * 0.6), new THREE.MeshBasicMaterial({ map: haloTexture(), color: '#2bff8a', transparent: true, depthWrite: false, opacity: 0 }))
    this.halo.position.copy(this.led.position).setZ(19)
    this.group.add(this.led, this.halo)
    this.group.traverse((o) => { if (o.isMesh && o !== this.halo) o.castShadow = o.receiveShadow = true })
  }

  portAt() {
    return this.group.position.clone().setZ(this.depth)
  }

  update(t, linked) {
    const on = linked && Math.sin(t * 13) + Math.sin(t * 7.3) > -0.9
    this.led.material.color.set(linked ? (on ? '#12d66a' : '#0a8f47') : '#b9c2c6')
    this.halo.material.opacity = linked ? (on ? 0.55 : 0.2) : 0
  }
}
