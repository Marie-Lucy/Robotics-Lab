"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, PerformanceMonitor } from "@react-three/drei";
import { Bloom, DepthOfField, EffectComposer, N8AO, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { isSoftwareGL } from "@/lib/gpu";
import { LabEnvironment } from "@/components/three/LabEnvironment";
import { BOARD_MODELS } from "@/models/boards";
import { ArduinoUno } from "@/models/boards/ArduinoUno";
import { Breadboard } from "@/models/wire/Breadboard";
import { JumperWire } from "@/models/wire/JumperWire";
import { AssemblyProvider, type Assembly, type AssemblyLive } from "@/models/shared/assembly";
import { tin } from "@/models/shared/materials";
import { MM, PCB_THICKNESS } from "@/models/shared/units";
import { BOARDS, BOARD_ORDER } from "@/data/boards";
import { BUILD_PLANS } from "@/data/build";
import { PROJECTS, targetCircuit } from "@/data/projects";
import type { BoardId } from "@/data/types";
import type { PlacedPart } from "@/sim/parts";
import { simulate, type SimResult, type Wire } from "@/sim/simulate";
import type { PinCtl } from "@/sim/uno";
import { PartModel } from "../wire/PartModel";
import { UNO_POS, WIRE_FRAME, holePos, partPose } from "../wire/layout";
import { SolderingIron, Smoke } from "../build/Effects3D";
import { solderLive } from "../build/SolderLayer";
import { useBlink } from "../stage/stage";
import { clamp01, easeInOut, studioClock, type ShotId } from "./shots";
import { ShaderWarmup } from "@/components/three/ShaderWarmup";

const BG = "#5d7a92";
const FLOOR_Y = -PCB_THICKNESS * MM - 0.002;
const deg = THREE.MathUtils.degToRad;

/* ------------------------------------------------------------ camera */

type CamOut = { pos: THREE.Vector3; target: THREE.Vector3 };
/** A shot's camera: where to stand at time t. `fit(r)` is the distance that fits a sphere of radius r. */
type CamFn = (t: number, fit: (r: number) => number, out: CamOut, aspect: number) => void;
type CamRef = React.RefObject<CamFn | null>;

/** Point on a sphere around `target`: azimuth from +z towards +x, elevation up from the floor. */
function orbit(out: CamOut, target: THREE.Vector3, dist: number, azDeg: number, elDeg: number) {
  const az = deg(azDeg);
  const el = deg(elDeg);
  out.target.copy(target);
  out.pos.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(target);
}

/** Advances the shot clock and moves the camera. Runs before the shots' own frame work. */
function Director({ camRef, onEnd, focus }: { camRef: CamRef; onEnd: React.RefObject<() => void>; focus: THREE.Vector3 }) {
  const out = useMemo<CamOut>(() => ({ pos: new THREE.Vector3(), target: new THREE.Vector3() }), []);
  useFrame((state, dt) => {
    const c = studioClock;
    if (c.playing) {
      c.t += Math.min(dt, 1 / 20);
      if (c.t >= c.duration) {
        if (c.loop) c.t -= c.duration;
        else {
          c.t = c.duration;
          c.playing = false;
          onEnd.current();
        }
      }
    }
    const f = camRef.current;
    if (!f) return;
    const camera = state.camera as THREE.PerspectiveCamera;
    const v = deg(camera.fov) / 2;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const h = Math.atan(Math.tan(v) * aspect);
    const half = Math.min(v, h);
    f(c.t, (r) => r / Math.sin(half), out, aspect);
    camera.position.copy(out.pos);
    camera.lookAt(out.target);
    focus.copy(out.target);
  });
  return null;
}

/* ------------------------------------------------------------ stage */

/** A wide floor that fades into the background, so there is no horizon line. */
function Floor() {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(256, 256, 8, 256, 256, 256);
    grd.addColorStop(0, "#e9eff4");
    grd.addColorStop(0.18, "#d6e0e8");
    grd.addColorStop(0.55, "#9fb2c2");
    grd.addColorStop(1, BG);
    g.fillStyle = grd;
    g.fillRect(0, 0, 512, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={FLOOR_Y - 0.02}>
      <circleGeometry args={[70, 96]} />
      <meshStandardMaterial map={tex} roughness={0.95} />
    </mesh>
  );
}

/** A breadboard circuit next to an Uno, as in Wire mode (no interaction). */
function Circuit({ parts, wires, sim, onPart }: { parts: PlacedPart[]; wires: Wire[]; sim: SimResult; onPart?: (id: string, g: THREE.Group) => void }) {
  const ends = useMemo(() => wires.map((w) => ({ w, a: holePos(w.a), b: holePos(w.b) })), [wires]);
  const d13 = (sim.pins.D13?.voltage ?? 0) > 2.5;
  return (
    <group>
      <ArduinoUno position={UNO_POS} powered={!sim.fault} userLed={d13} />
      <Breadboard />
      {parts.map((p) => {
        const pose = partPose(p);
        return (
          <group key={p.id} position={pose.position} rotation-y={pose.rotationY} ref={(g) => void (g && onPart?.(p.id, g))}>
            <PartModel part={p} result={sim.parts[p.id]} />
          </group>
        );
      })}
      {ends.map(({ w, a, b }) => (a && b ? <JumperWire key={w.id} a={a} b={b} color={w.color} /> : null))}
    </group>
  );
}

/** Calls `fn` once when the shot clock passes `at` seconds. */
function useCue(at: number, fn: () => void) {
  const done = useRef(false);
  useFrame(() => {
    if (!done.current && studioClock.t >= at) {
      done.current = true;
      fn();
    }
  });
}

/* ------------------------------------------------------------ shots */

/** Slow loop around the current board, or around the circuit in Wire and Projects modes. */
function OrbitShot({ camRef, boardId, circuit }: { camRef: CamRef; boardId: BoardId; circuit: StudioCircuit | null }) {
  const { Model, lift } = BOARD_MODELS[boardId];
  const board = BOARDS[boardId];
  const blink = useBlink(true);
  const sim = useMemo(() => (circuit ? simulate({ ...circuit, powered: true, pressed: [] }) : null), [circuit]);
  useLayoutEffect(() => {
    const target = circuit ? WIRE_FRAME.target.clone().setY(0.2) : new THREE.Vector3(0, lift * MM + 0.15, 0);
    const r = circuit ? WIRE_FRAME.halfW * 0.92 : (Math.hypot(board.size.w, board.size.h) / 2) * MM * 1.1;
    camRef.current = (t, fit, out) => {
      const k = t / 36;
      orbit(out, target, fit(r), -28 + 360 * k, 31 + 7 * Math.sin(k * Math.PI * 4));
    };
  }, [camRef, circuit, lift, board]);
  if (circuit && sim) return <Circuit parts={circuit.parts} wires={circuit.wires} sim={sim} />;
  return <Model silkscreen powered userLed={blink} position-y={lift * MM} />;
}

/** The board's main chip drops onto its footprint, a copper ripple spreads, then the power LED comes on. */
function ChipShot({ camRef, boardId }: { camRef: CamRef; boardId: BoardId }) {
  const { Model, lift } = BOARD_MODELS[boardId];
  const ids = BUILD_PLANS[boardId].steps[0].ids;
  const live = useRef<AssemblyLive>({ hidden: new Set(ids), drag: null, drops: new Map() });
  const groups = useRef(new Map<string, Set<THREE.Group>>());
  const assembly = useMemo<Assembly>(
    () => ({
      live,
      register: (id, g) => groups.current.set(id, (groups.current.get(id) ?? new Set()).add(g)),
      unregister: (id, g) => void groups.current.get(id)?.delete(g),
      unsoldered: false,
    }),
    [],
  );
  const [powered, setPowered] = useState(false);
  const ripple = useRef<THREE.Mesh>(null);
  const center = useMemo(() => new THREE.Vector3(0, lift * MM, 0), [lift]);
  const radius = useRef(1);

  // aim at the chip, measured from the model (the parts register in their own effects, which run first)
  useEffect(() => {
    const box = new THREE.Box3();
    for (const id of ids)
      for (const g of groups.current.get(id) ?? []) {
        g.updateWorldMatrix(true, true); // the first frame hasn't rendered yet, so parents' matrices are stale
        box.union(new THREE.Box3().setFromObject(g));
      }
    if (box.isEmpty()) return;
    box.getCenter(center);
    const s = box.getSize(new THREE.Vector3());
    radius.current = Math.max(0.35, Math.hypot(s.x, s.z) / 2);
  }, [ids, center]);

  useLayoutEffect(() => {
    camRef.current = (t, fit, out) => {
      const e = easeInOut(t / 3.2);
      orbit(out, center, fit(radius.current * (2.1 - 0.5 * e)), 28 - 22 * e, 42 + 4 * e);
    };
  }, [camRef, center]);

  const DROP_AT = 0.55;
  useCue(DROP_AT, () => {
    live.current.hidden = new Set();
    const now = performance.now();
    for (const id of ids) live.current.drops.set(id, now);
  });
  useCue(1.75, () => setPowered(true));
  useFrame(() => {
    const m = ripple.current;
    if (!m) return;
    const k = (studioClock.t - DROP_AT - 0.21) / 0.9;
    m.visible = k > 0 && k < 1;
    m.position.set(center.x, lift * MM + 0.02, center.z);
    m.scale.setScalar(radius.current * (0.8 + k * 1.6));
    (m.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - k);
  });

  return (
    <>
      <AssemblyProvider value={assembly}>
        <Model silkscreen powered={powered} userLed={powered} position-y={lift * MM} />
      </AssemblyProvider>
      <mesh ref={ripple} rotation-x={-Math.PI / 2} visible={false} renderOrder={12}>
        <ringGeometry args={[0.95, 1.12, 64]} />
        <meshBasicMaterial color="#E3A77A" transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
}

/** Four header pins on an Arduino Nano, soldered one after another. */
const SOLDER_N = 4;
const SOLDER_START = 0.35;
const SOLDER_EVERY = 0.78;
const SOLDER_HOLD = 0.6;
const STUB = 1.4; // mm of pin above the board

function SolderShot({ camRef }: { camRef: CamRef }) {
  const { Model, lift } = BOARD_MODELS.nano;
  const header = useMemo(() => BOARDS.nano.pins.filter((p) => !p.pad).map((p) => ({ x: p.x, y: p.y })), []);
  const pins = useMemo(() => {
    const all = header;
    const rows = new Map<number, { x: number; y: number }[]>();
    for (const p of all) rows.set(p.y, [...(rows.get(p.y) ?? []), { x: p.x, y: p.y }]);
    const row = [...rows.values()].sort((a, b) => b.length - a.length)[0].sort((a, b) => a.x - b.x);
    const mid = Math.floor(row.length / 2) - SOLDER_N / 2;
    return row.slice(mid, mid + SOLDER_N);
  }, [header]);
  const live = useRef<AssemblyLive>({ hidden: new Set(), drag: null, drops: new Map() });
  const assembly = useMemo<Assembly>(() => ({ live, register: () => {}, unregister: () => {}, unsoldered: true }), []);
  const local = useRef<THREE.Group>(null);
  const cones = useRef<THREE.InstancedMesh>(null);
  const puffed = useRef<boolean[]>([]);

  const geo = useMemo(() => {
    const prof: THREE.Vector2[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      prof.push(new THREE.Vector2((0.36 + 0.56 * (1 - t) * (1 - t)) * MM, t * 0.95 * MM));
    }
    prof.push(new THREE.Vector2(0.001, 0.98 * MM));
    return {
      cone: new THREE.LatheGeometry(prof, 24),
      pad: new THREE.RingGeometry(0.5 * MM, 1.0 * MM, 24).rotateX(-Math.PI / 2),
      stub: new THREE.BoxGeometry(0.64 * MM, STUB * MM, 0.64 * MM).translate(0, (STUB / 2) * MM, 0),
    };
  }, []);
  const mats = useMemo(
    () => ({
      pad: new THREE.MeshStandardMaterial({ color: "#c9cbcf", metalness: 1, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -2 }),
      stub: new THREE.MeshStandardMaterial({ color: "#d9b36a", metalness: 1, roughness: 0.3 }),
    }),
    [],
  );

  const tip = (i: number, v: THREE.Vector3) => {
    const p = pins[i];
    v.set(p.x * MM, STUB * MM, -p.y * MM);
    return local.current ? local.current.localToWorld(v) : v;
  };

  const mid = useMemo(() => new THREE.Vector3(), []);
  useLayoutEffect(() => {
    camRef.current = (t, fit, out) => {
      const e = easeInOut(t / 3.6);
      if (local.current) {
        local.current.updateWorldMatrix(true, false);
        tip(0, mid).add(tip(SOLDER_N - 1, new THREE.Vector3())).multiplyScalar(0.5);
      }
      orbit(out, mid, fit(0.82 - 0.1 * e), -24 + 30 * e, 44 - 6 * e);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camRef, mid]);

  useEffect(
    () => () => {
      solderLive.heat = null;
      solderLive.hover = null;
    },
    [],
  );

  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  useFrame(() => {
    const t = studioClock.t;
    const mesh = cones.current;
    if (!mesh || !local.current) return;
    let heating = -1;
    let heatP = 0;
    for (let i = 0; i < SOLDER_N; i++) {
      const p = clamp01((t - SOLDER_START - i * SOLDER_EVERY) / SOLDER_HOLD);
      if (p > 0 && p < 1) {
        heating = i;
        heatP = p;
      }
      if (p >= 1 && !puffed.current[i]) {
        puffed.current[i] = true;
        solderLive.puffs.push(tip(i, new THREE.Vector3()));
      }
      const s = 1 - Math.pow(1 - p, 2.4);
      m4.compose(new THREE.Vector3(pins[i].x * MM, 0.02 * MM, -pins[i].y * MM), q, new THREE.Vector3(s, s, s));
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (heating >= 0) {
      solderLive.heat = { pos: tip(heating, solderLive.heat?.pos ?? new THREE.Vector3()), progress: heatP };
      solderLive.hover = null;
    } else {
      solderLive.heat = null;
      const next = Math.min(SOLDER_N - 1, Math.max(0, Math.ceil((t - SOLDER_START - SOLDER_HOLD) / SOLDER_EVERY)));
      const park = tip(next, solderLive.hover ?? new THREE.Vector3());
      if (t > SOLDER_START + (SOLDER_N - 1) * SOLDER_EVERY + SOLDER_HOLD) park.y += 0.35; // lift away at the end
      solderLive.hover = park;
    }
  });

  return (
    <>
      <AssemblyProvider value={assembly}>
        <Model silkscreen powered={false} position-y={lift * MM}>
          <group ref={local}>
            {header.map((p, i) => (
              <group key={i} position={[p.x * MM, 0.03 * MM, -p.y * MM]}>
                <mesh geometry={geo.pad} material={mats.pad} />
                <mesh geometry={geo.stub} material={mats.stub} />
              </group>
            ))}
            <instancedMesh ref={cones} args={[geo.cone, tin(), SOLDER_N]} frustumCulled={false} />
          </group>
        </Model>
      </AssemblyProvider>
      <SolderingIron />
      <Smoke />
    </>
  );
}

const solve = (parts: PlacedPart[], wires: Wire[], pins: Record<string, PinCtl>) => simulate({ parts, wires, pins, powered: true, pressed: [] });

/** The Blink project's LED, close up: on, off, on. */
function LedShot({ camRef }: { camRef: CamRef }) {
  const { parts, wires } = useMemo(() => targetCircuit(PROJECTS.find((p) => p.id === "blink")!), []);
  const sims = useMemo(
    () => ({ on: solve(parts, wires, { D13: { mode: "output", high: true } }), off: solve(parts, wires, { D13: { mode: "output", high: false } }) }),
    [parts, wires],
  );
  const [on, setOn] = useState(false);
  useCue(0.35, () => setOn(true));
  useCue(1.05, () => setOn(false));
  useCue(1.7, () => setOn(true));
  const target = useMemo(() => {
    const led = parts.find((p) => p.type === "led")!;
    return partPose(led).position.clone().add(new THREE.Vector3(1.27 * MM, 5 * MM, 0));
  }, [parts]);
  useLayoutEffect(() => {
    camRef.current = (t, fit, out) => {
      const e = easeInOut(t / 3.2);
      orbit(out, target, fit((19 - 5 * e) * MM), 32 - 24 * e, 24 - 4 * e);
    };
  }, [camRef, target]);
  return <Circuit parts={parts} wires={wires} sim={on ? sims.on : sims.off} />;
}

/** The DC motor project: D9 goes HIGH, the transistor turns on and the motor spins up. */
function MotorShot({ camRef }: { camRef: CamRef }) {
  const { parts, wires } = useMemo(() => targetCircuit(PROJECTS.find((p) => p.id === "motor")!), []);
  const sims = useMemo(
    () => ({ on: solve(parts, wires, { D9: { mode: "output", high: true } }), off: solve(parts, wires, { D9: { mode: "output", high: false } }) }),
    [parts, wires],
  );
  const motor = parts.find((p) => p.type === "motor")!;
  const full = sims.on.parts[motor.id]?.speed ?? 1;
  // spin-up in tenths, so the motor model re-renders only a few times
  const [level, setLevel] = useState(0);
  useFrame(() => {
    const k = Math.round(easeInOut(clamp01((studioClock.t - 0.5) / 1.1)) * 10) / 10;
    if (k !== level) setLevel(k);
  });
  const sim = useMemo<SimResult>(() => {
    const base = level > 0 ? sims.on : sims.off;
    return { ...base, parts: { ...base.parts, [motor.id]: { ...base.parts[motor.id], speed: full * level } } };
  }, [level, sims, motor.id, full]);

  const center = useMemo(() => new THREE.Vector3(), []);
  const radius = useRef(20 * MM);
  const onPart = (id: string, g: THREE.Group) => {
    if (id !== motor.id) return;
    g.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(g);
    // the can lies on the bench in front of the breadboard: aim at its lower, front half
    box.min.y = Math.max(box.min.y, FLOOR_Y);
    box.max.y = Math.min(box.max.y, box.min.y + 20 * MM);
    box.min.z = Math.max(box.min.z, box.max.z - 32 * MM);
    box.getCenter(center);
    radius.current = Math.max(15 * MM, box.getSize(new THREE.Vector3()).length() / 2);
  };
  useLayoutEffect(() => {
    camRef.current = (t, fit, out) => {
      const e = easeInOut(t / 3.2);
      orbit(out, center, fit(radius.current * (2.5 - 0.6 * e)), 40 - 22 * e, 18 + 6 * e);
    };
  }, [camRef, center]);
  return <Circuit parts={parts} wires={wires} sim={sim} onPart={onPart} />;
}

/** The eight boards on a turntable, starting with the current one. */
const RING_R = 15;
function CarouselShot({ camRef, boardId }: { camRef: CamRef; boardId: BoardId }) {
  const table = useRef<THREE.Group>(null);
  const blink = useBlink(true);
  const n = BOARD_ORDER.length;
  const start = BOARD_ORDER.indexOf(boardId);
  const step = (Math.PI * 2) / n;
  const target = useMemo(() => new THREE.Vector3(0, 0.45, RING_R), []);
  useLayoutEffect(() => {
    camRef.current = (t, fit, out, aspect) => {
      const e = easeInOut(t / 3.6);
      // a vertical frame shows the board in front and its neighbours cut by the edges, not the whole ring
      const r = aspect < 1 ? 3 + 0.3 * e : 6.4 + 0.6 * e;
      orbit(out, target, fit(r), -6 + 6 * e, 22 + 3 * e);
    };
  }, [camRef, target]);
  useFrame(() => {
    const g = table.current;
    if (!g) return;
    const e = easeInOut(clamp01((studioClock.t - 0.25) / 3.1));
    g.rotation.y = -(start + 2 * e) * step;
  });
  return (
    <group ref={table}>
      {BOARD_ORDER.map((id, i) => {
        const { Model, lift } = BOARD_MODELS[id];
        const a = i * step;
        return (
          <group key={id} position={[Math.sin(a) * RING_R, 0, Math.cos(a) * RING_R]} rotation-y={a}>
            <Model silkscreen powered userLed={blink} position-y={lift * MM} />
          </group>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------ scene */

export type StudioCircuit = { parts: PlacedPart[]; wires: Wire[]; pins: Record<string, PinCtl> };

const CLOSE: ShotId[] = ["chip", "solder", "led", "motor"];

export default function StudioScene({
  shot,
  run,
  boardId,
  circuit,
  onEnd,
}: {
  shot: ShotId;
  run: number;
  boardId: BoardId;
  circuit: StudioCircuit | null;
  onEnd: () => void;
}) {
  const [low, setLow] = useState(isSoftwareGL);
  const cam = useRef<CamFn | null>(null);
  const endRef = useRef(onEnd);
  useLayoutEffect(() => {
    endRef.current = onEnd;
  }, [onEnd]);
  const focus = useMemo(() => new THREE.Vector3(), []);
  const wireLook = shot === "led" || shot === "motor" || (shot === "orbit" && !!circuit);
  // the LED shot is lit low-key, so the LED's own glow carries the frame
  const lowKey = shot === "led";
  const bloomAt = lowKey ? 0.95 : wireLook ? 1.6 : 1.1;
  const k = `${shot}:${run}`;

  return (
    <Canvas
      shadows={false}
      dpr={low ? 1 : [1, 2]}
      gl={{ antialias: false, powerPreference: "high-performance", stencil: false, preserveDrawingBuffer: false }}
      camera={{ position: [0, 4, 8], fov: 32, near: 0.02, far: 120 }}
    >
      <color attach="background" args={[BG]} />
      <fog attach="fog" args={[BG, 32, 95]} />
      <PerformanceMonitor onDecline={() => setLow(true)} />
      <LabEnvironment intensity={lowKey ? 0.32 : 0.7} />
      <directionalLight position={[4, 8, 3]} intensity={lowKey ? 0.55 : 1.6} />
      <directionalLight position={[-5, 3, -4]} intensity={0.35} color="#cfe0ff" />
      <Director camRef={cam} onEnd={endRef} focus={focus} />

      <Floor />
      <ContactShadows
        key={`shadow:${k}`}
        position={[shot === "carousel" ? 0 : wireLook ? WIRE_FRAME.target.x : 0, FLOOR_Y, shot === "carousel" ? 0 : 0]}
        scale={shot === "carousel" ? 72 : wireLook ? 26 : 16}
        resolution={1024}
        blur={2.4}
        far={2.5}
        opacity={0.55}
        color="#1d3550"
        frames={shot === "orbit" ? 1 : Infinity}
      />

      {shot === "orbit" && <OrbitShot key={k} camRef={cam} boardId={boardId} circuit={circuit} />}
      {shot === "chip" && <ChipShot key={k} camRef={cam} boardId={boardId} />}
      {shot === "solder" && <SolderShot key={k} camRef={cam} />}
      {shot === "led" && <LedShot key={k} camRef={cam} />}
      {shot === "motor" && <MotorShot key={k} camRef={cam} />}
      {shot === "carousel" && <CarouselShot key={k} camRef={cam} boardId={boardId} />}

      <EffectComposer key={bloomAt} multisampling={low ? 0 : 4} enableNormalPass={false}>
        {!low ? <N8AO halfRes aoRadius={0.35} distanceFalloff={0.6} intensity={2.0} quality="medium" /> : <></>}
        <Bloom mipmapBlur luminanceThreshold={bloomAt} luminanceSmoothing={0.2} intensity={0.9} radius={0.6} />
        {!low && CLOSE.includes(shot) ? <DepthOfField target={focus} focalLength={0.035} bokehScale={2.6} /> : <></>}
        <Vignette offset={0.28} darkness={0.5} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
      <ShaderWarmup />
    </Canvas>
  );
}
