/**
 * Voxel Christmas trees with blinking lights (2026-12-17, user request) —
 * temporary, purely visual, only built when CHRISTMAS_DECORATIONS is on (see
 * src/config/christmas.ts, where the trees' positions and sizes live).
 *
 * Same 1-unit textured voxel look as the buildings: a trunk, stacked tiers of
 * green that step in toward a gold star, and small light bulbs sitting on
 * the outside of the tiers. Bigger trees get more tiers/voxels, not bigger
 * voxels, so every tree matches the city's block size.
 *
 * Every tree shares four InstancedMeshes (trunk, needles, bulbs, star), so
 * any number of trees costs four draw calls. The bulbs blink in four colour
 * groups taking turns, with a little per-bulb jitter, like a real string of
 * lights; update(timeMs) is called once per frame by cityScene.ts and only
 * rewrites the bulbs' and star's colours.
 */

import * as THREE from "three"
import { BLOCK_TEX } from "./utils"

export interface ChristmasTreeSpot {
  x: number
  z: number
  /** Ground height under the tree (e.g. a pick on a roof); 0 = street level. */
  y?: number
  /** Total height in blocks, star included. ~8 = small, ~16 = medium, ~26 = big. */
  height: number
  /** Width of the bottom tier in blocks. Default: 0.6 × height. */
  width?: number
  /** Width at the bottom of the top tier, in blocks — lets the base widen
   *  without widening the top. Default: follows width (the usual taper). */
  topWidth?: number
}

export interface ChristmasTreesHandle {
  group: THREE.Group
  update(timeMs: number): void
  dispose(): void
}

const TRUNK_COLOR = new THREE.Color(0x6b4428)
const NEEDLE_COLORS = [0x2f7a3a, 0x276b32, 0x35853f, 0x23602d].map((c) => new THREE.Color(c))
const BULB_COLORS = [0xff3b30, 0xffc83d, 0x3d8bff, 0x4cd964, 0xfff1c9].map((c) => new THREE.Color(c))
const STAR_COLOR = new THREE.Color(0xffd84a)

// Lights: share of tier-edge voxels that carry a bulb, bulb size, how long
// one full on/off round of the four groups takes, and how dim an "off" bulb
// gets (not fully dark, like a real bulb that's between flashes).
const BULB_CHANCE = 0.4
const BULB_SIZE = 0.42
const BLINK_PERIOD_MS = 2200
const BULB_OFF_LEVEL = 0.4

// Deterministic 0..1 noise per integer cell, so a tree looks the same on
// every load.
function hash(x: number, y: number, z: number, salt: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + salt * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

interface Voxel { x: number; y: number; z: number }
interface Bulb extends Voxel { color: THREE.Color; group: number; jitter: number }

interface TreeVoxels {
  trunk: Voxel[]
  needles: (Voxel & { color: THREE.Color })[]
  bulbs: Bulb[]
  star: Voxel[]
}

// Builds one tree in local coordinates (base centre at 0,0,0, y up).
function buildTree(spot: ChristmasTreeSpot, seed: number): TreeVoxels {
  const { height, width, topWidth } = spot
  const H = Math.max(6, Math.round(height))
  const trunkH = Math.max(2, Math.round(H * 0.14))
  const starH = 3
  const foliageH = H - trunkH - starH
  const tiers = H >= 34 ? 5 : H >= 22 ? 4 : H >= 12 ? 3 : 2
  const baseR = Math.max(2, (width ?? H * 0.6) / 2)
  // Bottom radius of the top tier; the tiers in between step evenly from
  // baseR to this.
  const topR = topWidth !== undefined ? topWidth / 2 : baseR * (1 - ((tiers - 1) * 0.7) / tiers)

  const trunk: Voxel[] = []
  const trunkCells = H >= 16 ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]]
  for (let y = 0; y < trunkH + 1; y++) {
    for (const [dx, dz] of trunkCells) trunk.push({ x: dx, y, z: dz })
  }

  const needles: TreeVoxels["needles"] = []
  const bulbs: Bulb[] = []
  // Each tier starts wide and narrows; the next tier starts a bit narrower
  // than the one below — the classic stepped Christmas-tree outline.
  const tierH = foliageH / tiers
  for (let ly = 0; ly < foliageH; ly++) {
    const tier = Math.min(tiers - 1, Math.floor(ly / tierH))
    const t = (ly - tier * tierH) / tierH
    const tierBottomR = tiers > 1 ? baseR + (topR - baseR) * (tier / (tiers - 1)) : baseR
    const r = Math.max(0.6, tierBottomR * (1 - 0.62 * t))
    const ri = Math.ceil(r)
    const y = trunkH + ly
    for (let dx = -ri; dx <= ri; dx++) {
      for (let dz = -ri; dz <= ri; dz++) {
        const d = Math.hypot(dx, dz)
        if (d > r + 0.35) continue
        const shade = NEEDLE_COLORS[Math.floor(hash(dx, y, dz, seed) * NEEDLE_COLORS.length)]
        needles.push({ x: dx, y, z: dz, color: shade })

        // Bulbs on the outer ring only, pushed out of the dominant face so
        // they sit on the tree's surface instead of inside it.
        if (d < r - 0.9 || d === 0) continue
        if (hash(dx, y, dz, seed + 7) >= BULB_CHANCE) continue
        const out = Math.abs(dx) >= Math.abs(dz) ? { x: Math.sign(dx), z: 0 } : { x: 0, z: Math.sign(dz) }
        const reach = 0.5 + BULB_SIZE / 2 - 0.05
        const pick = hash(dx, y, dz, seed + 13)
        bulbs.push({
          x: dx + out.x * reach,
          y,
          z: dz + out.z * reach,
          color: BULB_COLORS[Math.floor(pick * BULB_COLORS.length)],
          group: Math.floor(hash(dx, y, dz, seed + 21) * 4),
          jitter: hash(dx, y, dz, seed + 29) * 0.25,
        })
      }
    }
  }

  // Star: a 6-pointed voxel star (centre plus one block out in every
  // direction) sitting on the top of the last tier, so it reads as a star
  // from any side.
  const sy = trunkH + foliageH + 1
  const star: Voxel[] = [
    { x: 0, y: sy, z: 0 },
    { x: 1, y: sy, z: 0 }, { x: -1, y: sy, z: 0 },
    { x: 0, y: sy, z: 1 }, { x: 0, y: sy, z: -1 },
    { x: 0, y: sy + 1, z: 0 }, { x: 0, y: sy - 1, z: 0 },
  ]
  return { trunk, needles, bulbs, star }
}

