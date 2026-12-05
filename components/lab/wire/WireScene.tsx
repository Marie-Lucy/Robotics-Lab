"use client";

import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { AccumulativeShadows, CameraControls, PerformanceMonitor, RandomizedLight } from "@react-three/drei";
import { Bloom, EffectComposer, N8AO, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { isSoftwareGL } from "@/lib/gpu";
import { LabEnvironment } from "@/components/three/LabEnvironment";
import { ArduinoUno, UNO_HEADER_TOP } from "@/models/boards/ArduinoUno";
import { RaspberryPiPico } from "@/models/boards/RaspberryPiPico";
import { PinHeader } from "@/models/shared/PinHeader";
import { at } from "@/models/shared/pcb";
import { blockedHoles } from "@/sim/bench";
import { Breadboard } from "@/models/wire/Breadboard";
import { JumperWire, wireCurve } from "@/models/wire/JumperWire";
import { BB_TOP } from "@/models/wire/common";
import { MM, PCB_THICKNESS, PITCH } from "@/models/shared/units";
import { BOARDS } from "@/data/boards";
import { BB_SIZE, bbHole, nearestHole, stripMates } from "@/sim/breadboard";
import { PART_DEFS, legHoles, type PlacedPart } from "@/sim/parts";
import type { SimResult } from "@/sim/simulate";
import type { BuildItem } from "@/sim/projectCheck";
import { canPlace, useWireStore } from "@/store/useWireStore";
import { Bench, Rig, homePos } from "../stage/stage";
import { FlowDots, type FlowPath } from "./FlowDots";
import { PartModel } from "./PartModel";
import { PICO_PCB, PICO_POS, UNO_POS, frameFor, holePos, nearestUnoPin, partFlowPaths, partPose } from "./layout";

const hitMat = new THREE.MeshBasicMaterial({ visible: false });
const CLICK_PX = 5;

/** Little glowing squares on holes: the hovered strip, a part's legs, a wire's start. */
function HoleMarks({ holes, color, size = 1.7, opacity = 0.9, pulse = false }: { holes: string[]; color: string; size?: number; opacity?: number; pulse?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (pulse && m) (m.material as THREE.MeshBasicMaterial).opacity = opacity * (0.55 + 0.45 * Math.sin(clock.elapsedTime * 4));
  });
  const geo = useMemo(() => new THREE.PlaneGeometry(size * MM, size * MM).rotateX(-Math.PI / 2), [size]);
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
    [color, opacity],
  );
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const v = new THREE.Vector3();
    const mtx = new THREE.Matrix4();
    let k = 0;
    for (const h of holes) {
      if (!holePos(h, v)) continue;
      mtx.makeTranslation(v.x, v.y + 0.06 * MM, v.z);
      m.setMatrixAt(k++, mtx);
    }
    m.count = k;
    m.instanceMatrix.needsUpdate = true;
  }, [holes]);
  return <instancedMesh ref={ref} args={[geo, mat, 64]} frustumCulled={false} renderOrder={12} raycast={() => null} />;
}

function PlacedPartView({ part, sim, selected, pressed }: { part: PlacedPart; sim: SimResult; selected: boolean; pressed: boolean }) {
  const select = useWireStore((s) => s.select);
  const press = useWireStore((s) => s.press);
  const toolKind = useWireStore((s) => s.tool.kind);
  const pose = partPose(part);
  return (
    <group
      position={pose.position}
      rotation-y={pose.rotationY}
      onPointerDown={(e) => {
        if (toolKind !== "select") return;
        e.stopPropagation();
        if (part.type === "button") press(part.id, true);
      }}
      onClick={(e) => {
        if (toolKind !== "select" || e.delta > CLICK_PX) return;
        e.stopPropagation();
        select({ kind: "part", id: part.id });
      }}
    >
      <PartModel part={part} result={sim.parts[part.id]} pressed={pressed} />
      {selected && <SelectGlow part={part} />}
    </group>
  );
}

