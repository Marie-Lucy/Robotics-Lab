"use client";

import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { LabEnvironment } from "@/components/three/LabEnvironment";
import { Breadboard } from "@/models/wire/Breadboard";
import { JumperWire } from "@/models/wire/JumperWire";
import { MM, PCB_THICKNESS } from "@/models/shared/units";
import { PartModel } from "@/components/lab/wire/PartModel";
import { holePos, partPose } from "@/components/lab/wire/layout";
import type { PlacedPart } from "@/sim/parts";

/** Dev-only: every Wire-mode part on one breadboard, for the 3-angle screenshot check. */
const PARTS: PlacedPart[] = [
  { id: "led", type: "led", c: 2, r: 5, rot: 0, props: { color: "red" } },
  { id: "led2", type: "led", c: 5, r: 5, rot: 0, props: { color: "blue" } },
  { id: "res", type: "resistor", c: 8, r: 5, rot: 0, props: { ohms: 220 } },
  { id: "res2", type: "resistor", c: 8, r: 3, rot: 0, props: { ohms: 10000 } },
  { id: "btn", type: "button", c: 14, r: 1, rot: 0, props: {} },
  { id: "pot", type: "pot", c: 18, r: 5, rot: 0, props: { pos: 0.3 } },
  { id: "ldr", type: "ldr", c: 25, r: 5, rot: 0, props: {} },
  { id: "q", type: "transistor", c: 25, r: 2, rot: 0, props: {} },
  { id: "d", type: "diode", c: 2, r: -3, rot: 0, props: {} },
  { id: "us", type: "hcsr04", c: 9, r: -6, rot: 0, props: {} },
  { id: "m", type: "motor", c: 20, r: -6, rot: 0, props: {} },
  { id: "s", type: "servo", c: 26, r: -6, rot: 0, props: {} },
];

export function WireShowcase({ view }: { view: string }) {
  const views: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
    top: { pos: [0, 16, 2.5], target: [0, 0, 1.5] },
    "three-quarter": { pos: [7, 7, 11], target: [0, 0, 1.5] },
    close: { pos: [-1.2, 2.4, 2.8], target: [-1.6, 0.4, 0] },
  };
  const v = views[view] ?? views["three-quarter"];
  return (
    <div className="h-[80svh] w-full">
      <Canvas shadows="percentage" camera={{ position: v.pos, fov: 35 }} gl={{ alpha: true }}>
        <LabEnvironment intensity={0.6} />
        <directionalLight position={[5, 10, 4]} intensity={2.2} castShadow />
        <Breadboard />
        {PARTS.map((p) => {
          const pose = partPose(p);
          return (
            <group key={p.id} position={pose.position} rotation-y={pose.rotationY}>
              <PartModel part={p} result={p.type === "led" ? { brightness: 0.8, current: 0, peak: 0, voltage: 0, status: "" } : undefined} />
            </group>
          );
        })}
        <JumperWire a={holePos("T+1")!} b={holePos("a12")!} color="red" />
        <JumperWire a={holePos("B-3")!} b={holePos("j5")!} color="black" />
        <mesh rotation-x={-Math.PI / 2} position-y={-PCB_THICKNESS * MM - 0.01} receiveShadow>
          <planeGeometry args={[60, 60]} />
          <meshStandardMaterial color="#c3ced8" roughness={0.9} />
        </mesh>
        <OrbitControls target={v.target} enableDamping makeDefault />
      </Canvas>
    </div>
  );
}
