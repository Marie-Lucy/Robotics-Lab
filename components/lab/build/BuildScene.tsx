"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { AccumulativeShadows, CameraControls, PerformanceMonitor, RandomizedLight } from "@react-three/drei";
import { Bloom, EffectComposer, N8AO, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { isSoftwareGL } from "@/lib/gpu";
import { LabEnvironment } from "@/components/three/LabEnvironment";
import { BOARD_MODELS } from "@/models/boards";
import { AssemblyProvider, type Assembly, type AssemblyLive } from "@/models/shared/assembly";
import { PinHeader } from "@/models/shared/PinHeader";
import { MM, PCB_THICKNESS } from "@/models/shared/units";
import { at } from "@/models/shared/pcb";
import { BOARDS } from "@/data/boards";
import { BUILD_PLANS } from "@/data/build";
import { useExploreStore } from "@/store/useExploreStore";
import { useBuildStore } from "@/store/useBuildStore";
import { useUiStore } from "@/store/useUiStore";
import { Bench, Rig, frameFor, homePos, UNO_FRAME, useBlink } from "../stage/stage";
import { bridge, type Footprint } from "./bridge";
import { SolderLayer } from "./SolderLayer";
import { Confetti, Smoke, SolderingIron } from "./Effects3D";
import { buildPhase, solderPins } from "./phase";

const PICO_THICKNESS = 1.0;
/** Steeper, closer view while soldering, so the pads are easy to hit. */
const SOLDER_DIR = new THREE.Vector3(0, 0.9, 0.44).normalize();

/**
 * Lifts and flips the board. For bottom-side soldering the board turns over
 * (rotation about x) and rests on its tallest top-side parts; it swings up
 * a little on the way so nothing clips the bench.
 */
function BoardRig({
  flipped,
  liftUp,
  liftFlipped,
  rigRef,
  onSettle,
  children,
}: {
  flipped: boolean;
  liftUp: number;
  liftFlipped: number;
  rigRef: React.RefObject<THREE.Group | null>;
  onSettle: () => void;
  children: React.ReactNode;
}) {
  const s = useRef(flipped ? 1 : 0);
  const settled = useRef(true);
  useFrame((_, dt) => {
    const g = rigRef.current;
    if (!g) return;
    const goal = flipped ? 1 : 0;
    const before = s.current;
    s.current = THREE.MathUtils.damp(s.current, goal, 4.2, dt);
    if (Math.abs(s.current - goal) < 0.0015) s.current = goal;
    const k = s.current;
    g.rotation.x = k * Math.PI;
    g.position.y = (THREE.MathUtils.lerp(liftUp, liftFlipped, k) + Math.sin(k * Math.PI) * 26) * MM;
    if (before !== goal && s.current === goal && !settled.current) {
      settled.current = true;
      onSettle();
    } else if (s.current !== goal) settled.current = false;
  });
  return <group ref={rigRef}>{children}</group>;
}

/** Pulsing copper outline on a footprint, after a wrong drop. */
function FootprintGlow({ fp }: { fp: Footprint | null }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    g.strokeStyle = "#ffffff";
    g.lineWidth = 10;
    g.setLineDash([22, 14]);
    g.beginPath();
    g.roundRect(8, 8, 240, 240, 28);
    g.stroke();
    g.fillStyle = "rgba(255,255,255,0.18)";
    g.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useFrame(({ clock }) => {
    if (mat.current) mat.current.opacity = 0.55 + 0.35 * Math.sin(clock.elapsedTime * 6);
  });
  if (!fp) return null;
  const w = fp.x1 - fp.x0 + 3;
  const d = fp.y1 - fp.y0 + 3;
  return (
    <mesh position={at(fp.cx, fp.cy, 0.25)} rotation-x={-Math.PI / 2} renderOrder={12}>
      <planeGeometry args={[w * MM, d * MM]} />
      <meshBasicMaterial ref={mat} map={tex} color="#E3A77A" transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** Expanding copper ring where a part just snapped in. */
function SnapRipple({ at: p, t0 }: { at: { x: number; y: number } | null; t0: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(() => {
    const m = ref.current;
    if (!m || !mat.current) return;
    const t = (performance.now() - t0) / 600;
    m.visible = !!p && t >= 0.35 && t < 1.35;
    const k = Math.max(0, t - 0.35);
    m.scale.setScalar(0.4 + k * 1.6);
    mat.current.opacity = 0.7 * (1 - k);
  });
  if (!p) return null;
  return (
    <mesh ref={ref} position={at(p.x, p.y, 0.3)} rotation-x={-Math.PI / 2} renderOrder={12}>
      <ringGeometry args={[6 * MM, 7.2 * MM, 48]} />
      <meshBasicMaterial ref={mat} color="#E3A77A" transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** Point the dragged part's 3D preview at the tray pointer (mutates the live state). */
function updateDrag(l: AssemblyLive, stepIds: Map<string, string[]>) {
  const d = bridge.drag;
  if (!d) {
    l.drag = null;
    return;
  }
  const fp = bridge.footprints.get(d.step);
  const p = bridge.pick?.(d.clientX, d.clientY) ?? null;
  const ids = stepIds.get(d.step) ?? [];
  if (!l.drag || l.drag.ids.size !== ids.length || !ids.every((i) => l.drag!.ids.has(i))) l.drag = { ids: new Set(ids), offset: null };
  if (!fp || !p) {
    l.drag.offset = null;
    return;
  }
  l.drag.offset = (l.drag.offset ?? new THREE.Vector3()).set((p.x - fp.cx) * MM, 5 * MM, -(p.y - fp.cy) * MM);
}

/**
 * Registers `bridge.pick` (screen → board mm) and drives the dragged part's
 * 3D preview from the tray's pointer.
 */
function DragBridge({
  rigRef,
  live,
  stepIds,
  board,
}: {
  rigRef: React.RefObject<THREE.Group | null>;
  live: React.RefObject<AssemblyLive>;
  stepIds: Map<string, string[]>;
  board: { w: number; h: number };
}) {
  const { camera, gl } = useThree();
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const ndc = useMemo(() => new THREE.Vector2(), []);
  const hit = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    bridge.pick = (cx, cy) => {
      const rig = rigRef.current;
      if (!rig) return null;
      const r = gl.domElement.getBoundingClientRect();
      if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      rig.updateWorldMatrix(true, false);
      plane.constant = -rig.position.y;
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      rig.worldToLocal(hit);
      const x = hit.x / MM + board.w / 2;
      const y = board.h / 2 - hit.z / MM;
      // anything far off the board counts as "not on the board"
      if (x < -20 || x > board.w + 20 || y < -20 || y > board.h + 20) return null;
      return { x, y };
    };
    bridge.project = (x, y) => {
      const rig = rigRef.current;
      if (!rig) return null;
      const r = gl.domElement.getBoundingClientRect();
      const v = new THREE.Vector3((x - board.w / 2) * MM, 0, -(y - board.h / 2) * MM);
      rig.localToWorld(v).project(camera);
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    };
    return () => {
      bridge.pick = null;
      bridge.project = null;
    };
  }, [rigRef, gl, camera, ray, plane, ndc, hit, board]);

  useFrame(() => updateDrag(live.current, stepIds));
  return null;
}

/**
 * Measures each step's footprint (board mm) and the tallest part, from the
 * model itself. Lives inside the Canvas, after the board, so the parts have
 * registered by the time its effect runs. Keyed by board.
 */
function MeasureFootprints({
  rigRef,
  groups,
  steps,
  size,
  boardId,
  onMaxTop,
}: {
  rigRef: React.RefObject<THREE.Group | null>;
  groups: React.RefObject<Map<string, Set<THREE.Group>>>;
  steps: { id: string; ids: string[] }[];
  size: { w: number; h: number };
  boardId: string;
  onMaxTop: (mm: number) => void;
}) {
  useEffect(() => {
    bridge.footprints.clear();
    bridge.board = boardId;
    const rig = rigRef.current;
    if (!rig) return;
    rig.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(rig.matrixWorld).invert();
    const box = new THREE.Box3();
    const tmp = new THREE.Box3();
    for (const s of steps) {
      box.makeEmpty();
      for (const pid of s.ids) for (const g of groups.current.get(pid) ?? []) box.union(tmp.setFromObject(g));
      if (box.isEmpty()) continue;
      box.applyMatrix4(inv);
      const x0 = box.min.x / MM + size.w / 2;
      const x1 = box.max.x / MM + size.w / 2;
      const y0 = size.h / 2 - box.max.z / MM;
      const y1 = size.h / 2 - box.min.z / MM;
      bridge.footprints.set(s.id, { x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
    }
    const all = new THREE.Box3().setFromObject(rig).applyMatrix4(inv);
    onMaxTop(Math.max(3, all.max.y / MM));
  }, [rigRef, groups, steps, size, boardId, onMaxTop]);
  return null;
}

export default function BuildScene() {
  const controls = useRef<CameraControls>(null);
  const rigRef = useRef<THREE.Group>(null);
  const [low, setLow] = useState(isSoftwareGL);
  const boardId = useExploreStore((s) => s.boardId);
  const board = BOARDS[boardId];
  const plan = BUILD_PLANS[boardId];
  const entry = BOARD_MODELS[boardId];
  const { Model } = entry;
  const build = useBuildStore((s) => s.builds[boardId]);
  const placed = useMemo(() => build?.placed ?? [], [build]);
  const joints = useMemo(() => build?.joints ?? {}, [build]);
  const setJoint = useBuildStore((s) => s.setJoint);
  const sound = useBuildStore((s) => s.sound);
  const celebrateTick = useBuildStore((s) => s.celebrateTick);
  const lastPlaced = useBuildStore((s) => s.lastPlaced);
  const miss = useBuildStore((s) => s.miss);
  const resetTick = useExploreStore((s) => s.resetViewTick);
  const setBusy = useUiStore((s) => s.setSceneBusy);

  const pins = useMemo(() => solderPins(board), [board]);
  const phase = buildPhase(plan, placed, joints, pins.length);
  const done = phase === "done";
  const blink = useBlink(done);
  const flipped = phase === "solder" && plan.solder === "bottom";
  const thickness = boardId === "pico" ? PICO_THICKNESS : PCB_THICKNESS;

  // Pico gets headers for soldering, so it then stands on them like the Nano.
  const withHeaders = !!plan.addHeaders && phase !== "place";
  const liftUp = withHeaders ? 8.5 : entry.lift;
  const [maxTop, setMaxTop] = useState(12);
  const liftFlipped = maxTop - thickness;

  /* ---- assembly context: hidden parts, drag preview, drop animation ---- */
  const stepIds = useMemo(() => new Map(plan.steps.map((s) => [s.id, s.ids])), [plan]);
  const live = useRef<AssemblyLive>({ hidden: new Set(), drag: null, drops: new Map() });
  const groups = useRef(new Map<string, Set<THREE.Group>>());
  const hidden = useMemo(() => {
    const h = new Set<string>();
    for (const s of plan.steps) if (!placed.includes(s.id)) s.ids.forEach((i) => h.add(i));
    return h;
  }, [plan, placed]);
  useLayoutEffect(() => {
    live.current.hidden = hidden;
  }, [hidden]);

  const assembly = useMemo<Assembly>(
    () => ({
      live,
      register: (id, g) => {
        const set = groups.current.get(id) ?? new Set();
        set.add(g);
        groups.current.set(id, set);
      },
      unregister: (id, g) => groups.current.get(id)?.delete(g),
      unsoldered: plan.solder !== "none",
    }),
    [plan],
  );

  // drop animation for the part that just snapped in
  const prevPlaced = useRef<{ board: string; n: number }>({ board: boardId, n: placed.length });
  const [ripple, setRipple] = useState<{ p: { x: number; y: number } | null; t0: number }>({ p: null, t0: 0 });
  useEffect(() => {
    const prev = prevPlaced.current;
    if (prev.board === boardId && placed.length === prev.n + 1 && lastPlaced) {
      const now = performance.now();
      for (const id of stepIds.get(lastPlaced) ?? []) live.current.drops.set(id, now);
      const fp = bridge.footprints.get(lastPlaced);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (fp) setRipple({ p: { x: fp.cx, y: fp.cy }, t0: now });
    }
    prevPlaced.current = { board: boardId, n: placed.length };
  }, [placed, boardId, lastPlaced, stepIds]);

  /* ---- camera ---- */
  const solderView = phase === "solder";
  const frame = useMemo(
    () =>
      solderView
        ? frameFor(board, flipped ? liftFlipped + thickness : liftUp, { w: 2, d: 2 }, SOLDER_DIR)
        : frameFor(board, liftUp + 4, { w: 6, d: 8 }),
    [board, liftUp, liftFlipped, thickness, flipped, solderView],
  );
  const setOrbit = useCallback((on: boolean) => {
    const c = controls.current;
    if (!c) return;
    c.enabled = on;
    if (!on) c.cancel?.();
  }, []);
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const on = () => setBusy(true);
    const off = () => setBusy(false);
    c.addEventListener("controlstart", on);
    c.addEventListener("rest", off);
    return () => {
      c.removeEventListener("controlstart", on);
      c.removeEventListener("rest", off);
    };
  }, [setBusy]);

  /* ---- shadows: recompute when the board changes shape or pose ---- */
  const [settleKey, setSettleKey] = useState(0);
  const onSettle = useCallback(() => setSettleKey((k) => k + 1), []);
  const shadowKey = `${boardId}:${placed.length}:${withHeaders}:${settleKey}`;

  const showSolder = plan.solder !== "none" && phase !== "place";
  const confettiOrigin = useMemo<[number, number, number]>(() => [0, (liftUp + 6) * MM, 0], [liftUp]);
  const glowFp = miss ? (bridge.footprints.get(miss.step) ?? null) : null;

  return (
    <Canvas
      shadows={false}
      dpr={low ? 1 : [1, 1.75]}
      gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}
      camera={{ position: homePos(UNO_FRAME, 35, 1.6).toArray(), fov: 35, near: 0.05, far: 80 }}
    >
      <color attach="background" args={["#5d7a92"]} />
      <PerformanceMonitor onDecline={() => setLow(true)} />
      <LabEnvironment intensity={0.7} />
      <directionalLight position={[4, 8, 3]} intensity={1.6} />
      <directionalLight position={[-5, 3, -4]} intensity={0.35} color="#cfe0ff" />

      <Bench />
      <AccumulativeShadows
        key={shadowKey}
        temporal={false}
        frames={low ? 16 : 32}
        alphaTest={0.75}
        opacity={0.85}
        scale={18}
        position={[0, -PCB_THICKNESS * MM - 0.001, 0]}
        color="#1d3550"
      >
        <RandomizedLight amount={6} radius={4} ambient={0.45} intensity={1} position={[3, 9, 3]} bias={0.0005} />
      </AccumulativeShadows>

      <AssemblyProvider value={assembly}>
        <BoardRig flipped={flipped} liftUp={liftUp} liftFlipped={liftFlipped} rigRef={rigRef} onSettle={onSettle}>
          <Model key={boardId} silkscreen powered={done} userLed={blink}>
            <FootprintGlow fp={glowFp} />
            <SnapRipple at={ripple.p} t0={ripple.t0} />
            {withHeaders &&
              plan.addHeaders!.ys.map((y) => (
                <PinHeader key={y} kind="male" cols={plan.addHeaders!.cols} mount="bottom" position={at(plan.addHeaders!.cx, y)} />
              ))}
            {showSolder && (
              <SolderLayer
                pins={pins}
                side={plan.solder === "bottom" ? "bottom" : "top"}
                thickness={thickness}
                joints={joints}
                onJoint={(i, s) => setJoint(boardId, i, s)}
                setOrbit={setOrbit}
                sound={sound}
              />
            )}
          </Model>
        </BoardRig>
      </AssemblyProvider>
      <DragBridge rigRef={rigRef} live={live} stepIds={stepIds} board={board.size} />
      <MeasureFootprints key={boardId} rigRef={rigRef} groups={groups} steps={plan.steps} size={board.size} boardId={boardId} onMaxTop={setMaxTop} />

      {phase === "solder" && (
        <>
          <SolderingIron />
          <Smoke />
        </>
      )}
      <Confetti tick={celebrateTick} origin={confettiOrigin} />

      <CameraControls ref={controls} makeDefault smoothTime={0.35} minDistance={1.6} maxDistance={22} maxPolarAngle={Math.PI * 0.46} />
      <Rig controls={controls} frame={frame} tick={resetTick} />

      <EffectComposer multisampling={low ? 0 : 4} enableNormalPass={false}>
        {!low ? <N8AO halfRes aoRadius={0.35} distanceFalloff={0.6} intensity={2.2} quality="medium" /> : <></>}
        <Bloom mipmapBlur luminanceThreshold={1.1} luminanceSmoothing={0.2} intensity={0.9} radius={0.6} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </Canvas>
  );
}