/** A soft copper footprint under the selected part. */
function SelectGlow({ part }: { part: PlacedPart }) {
  const legs = PART_DEFS[part.type].legs;
  return (
    <group>
      {legs.map((l, i) => (
        <mesh key={i} position={[l.dc * PITCH * MM, 0.08 * MM, -l.dr * PITCH * MM]} rotation-x={-Math.PI / 2} renderOrder={12} raycast={() => null}>
          <ringGeometry args={[1.2 * MM, 1.75 * MM, 24]} />
          <meshBasicMaterial color="#F0B488" toneMapped={false} transparent opacity={0.95} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function Ghost() {
  const tool = useWireStore((s) => s.tool);
  const hover = useWireStore((s) => s.hover);
  const parts = useWireStore((s) => s.parts);
  const wires = useWireStore((s) => s.wires);
  const boardId = useWireStore((s) => s.boardId);
  if (tool.kind === "place") {
    const h = hover ? bbHole(hover) : null;
    if (!h) return null;
    const p: PlacedPart = { id: "ghost", type: tool.type, c: h.c, r: h.r, rot: tool.rot, props: tool.props };
    const ok = canPlace(p, parts, wires, undefined, blockedHoles(boardId));
    const pose = partPose(p);
    const holes = legHoles(p).filter(Boolean) as string[];
    return (
      <group>
        <group position={pose.position.clone().add(new THREE.Vector3(0, 3 * MM, 0))} rotation-y={pose.rotationY} raycast={() => null}>
          <PartModel part={p} />
        </group>
        <HoleMarks holes={holes} color={ok ? "#F0B488" : "#E11D48"} size={2} />
      </group>
    );
  }
  if (tool.kind === "wire" && tool.start) {
    const a = holePos(tool.start);
    const b = hover && hover !== tool.start ? holePos(hover) : null;
    return (
      <group>
        <HoleMarks holes={[tool.start]} color="#F0B488" size={2.2} />
        {a && b && <JumperWire a={a} b={b} color={tool.color} ghost />}
      </group>
    );
  }
  return null;
}

const ghostMat = new THREE.MeshBasicMaterial({ color: "#D9844A", transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false });

/** A see-through copper copy of a part, showing where a guided step wants it. */
function GuidePart({ part }: { part: PlacedPart }) {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    ref.current?.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.material = ghostMat;
        m.renderOrder = 11;
        m.raycast = () => null;
      }
    });
  });
  const pose = partPose(part);
  return (
    <group ref={ref} position={pose.position} rotation-y={pose.rotationY}>
      <PartModel part={part} />
    </group>
  );
}

/** Ghost previews of the next build steps: the part or wire, plus pulsing marks on its holes. */
function Guide({ items, reduced }: { items: BuildItem[]; reduced: boolean }) {
  const holes = useMemo(
    () => items.flatMap((it) => (it.kind === "part" ? (legHoles(it.part).filter(Boolean) as string[]) : [it.wire.a, it.wire.b])),
    [items],
  );
  return (
    <group>
      {items.map((it, i) => {
        if (it.kind === "part") return <GuidePart key={`p${i}${it.part.id}`} part={it.part} />;
        const a = holePos(it.wire.a);
        const b = holePos(it.wire.b);
        return a && b ? <JumperWire key={`w${i}${it.wire.id}`} a={a} b={b} color={it.wire.color} ghost /> : null;
      })}
      <HoleMarks holes={holes} color="#F0B488" size={2.1} pulse={!reduced} />
    </group>
  );
}

function HitPlanes({ onHole, uno: withUno }: { onHole: (id: string) => void; uno: boolean }) {
  const setHover = useWireStore((s) => s.setHover);
  const uno = BOARDS.uno.size;
  const bbMove = (e: ThreeEvent<PointerEvent>) => {
    const h = nearestHole(e.point.x / MM, -e.point.z / MM);
    setHover(h?.id ?? null);
  };
  const unoMove = (e: ThreeEvent<PointerEvent>) => {
    const id = nearestUnoPin(e.point.x, e.point.z);
    setHover(id ? `uno:${id}` : null);
  };
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > CLICK_PX) return;
    const h = useWireStore.getState().hover;
    if (h) onHole(h);
    else useWireStore.getState().select(null);
  };
  return (
    <group>
      <mesh
        material={hitMat}
        position={[0, (BB_TOP + 0.02) * MM, 0]}
        rotation-x={-Math.PI / 2}
        onPointerMove={bbMove}
        onPointerOut={() => setHover(null)}
        onClick={click}
      >
        <planeGeometry args={[BB_SIZE.w * MM, BB_SIZE.d * MM]} />
      </mesh>
      {withUno && (
        <mesh
          material={hitMat}
          position={[UNO_POS.x, (UNO_HEADER_TOP + 0.02) * MM, UNO_POS.z]}
          rotation-x={-Math.PI / 2}
          onPointerMove={unoMove}
          onPointerOut={() => setHover(null)}
          onClick={click}
        >
          <planeGeometry args={[uno.w * MM, uno.h * MM]} />
        </mesh>
      )}
    </group>
  );
}

function HoverMarks() {
  const hover = useWireStore((s) => s.hover);
  const holes = useMemo(() => {
    if (!hover) return [];
    if (hover.startsWith("uno:")) return [hover];
    return stripMates(hover).map((h) => h.id);
  }, [hover]);
  if (!holes.length) return null;
  return <HoleMarks holes={holes} color="#F0B488" opacity={0.7} size={1.5} />;
}

