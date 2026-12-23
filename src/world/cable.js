import * as THREE from 'three'

const RADIAL = 16

/** Kablo kılıfındaki baskı. Gerçek bir Cat6 kablonun üstünde ne yazıyorsa o, bir farkla. */
function jacketTexture(color, ink) {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 128
  const g = c.getContext('2d')
  g.fillStyle = color
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = ink
  g.font = '600 25px "Familjen Grotesk Variable", sans-serif'
  g.textBaseline = 'middle'
  g.fillText('FERHAT BAYDIR', 40, 66)
  g.fillText('CAT.6  U/UTP  4×2×23 AWG', 420, 66)
  g.fillText('T568B', 960, 66)
  g.fillText('MANİSA 2022–2027', 1240, 66)
  g.fillText('250 MHz', 1720, 66)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const DISPLACE = /* glsl */ `
  float grow = smoothstep(uHead - 280.0, uHead, aS);
  vec2 away = aCenter.xy - uPtr.xy;
  float d2 = dot(away, away);
  float push = uPtr.z * exp(-d2 / (uReach * uReach)) * aFlex * (1.0 - grow);
  transformed.xy += away / (sqrt(d2) + 26.0) * push;
  transformed.z += push * 0.35 + uLift * grow * grow;
  vS = aS;
`

export class Cable {
  constructor({ color, ink, glow, radius }) {
    this.radius = radius
    this.head = 0
    this.length = 0
    this.uniforms = {
      uHead: { value: 0 },
      uLift: { value: 0 },
      uReach: { value: 90 },
      uPtr: { value: new THREE.Vector3(-9999, 9999, 0) },
      uTime: { value: 0 },
      uNight: { value: 0 },
      uGlow: { value: new THREE.Color(glow) },
    }
    const patch = (shader) => {
      Object.assign(shader.uniforms, this.uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec3 aCenter; attribute float aS; attribute float aFlex;
          uniform float uHead, uLift, uReach; uniform vec3 uPtr; varying float vS;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${DISPLACE}`)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uHead, uTime, uNight; uniform vec3 uGlow; varying float vS;`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          if (vS > uHead) discard;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float lane = fract((vS - uTime * 520.0) / 760.0);
          float packet = smoothstep(0.80, 0.985, lane) * (1.0 - smoothstep(0.985, 1.0, lane));
          totalEmissiveRadiance += uGlow * (packet * 1.5 + 0.10) * uNight;`)
    }
    this.material = new THREE.MeshPhysicalMaterial({
      map: jacketTexture(color, ink),
      roughness: 0.42,
      clearcoat: 0.5,
      clearcoatRoughness: 0.16,
    })
    this.material.onBeforeCompile = patch
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
    this.depth.onBeforeCompile = patch
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material)
    this.mesh.customDepthMaterial = this.depth
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
  }

  /** pts: eşit aralıklı noktalar. stiffStart/End: uçlarda fareden etkilenmeyen uzunluk. */
  build(pts, step, { stiffStart = 0, stiffEnd = 0 } = {}) {
    const n = pts.length
    this.pts = pts
    this.step = step
    const len = (this.length = (n - 1) * step)
    this.stiff = { start: stiffStart, end: stiffEnd }
    const r = this.radius
    const ring = RADIAL + 1
    const pos = new Float32Array(n * ring * 3), nor = new Float32Array(n * ring * 3)
    const cen = new Float32Array(n * ring * 3), uv = new Float32Array(n * ring * 2)
    const aS = new Float32Array(n * ring), flex = new Float32Array(n * ring)
    this.ups = []
    const T = new THREE.Vector3(), prev = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1)
    const side = new THREE.Vector3(), axis = new THREE.Vector3()
    const repeat = r * 2 * Math.PI * 16
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]
      T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
      if (i === 0) {
        if (Math.abs(T.z) > 0.9) up.set(0, 1, 0)
      } else {
        // Dönmeyi en aza indiren çerçeve: baskı kablonun üstünde kalır.
        axis.crossVectors(prev, T)
        const s = axis.length()
        if (s > 1e-6) up.applyAxisAngle(axis.divideScalar(s), Math.asin(Math.min(1, s)))
      }
      // Duvarda yatarken baskı hep ziyaretçiye baksın
      const flat = 1 - Math.min(1, Math.abs(T.z) * 1.6)
      if (i > 0 && flat > 0) up.z += 0.12 * flat
      up.addScaledVector(T, -up.dot(T)).normalize()
      prev.copy(T)
      side.crossVectors(T, up)
      this.ups.push(up.clone())
      const s = i * step
      const f = Math.min(1, Math.max(0, (s - stiffStart) / 160)) * Math.min(1, Math.max(0, (len - stiffEnd - s) / 160))
      for (let j = 0; j < ring; j++) {
        const k = i * ring + j
        const th = (j / RADIAL) * Math.PI * 2
        // th = PI üst yüzey, baskının ortası
        const u = -Math.cos(th), v = Math.sin(th)
        const nx = up.x * u + side.x * v, ny = up.y * u + side.y * v, nz = up.z * u + side.z * v
        pos.set([pts[i][0] + nx * r, pts[i][1] + ny * r, pts[i][2] + nz * r], k * 3)
        nor.set([nx, ny, nz], k * 3)
        cen.set(pts[i], k * 3)
        uv.set([s / repeat, j / RADIAL], k * 2)
        aS[k] = s
        flex[k] = f
      }
    }
    const idx = new Uint32Array((n - 1) * RADIAL * 6)
    let q = 0
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < RADIAL; j++) {
      const a = i * ring + j, b = a + ring
      idx.set([a, b, a + 1, b, b + 1, a + 1], q)
      q += 6
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    g.setAttribute('aCenter', new THREE.BufferAttribute(cen, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setAttribute('aS', new THREE.BufferAttribute(aS, 1))
    g.setAttribute('aFlex', new THREE.BufferAttribute(flex, 1))
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    this.mesh.geometry.dispose()
    this.mesh.geometry = g

    // y'ye göre en uzak yay uzunluğu: kaydırma konumu -> kablo ne kadar döşendi
    this.reach = []
    let low = Infinity
    for (let i = 0; i < n; i++) if (pts[i][1] < low) { low = pts[i][1]; this.reach.push([-low, i * step]) }
  }

  /** Sayfanın verilen y'sine kadar inen kablo uzunluğu. */
  lengthAtY(y) {
    const R = this.reach
    if (y >= R[R.length - 1][0]) return this.length
    let lo = 0, hi = R.length - 1
    while (lo < hi) {
      const m = (lo + hi) >> 1
      R[m][0] < y ? (lo = m + 1) : (hi = m)
    }
    return R[lo][1]
  }

  setHead(v, liftMax) {
    this.head = v
    this.uniforms.uHead.value = v
    const left = Math.min(1, Math.max(0, (this.length - v) / 260))
    this.lift = liftMax * left * left
    this.uniforms.uLift.value = this.lift
  }

  /** Ucun konumu ve yönü (gölgelendiricideki kaldırma ile aynı). */
  sample(s, out) {
    const f = Math.min(this.pts.length - 1.001, Math.max(0, s / this.step))
    const i = Math.floor(f), t = f - i
    const a = this.pts[i], b = this.pts[i + 1] || a
    const x = Math.min(1, Math.max(0, (s - (this.head - 280)) / 280))
    const g = x * x * (3 - 2 * x)
    out.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + this.lift * g * g)
    return this.ups[Math.min(this.ups.length - 1, i)]
  }
}
