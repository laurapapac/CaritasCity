import { useEffect, useMemo, useRef, useState } from "react";
import { City, type CityHandle } from "../../components/city/City";
import {
  cameraPathDuration,
  cameraStateAt,
  easeInOut,
  type CameraKeyframe,
  type CameraSpin,
} from "../../components/city/cameraPath";
import type { CityBuilding } from "../../components/city/types";
import { blueprintForVariant } from "../../components/city/blueprintForVariant";
import { useAmbientDecorConstruction } from "../../components/city/useAmbientDecorConstruction";
import {
  STATIC_CITY_DECOR,
  STATIC_LANDMARKS,
  STATIC_DECOR_BUILDINGS,
} from "../../components/city/staticCityData";
import { CITY_LAYOUT } from "../../data/cityLayout";
import { Button } from "../components/ui/button";

// Dev-only (2026-10-23, user request): the real city fully built except
// BUILDING_ID, which starts at START_BLOCKS (empty by default). Play builds
// it in three phases:
//   1. the next block, straight away, with a real placement's tall fall
//      (addBlock's DROP_HEIGHT_OWN);
//   2. FALLING_BLOCKS more, starting FALLING_DELAY_MS after the first, one
//      every FALLING_STAGGER_MS, with the decoration drop (DROP_HEIGHT);
//   3. every remaining block, starting REST_DELAY_MS after the last falling
//      one, one every REST_STAGGER_MS, popping in without animation.
// Each delay counts from when the previous block starts to fall. Values are
// meant to be edited here — no panel by design. Never touches the backend/DB.
//
// Play also flies the camera through CAMERA_PATH (2026-10-23, user request):
// paste shots from the camera logger (/dev/city or /dev/build → Copy) in
// order and give every shot after the first a durationMs — the time to get
// there from the previous one. Play snaps to the first shot, then moves
// through the rest (see cameraPath.ts). Leave it empty to keep the camera
// where it is. Log shots at the same window size you'll play at — fov is
// vertical, so a different aspect shows more or less at the sides.

const BUILDING_ID = "restaurant_0";
// Blocks already built when the page loads and when Play resets — the
// sequence builds on from there. 0 = start from an empty plot.
const START_BLOCKS = 2308;
const FALLING_DELAY_MS = 1800;
const FALLING_BLOCKS = 0;
const FALLING_STAGGER_MS = 200;
const REST_DELAY_MS = 0;
const REST_STAGGER_MS = 50;

const CAMERA_PATH: CameraKeyframe[] = [
  // Kadar 1
  {
    position: {
      x: -161.374,
      y: 45.287,
      z: -341.07,
    },
    target: {
      x: -195.841,
      y: 0.5,
      z: -281.393,
    },
    fov: 50,
  },

  // Kadar 2
  {
    position: {
      x: -228.501,
      y: 55.44,
      z: -348.829,
    },
    target: {
      x: -180.088,
      y: 0.5,
      z: -282.415,
    },
    fov: 50,
    durationMs: 20000,
  },

  // Kadar 3
  {
    position: {
      x: -320.947,
      y: 124.191,
      z: -383.825,
    },
    target: {
      x: -141.561,
      y: 0.5,
      z: -263.566,
    },
    fov: 50,
    durationMs: 20000,
  },

  // Kadar 4

  // { position: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 0, z: 0 }, fov: 50 },
  // { position: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 0, z: 0 }, fov: 50, durationMs: 4000 },
];
// Gentle start and stop over the whole path; set to false for constant speed.
const CAMERA_EASE = false;
// Turn direction between shots, as the city appears to spin on screen:
// "clockwise", "counterclockwise", or "shortest" (smallest turn each time,
// which can reverse direction between shots).
const CAMERA_SPIN: CameraSpin = "shortest";

// Buildings left out of the scene entirely, e.g. ones blocking the camera
// path. Any building id works: real ones ("house_12"), decoration-only
// ones ("deco_school_0") and the landmarks ("church", "fountain").
// BUILDING_ID is never hidden.
// const HIDDEN_BUILDINGS: string[] = ["school_21", "deco_school_4"];
const HIDDEN_BUILDINGS: string[] = ["hospital_small_8"];