export function buildChristmasTrees(spots: ChristmasTreeSpot[]): ChristmasTreesHandle {
  const group = new THREE.Group()
  group.name = "christmasTrees"

  const trees = spots.map((s, i) => ({ spot: s, voxels: buildTree(s, i * 101 + 17) }))
  const count = (key: keyof TreeVoxels) => Math.max(1, trees.reduce((n, t) => n + t.voxels[key].length, 0))

  const cube = new THREE.BoxGeometry(1, 1, 1)
  const trunkMat = new THREE.MeshLambertMaterial({ color: TRUNK_COLOR, map: BLOCK_TEX })
  const needleMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: BLOCK_TEX })
  // Unlit, so a lit bulb/star stays bright whatever the sun angle.
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
  const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff })

  const trunkMesh = new THREE.InstancedMesh(cube, trunkMat, count("trunk"))
  const needleMesh = new THREE.InstancedMesh(cube, needleMat, count("needles"))
  const bulbMesh = new THREE.InstancedMesh(cube, bulbMat, count("bulbs"))
  const starMesh = new THREE.InstancedMesh(cube, starMat, count("star"))
  for (const m of [trunkMesh, needleMesh, bulbMesh, starMesh]) {
    m.count = 0
    group.add(m)
  }

  const dummy = new THREE.Object3D()
  const place = (mesh: THREE.InstancedMesh, x: number, y: number, z: number, size = 1) => {
    dummy.position.set(x, y + 0.5, z)
    dummy.scale.setScalar(size)
    dummy.updateMatrix()
    mesh.setMatrixAt(mesh.count++, dummy.matrix)
  }

  const bulbs: Bulb[] = []
  for (const { spot, voxels } of trees) {
    const gy = spot.y ?? 0
    for (const v of voxels.trunk) place(trunkMesh, spot.x + v.x, gy + v.y, spot.z + v.z)
    for (const v of voxels.needles) {
      needleMesh.setColorAt(needleMesh.count, v.color)
      place(needleMesh, spot.x + v.x, gy + v.y, spot.z + v.z)
    }
    for (const b of voxels.bulbs) {
      bulbs.push(b)
      place(bulbMesh, spot.x + b.x, gy + b.y, spot.z + b.z, BULB_SIZE)
    }
    for (const v of voxels.star) place(starMesh, spot.x + v.x, gy + v.y, spot.z + v.z, 0.9)
  }
  for (const m of [trunkMesh, needleMesh, bulbMesh, starMesh]) m.instanceMatrix.needsUpdate = true
  if (needleMesh.instanceColor) needleMesh.instanceColor.needsUpdate = true

  const c = new THREE.Color()
  function update(timeMs: number) {
    // Four groups take turns: each is fully on for about a quarter of the
    // cycle, fading in and out quickly, so the tree twinkles in waves.
    const phase = (timeMs % BLINK_PERIOD_MS) / BLINK_PERIOD_MS
    for (let i = 0; i < bulbs.length; i++) {
      const b = bulbs[i]
      const p = (phase - b.group / 4 - b.jitter + 2) % 1
      const on = p < 0.45 ? 1 : p < 0.55 ? 1 - (p - 0.45) / 0.1 : p > 0.95 ? (p - 0.95) / 0.05 : 0
      const level = BULB_OFF_LEVEL + (1 - BULB_OFF_LEVEL) * on
      bulbMesh.setColorAt(i, c.copy(b.color).multiplyScalar(level))
    }
    if (bulbMesh.instanceColor) bulbMesh.instanceColor.needsUpdate = true

    // The star glows gently rather than blinking.
    const glow = 0.85 + 0.15 * Math.sin((timeMs / 1000) * Math.PI)
    starMat.color.copy(STAR_COLOR).multiplyScalar(glow)
  }
  update(0)

  return {
    group,
    update,
    dispose() {
      cube.dispose()
      trunkMat.dispose()
      needleMat.dispose()
      bulbMat.dispose()
      starMat.dispose()
      for (const m of [trunkMesh, needleMesh, bulbMesh, starMesh]) m.dispose()
    },
  }
}
