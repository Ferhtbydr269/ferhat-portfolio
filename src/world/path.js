// Kablonun izlediği yol: el yazısı "ferhat", sayfadaki işaret noktaları ve uçlardaki prizler.
// Birimler piksel. x sağa, y yukarı (sayfa aşağı indikçe y azalır), z ziyaretçiye doğru.

// "ferhat" tek çizgide. Taban çizgisi 0, küçük harf yüksekliği 100.
const FERHAT = [
  [-150, -6], [-95, -4], [-45, 16], [0, 62], [42, 130], [66, 190], [60, 234], [34, 242], [14, 200], [8, 120], [4, 30],
  [0, -60], [6, -112], [36, -126], [60, -92], [58, -40], [66, -6], [98, 8],
  [140, 36], [168, 70], [162, 102], [134, 102], [116, 64], [126, 16], [162, -2], [200, 20],
  [230, 64], [242, 106], [262, 116], [280, 92], [308, 88], [322, 62], [320, 22], [340, -2], [372, 16],
  [410, 78], [438, 150], [446, 216], [426, 246], [402, 218], [394, 130], [390, 50], [392, 2], [408, 2],
  [420, 58], [448, 100], [482, 88], [490, 42], [504, 2], [534, -2],
  [572, -6], [606, 8], [626, 56], [622, 100], [596, 116], [562, 100], [544, 58], [552, 18], [578, 4], [608, 20], [630, 64], [642, 108],
  [646, 56], [658, 8], [688, 2],
  [720, 50], [746, 120], [760, 196], [752, 226], [738, 190], [730, 100], [730, 24], [748, -4], [778, 2],
  [794, 30], [772, 66], [716, 94], [668, 116], [672, 140], [740, 146], [836, 140],
]
export const NAME_BOX = { minX: -20, maxX: 850, minY: -130, maxY: 250 }
const SLANT = 0.2

const lerpP = (a, b, ta, tb, t) => {
  const k = tb - ta || 1e-6
  return a.map((v, d) => (v * (tb - t) + b[d] * (t - ta)) / k)
}

export function catmull(P, n = 14) {
  const out = []
  const at = (i) => P[Math.max(0, Math.min(P.length - 1, i))]
  for (let i = 0; i < P.length - 1; i++) {
    let [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    if (i === 0) p0 = p1.map((v, d) => 2 * v - p2[d])
    if (i === P.length - 2) p3 = p2.map((v, d) => 2 * v - p1[d])
    const step = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(...a.map((v, d) => v - b[d]))))
    const t0 = 0, t1 = step(p0, p1), t2 = t1 + step(p1, p2), t3 = t2 + step(p2, p3)
    for (let s = 0; s < n; s++) {
      const t = t1 + ((t2 - t1) * s) / n
      const a1 = lerpP(p0, p1, t0, t1, t), a2 = lerpP(p1, p2, t1, t2, t), a3 = lerpP(p2, p3, t2, t3, t)
      const b1 = lerpP(a1, a2, t0, t2, t), b2 = lerpP(a2, a3, t1, t3, t)
      out.push(lerpP(b1, b2, t1, t2, t))
    }
  }
  out.push(P[P.length - 1].slice())
  return out
}

export function relax(P, iterations) {
  for (let k = 0; k < iterations; k++) {
    P = P.map((p, i) =>
      i === 0 || i === P.length - 1 ? p : p.map((v, d) => v * 0.5 + (P[i - 1][d] + P[i + 1][d]) * 0.25))
  }
  return P
}

export function resample(P, step) {
  const out = [P[0].slice()]
  let carry = 0
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i]
    const len = Math.hypot(...a.map((v, d) => v - b[d]))
    let t = step - carry
    while (t <= len) {
      out.push(a.map((v, d) => v + ((b[d] - v) * t) / len))
      t += step
    }
    carry = len - (t - step)
  }
  out.push(P[P.length - 1].slice())
  return out
}

/** El yazısını verilen dikdörtgene yerleştirir. */
export function namePath(rect, r) {
  const w = NAME_BOX.maxX - NAME_BOX.minX
  const scale = rect.width / w
  const base = rect.top + NAME_BOX.maxY * scale
  const pts = relax(catmull(FERHAT, 14), 60)
  return pts.map(([x, y]) => [rect.left + (x + y * SLANT - NAME_BOX.minX) * scale, -(base - y * scale), r])
}

/** Kablonun kendi üstünden geçtiği yerlerde üsttekini kaldırır; plastik plastiğin içinden geçmez. */
export function stackCrossings(P, r, step, limit) {
  const n = Math.min(P.length, limit)
  const gap = Math.ceil((r * 5) / step)
  const need = r * 2.02
  const cell = need
  for (let pass = 0; pass < 2; pass++) {
    const grid = new Map()
    const lift = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const j = i - gap
      if (j >= 0) {
        const key = `${Math.floor(P[j][0] / cell)},${Math.floor(P[j][1] / cell)}`
        if (!grid.has(key)) grid.set(key, [])
        grid.get(key).push(j)
      }
      const cx = Math.floor(P[i][0] / cell), cy = Math.floor(P[i][1] / cell)
      let z = P[i][2]
      for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) {
        for (const k of grid.get(`${cx + gx},${cy + gy}`) || []) {
          const d = Math.hypot(P[i][0] - P[k][0], P[i][1] - P[k][1])
          if (d < need) z = Math.max(z, P[k][2] + lift[k] + Math.sqrt(need * need - d * d))
        }
      }
      lift[i] = z - P[i][2]
    }
    // Kablo keskin bükülmez: yükselişi iki yana yay.
    const reach = Math.ceil((r * 6) / step)
    const wide = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      for (let k = Math.max(0, i - reach); k < Math.min(n, i + reach); k++) {
        const f = 1 - Math.abs(k - i) / reach
        wide[i] = Math.max(wide[i], lift[k] * f * f * (3 - 2 * f))
      }
    }
    for (let i = 0; i < n; i++) P[i][2] += wide[i]
  }
  return P
}