// Background construction on the decoration buildings, like the live site
// (blocks keep dropping onto partly built deco buildings across the city).
// Runs from page load, so it is already going when Play is pressed.
// true = on, false = static, fully built decoration buildings.
const AMBIENT_CONSTRUCTION = true;

// Module-level so the array stays stable across renders (a new one would
// restart the hook's rotation), and hidden buildings are never animated.
const AMBIENT_DECOR_BUILDINGS = STATIC_DECOR_BUILDINGS.filter(
  (b) => !HIDDEN_BUILDINGS.includes(b.id),
);

export default function DevBuildSequence() {
  const cityRef = useRef<CityHandle>(null);
  const [building, setBuilding] = useState(false);
  const [cameraMoving, setCameraMoving] = useState(false);
  const cameraFrame = useRef(0);

  useEffect(() => () => cancelAnimationFrame(cameraFrame.current), []);
  useAmbientDecorConstruction(
    cityRef,
    AMBIENT_DECOR_BUILDINGS,
    AMBIENT_CONSTRUCTION,
  );

  function playCamera(city: CityHandle) {
    cancelAnimationFrame(cameraFrame.current);
    if (CAMERA_PATH.length === 0) return;
    const total = cameraPathDuration(CAMERA_PATH);
    const ease = CAMERA_EASE ? easeInOut : undefined;
    const start = performance.now();
    setCameraMoving(true);
    const tick = () => {
      const elapsed = performance.now() - start;
      city.setCameraState(
        cameraStateAt(CAMERA_PATH, elapsed, ease, CAMERA_SPIN),
      );
      if (elapsed < total) cameraFrame.current = requestAnimationFrame(tick);
      else setCameraMoving(false);
    };
    tick();
  }

  const initialBuildings = useMemo<CityBuilding[]>(
    () =>
      [
        ...CITY_LAYOUT.map(
          (entry): CityBuilding => ({
            id: entry.buildingId,
            category: entry.category,
            position: { x: entry.x, z: entry.z },
            blueprint: blueprintForVariant(
              entry.variant,
              entry.category,
              entry.totalBlocks,
              entry.buildingId,
            ),
            totalBlocks: entry.totalBlocks,
            completedBlocks:
              entry.buildingId === BUILDING_ID
                ? Math.min(START_BLOCKS, entry.totalBlocks)
                : entry.totalBlocks,
          }),
        ),
        ...STATIC_LANDMARKS,
        ...STATIC_DECOR_BUILDINGS,
      ].filter((b) => b.id === BUILDING_ID || !HIDDEN_BUILDINGS.includes(b.id)),
    [],
  );

  function play() {
    const city = cityRef.current;
    if (!city) return;
    city.stopAmbientCycle(BUILDING_ID);
    city.setVisibleCount(BUILDING_ID, START_BLOCKS);
    playCamera(city);
    setBuilding(true);
    const done = () => setBuilding(false);
    city.playBuildRun(
      BUILDING_ID,
      1,
      0,
      undefined,
      () =>
        city.playBuildRun(
          BUILDING_ID,
          FALLING_BLOCKS,
          FALLING_STAGGER_MS,
          undefined,
          () =>
            city.playBuildRun(
              BUILDING_ID,
              Infinity,
              REST_STAGGER_MS,
              undefined,
              done,
              {
                drop: "none",
                startDelayMs: REST_DELAY_MS,
              },
            ),
          { drop: "decor", startDelayMs: FALLING_DELAY_MS },
        ),
      { drop: "own" },
    );
  }

  return (
    <div className="relative min-h-screen w-screen overflow-hidden bg-background">
      <City
        ref={cityRef}
        initialBuildings={initialBuildings}
        decor={STATIC_CITY_DECOR}
        style={{ position: "absolute", inset: 0 }}
      />
      {/* Hidden while playing so it stays out of the shot; back once both
          the build and the camera move have finished. */}
      {!building && !cameraMoving && (
        <Button
          size="lg"
          className="absolute bottom-6 left-1/2 -translate-x-1/2"
          onClick={play}
        >
          Play
        </Button>
      )}
    </div>
  );
}
