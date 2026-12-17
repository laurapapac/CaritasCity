import { useEffect, useRef, useState } from "react";
import type { CityHandle } from "../../components/city/City";
import type { CameraSnapshot, CameraState, PickedPoint } from "../../components/city/cityScene";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

interface LoggedShot {
  id: number;
  time: string;
  snapshot: CameraSnapshot;
  screenshot: string;
}

// Shot JSON = exactly what setCameraState needs plus the derived numbers
// (heading/tilt/distance/viewport) for reading at a glance — pasting it back
// into "Apply" ignores the derived fields.
function shotJson(s: CameraSnapshot): string {
  return JSON.stringify(s, null, 2);
}

// navigator.clipboard only exists in secure contexts, and the dev server is
// usually opened over the LAN IP (plain http) — fall back to execCommand.
function copyText(text: string) {
  if (navigator.clipboard && window.isSecureContext) {
    void navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  ta.remove();
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

const isVec = (v: unknown): v is { x: number; y: number; z: number } =>
  !!v &&
  typeof v === "object" &&
  ["x", "y", "z"].every((k) => typeof (v as Record<string, unknown>)[k] === "number");

const fmt = (n: number) => n.toFixed(2);

interface LoggedPick extends PickedPoint {
  id: number;
}

// One line per pick, ready to paste into chat: "x, y, z · on house_25" or
// "x, y, z · ground, 3.2 from house_25".
function pickText(p: PickedPoint): string {
  const where = p.buildingId
    ? `on ${p.buildingId}`
    : p.nearest
      ? `ground, ${fmt(p.nearest.distance)} from ${p.nearest.buildingId}`
      : "ground";
  return `x ${fmt(p.point.x)}, y ${fmt(p.point.y)}, z ${fmt(p.point.z)} · ${where}`;
}

// Dev-only camera logger (2026-10-21, user request), used by /dev/city and
// /dev/build: orbit/pan/zoom to an exact shot, then "Log camera" prints
// position/target/fov (+ heading, tilt, distance, viewport) to the console
// and keeps it, with a screenshot, in the panel's shot list. Each logged shot
// can be jumped back to, copied as JSON or saved as a PNG; any shot JSON
// pasted into "Apply" reproduces it.
export function CameraLogger({ cityRef }: { cityRef: React.RefObject<CityHandle | null> }) {
  const [live, setLive] = useState<CameraSnapshot | null>(null);
  const [shots, setShots] = useState<LoggedShot[]>([]);
  const [applyText, setApplyText] = useState("");
  const [applyError, setApplyError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const nextId = useRef(1);
  const [picking, setPicking] = useState(false);
  const [picks, setPicks] = useState<LoggedPick[]>([]);
  const nextPickId = useRef(1);

  // "Pick point" (2026-12-17, user request — for telling Claude exactly where
  // to place things): while on, a click on the city (not a drag — orbiting
  // still works) records the world point under the cursor.
  useEffect(() => {
    if (!picking) return;
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      down = e.target instanceof HTMLCanvasElement ? { x: e.clientX, y: e.clientY } : null;
    };
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return;
      down = null;
      const hit = cityRef.current?.pickPoint(e.clientX, e.clientY);
      if (!hit) return;
      const id = nextPickId.current++;
      console.log(`[pick] #${id} ${pickText(hit)}`);
      setPicks((prev) => [{ id, ...hit }, ...prev]);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
    };
  }, [picking, cityRef]);

  useEffect(() => {
    const id = setInterval(() => setLive(cityRef.current?.getCameraState() ?? null), 200);
    return () => clearInterval(id);
  }, [cityRef]);

  function handleLog() {
    const city = cityRef.current;
    const snapshot = city?.getCameraState();
    const screenshot = city?.captureScreenshot();
    if (!snapshot || !screenshot) return;
    const id = nextId.current++;
    const time = new Date().toISOString().replace(/[:.]/g, "-");
    console.log(`[camera] shot #${id}`, snapshot);
    console.log(`[camera] shot #${id} JSON\n${shotJson(snapshot)}`);
    setShots((prev) => [{ id, time, snapshot, screenshot }, ...prev]);
  }

  function handleApply() {
    try {
      const { position, target, fov } = JSON.parse(applyText) as Partial<CameraState>;
      if (!isVec(position) || !isVec(target)) throw new Error("needs position {x,y,z} and target {x,y,z}");
      if (fov !== undefined && typeof fov !== "number") throw new Error("fov must be a number");
      cityRef.current?.setCameraState({ position, target, fov });
      setApplyError(null);
    } catch (e) {
      setApplyError(e instanceof Error ? e.message : String(e));
    }
  }

  function handleFov(value: string) {
    const fov = Number(value);
    const cur = cityRef.current?.getCameraState();
    if (!cur || !Number.isFinite(fov) || fov < 5 || fov > 120) return;
    cityRef.current?.setCameraState({ position: cur.position, target: cur.target, fov });
  }

  return (
    <Card className="absolute right-4 top-4 max-h-[calc(100vh-2rem)] w-96 overflow-y-auto bg-card/95 backdrop-blur">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle>Camera logger</CardTitle>
        <Button size="sm" variant="ghost" onClick={() => setCollapsed((c) => !c)}>
          {collapsed ? "Show" : "Hide"}
        </Button>
      </CardHeader>
      {!collapsed && (
        <CardContent className="space-y-4 text-sm">
          {live && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-xs">
              <dt className="text-muted-foreground">position</dt>
              <dd>{fmt(live.position.x)}, {fmt(live.position.y)}, {fmt(live.position.z)}</dd>
              <dt className="text-muted-foreground">target</dt>
              <dd>{fmt(live.target.x)}, {fmt(live.target.y)}, {fmt(live.target.z)}</dd>
              <dt className="text-muted-foreground">heading</dt>
              <dd>{fmt(live.headingDeg)}° (0 N · 90 E · 180 S · 270 W)</dd>
              <dt className="text-muted-foreground">tilt</dt>
              <dd>{fmt(live.tiltDeg)}° below horizon</dd>
              <dt className="text-muted-foreground">distance</dt>
              <dd>{fmt(live.distance)}</dd>
              <dt className="text-muted-foreground">fov</dt>
              <dd className="flex items-center gap-2">
                <Input
                  key={live.fov}
                  type="number"
                  min={5}
                  max={120}
                  step={1}
                  defaultValue={live.fov}
                  onBlur={(e) => handleFov(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleFov(e.currentTarget.value)}
                  className="h-7 w-20 font-mono text-xs"
                />
                <span>° vertical</span>
              </dd>
              <dt className="text-muted-foreground">viewport</dt>
              <dd>
                {live.viewport.width}×{live.viewport.height} (aspect {live.viewport.aspect})
              </dd>
            </dl>
          )}

          <div className="flex gap-2">
            <Button onClick={handleLog} className="flex-1">
              Log camera
            </Button>
            <Button variant="outline" onClick={() => cityRef.current?.resetCamera()}>
              Reset
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Logs to the console and adds the shot to the list below. Copy the JSON or save the screenshot from there.
          </p>

          <div className="space-y-2 border-t pt-3">
            <div className="flex gap-2">
              <Button
                variant={picking ? "default" : "outline"}
                className="flex-1"
                onClick={() => setPicking((v) => !v)}
              >
                {picking ? "Picking — click the city" : "Pick point"}
              </Button>
              {picks.length > 0 && (
                <>
                  <Button variant="outline" onClick={() => copyText(picks.map((p) => `#${p.id} ${pickText(p)}`).reverse().join("\n"))}>
                    Copy all
                  </Button>
                  <Button variant="ghost" onClick={() => setPicks([])}>
                    Clear
                  </Button>
                </>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              While on, click a spot on the city to get its coordinates. Dragging still orbits.
            </p>
            {picks.map((p) => (
              <div key={p.id} className="flex items-center gap-2 font-mono text-xs">
                <span className="flex-1">#{p.id} {pickText(p)}</span>
                <Button size="sm" variant="ghost" className="h-6 px-2" onClick={() => copyText(`#${p.id} ${pickText(p)}`)}>
                  Copy
                </Button>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <Textarea
              value={applyText}
              onChange={(e) => setApplyText(e.target.value)}
              placeholder={'Paste shot JSON — {"position":{…},"target":{…},"fov":50}'}
              className="h-20 font-mono text-xs"
            />
            <Button variant="outline" size="sm" onClick={handleApply} disabled={!applyText.trim()}>
              Apply
            </Button>
            {applyError && <p className="text-xs text-destructive">{applyError}</p>}
          </div>

          {shots.length > 0 && (
            <ul className="space-y-3">
              {shots.map((shot) => (
                <li key={shot.id} className="space-y-1 rounded-md border p-2">
                  <img src={shot.screenshot} alt={`Shot ${shot.id}`} className="w-full rounded" />
                  <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-xs">
                    <span>
                      #{shot.id} · {fmt(shot.snapshot.headingDeg)}° · tilt {fmt(shot.snapshot.tiltDeg)}°
                    </span>
                    <span className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => cityRef.current?.setCameraState(shot.snapshot)}>
                        Go to
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => copyText(shotJson(shot.snapshot))}>
                        Copy
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => downloadDataUrl(shot.screenshot, `camera-shot-${shot.id}-${shot.time}.png`)}
                      >
                        PNG
                      </Button>
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      )}
    </Card>
  );
}