export function WireScene({ sim, resetTick, reduced, guide = [] }: { sim: SimResult; resetTick: number; reduced: boolean; guide?: BuildItem[] }) {
  const controls = useRef<CameraControls>(null);
  const [low, setLow] = useState(isSoftwareGL);
  const parts = useWireStore((s) => s.parts);
  const wires = useWireStore((s) => s.wires);
  const selected = useWireStore((s) => s.selected);
  const pressed = useWireStore((s) => s.pressed);
  const powered = useWireStore((s) => s.powered);
  const showFlow = useWireStore((s) => s.flow);
  const tool = useWireStore((s) => s.tool);
  const select = useWireStore((s) => s.select);
  const placeAt = useWireStore((s) => s.placeAt);
  const connect = useWireStore((s) => s.connect);
  const boardId = useWireStore((s) => s.boardId);
  const frame = frameFor(boardId);

  const onHole = (id: string) => {
    const t = useWireStore.getState().tool;
    if (t.kind === "place") {
      const h = bbHole(id);
      if (h) placeAt(h.c, h.r);
    } else if (t.kind === "wire") connect(id);
    else select(null);
  };

  const wireEnds = useMemo(
    () => wires.map((w) => ({ w, a: holePos(w.a), b: holePos(w.b) })).filter((x): x is { w: (typeof wires)[number]; a: THREE.Vector3; b: THREE.Vector3 } => !!x.a && !!x.b),
    [wires],
  );

  const flowPaths = useMemo<FlowPath[]>(() => {
    if (!showFlow || sim.fault) return [];
    const out: FlowPath[] = [];
    for (const { w, a, b } of wireEnds) out.push({ points: wireCurve(a, b).getPoints(40), current: sim.flow[w.id] ?? 0 });
    for (const p of parts) for (const f of partFlowPaths(p)) out.push({ points: f.points, current: sim.flow[f.key] ?? 0 });
    return out;
  }, [showFlow, sim, wireEnds, parts]);

  const shadowKey = useMemo(() => parts.map((p) => `${p.id}${p.c},${p.r},${p.rot}`).join("|") + `#${wires.length}${boardId}`, [parts, wires, boardId]);
  const on = powered && !sim.fault && !sim.off;
  const userLed = boardId === "pico" ? (sim.pins.GP25?.voltage ?? 0) > 1.65 : (sim.pins.D13?.voltage ?? 0) > 2.5;

  return (
    <Canvas
      shadows={false}
      dpr={low ? 1 : [1, 1.75]}
      gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}
      camera={{ position: homePos(frame, 35, 1.6).toArray(), fov: 35, near: 0.05, far: 80 }}
      style={{ cursor: tool.kind === "select" ? "default" : "crosshair" }}
    >
      <color attach="background" args={["#5d7a92"]} />
      <PerformanceMonitor onDecline={() => setLow(true)} />
      <LabEnvironment intensity={0.7} />
      <directionalLight position={[4, 8, 3]} intensity={1.6} />
      <directionalLight position={[-5, 3, -4]} intensity={0.35} color="#cfe0ff" />

      <AccumulativeShadows
        key={shadowKey}
        temporal={false}
        frames={low ? 16 : 32}
        alphaTest={0.75}
        opacity={0.8}
        scale={30}
        position={[frame.target.x, -PCB_THICKNESS * MM - 0.001, 0]}
        color="#1d3550"
      >
        <RandomizedLight amount={6} radius={4} ambient={0.45} intensity={1} position={[2, 9, 4]} bias={0.0005} />
      </AccumulativeShadows>
      <group position-x={frame.target.x} scale={1.45}>
        <Bench />
      </group>

      {boardId === "pico" ? (
        <RaspberryPiPico position={PICO_POS} powered={on} userLed={on && userLed}>
          {/* male headers soldered underneath, standing in rows c and h */}
          {[1.61, 19.39].map((y) => (
            <PinHeader key={y} kind="male" cols={20} mount="bottom" pcb={PICO_PCB} position={at(25.5, y)} />
          ))}
        </RaspberryPiPico>
      ) : (
        <ArduinoUno position={UNO_POS} powered={powered && !sim.fault} userLed={powered && userLed} />
      )}
      <Breadboard />
      {parts.map((p) => (
        <PlacedPartView key={p.id} part={p} sim={sim} selected={selected?.kind === "part" && selected.id === p.id} pressed={pressed.includes(p.id)} />
      ))}
      {wireEnds.map(({ w, a, b }) => (
        <group
          key={w.id}
          onClick={(e) => {
            if (useWireStore.getState().tool.kind !== "select" || e.delta > CLICK_PX) return;
            e.stopPropagation();
            select({ kind: "wire", id: w.id });
          }}
        >
          <JumperWire a={a} b={b} color={w.color} highlight={selected?.kind === "wire" && selected.id === w.id} />
        </group>
      ))}
      {guide.length > 0 && <Guide items={guide} reduced={reduced} />}
      <HoverMarks />
      <Ghost />
      <HitPlanes onHole={onHole} uno={boardId === "uno"} />
      <FlowDots paths={flowPaths} reduced={reduced} />

      <CameraControls ref={controls} makeDefault smoothTime={0.35} minDistance={3} maxDistance={30} maxPolarAngle={Math.PI * 0.46} dollyToCursor />
      <Rig controls={controls} frame={frame} tick={resetTick} />

      <EffectComposer multisampling={low ? 0 : 4} enableNormalPass={false}>
        {!low ? <N8AO halfRes aoRadius={0.35} distanceFalloff={0.6} intensity={2.0} quality="medium" /> : <></>}
        <Bloom mipmapBlur luminanceThreshold={1.6} luminanceSmoothing={0.2} intensity={0.9} radius={0.6} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </Canvas>
  );
}
export default WireScene;
