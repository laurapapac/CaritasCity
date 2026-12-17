/**
 * Falling snow over the countryside around the city (2026-12-17, user
 * request) — part of the Christmas decorations (CHRISTMAS_DECORATIONS in
 * src/config/christmas.ts), never over the city itself.
 *
 * One THREE.Points field built once and animated entirely on the GPU: each
 * flake's height is mod(startY − time × speed, FALL_HEIGHT) plus a small
 * sideways sway, computed in the vertex shader from a single uTime uniform.
 * Per frame the CPU only sets that one number — no buffer updates, no
 * per-flake JS — so the whole effect is one draw call. Built on
 * PointsMaterial (via onBeforeCompile) so scene fog and the renderer's
 * logarithmic depth buffer keep working as for everything else.
 *
 * Flakes start at innerRadius (just past the city edge, where the ground is
 * already white) and only ever move down and sway by SWAY blocks, so none
 * drift over the city.
 */

import * as THREE from "three"

export interface SnowfallHandle {
  points: THREE.Points
  update(timeMs: number): void
  dispose(): void
}

// How many flakes, how high they fall from, how fast (blocks per second,
// randomised per flake between the two), how far they sway sideways, and
// their size in world units (nearer flakes look bigger).
const FLAKE_COUNT = 15000
const FALL_HEIGHT = 400
const SPEED_MIN = 6
const SPEED_MAX = 15
const SWAY = 1.5
const FLAKE_SIZE = 5

// Soft round flake instead of PointsMaterial's default hard square.
function buildFlakeTexture(): THREE.CanvasTexture {
  const size = 32
  const canvas = document.createElement("canvas")
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext("2d")!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, "rgba(255,255,255,1)")
  g.addColorStop(0.5, "rgba(255,255,255,0.8)")
  g.addColorStop(1, "rgba(255,255,255,0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return new THREE.CanvasTexture(canvas)
}

export function buildSnowfall(innerRadius: number, outerRadius: number): SnowfallHandle {
  const positions = new Float32Array(FLAKE_COUNT * 3)
  const speeds = new Float32Array(FLAKE_COUNT)
  const phases = new Float32Array(FLAKE_COUNT)
  for (let i = 0; i < FLAKE_COUNT; i++) {
    // Denser near the city edge (where it's actually seen), thinning out
    // toward the hills and the fog.
    const r = innerRadius + SWAY + (outerRadius - innerRadius) * Math.random() ** 1.5
    const a = Math.random() * Math.PI * 2
    positions[i * 3] = Math.cos(a) * r
    positions[i * 3 + 1] = Math.random() * FALL_HEIGHT
    positions[i * 3 + 2] = Math.sin(a) * r
    speeds[i] = SPEED_MIN + Math.random() * (SPEED_MAX - SPEED_MIN)
    phases[i] = Math.random() * Math.PI * 2
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3))
  geo.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1))
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1))

  const map = buildFlakeTexture()
  const mat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: FLAKE_SIZE,
    sizeAttenuation: true,
    map,
    transparent: true,
    depthWrite: false,
  })
  const uTime = { value: 0 }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime
    shader.vertexShader =
      `uniform float uTime;\nattribute float aSpeed;\nattribute float aPhase;\n` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        transformed.y = mod(position.y - uTime * aSpeed, ${FALL_HEIGHT.toFixed(1)});
        transformed.x += sin(uTime * 0.6 + aPhase) * ${SWAY.toFixed(1)};
        transformed.z += cos(uTime * 0.5 + aPhase * 1.3) * ${SWAY.toFixed(1)};`,
      )
  }

  const points = new THREE.Points(geo, mat)
  points.name = "snowfall"
  // Flakes move in the shader, so the CPU-side bounding sphere isn't where
  // they are; skip culling rather than risk the field popping out of view.
  points.frustumCulled = false

  return {
    points,
    update(timeMs) {
      uTime.value = timeMs / 1000
    },
    dispose() {
      geo.dispose()
      map.dispose()
      mat.dispose()
    },
  }
}
