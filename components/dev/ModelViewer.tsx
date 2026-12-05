"use client";

import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useSearchParams } from "next/navigation";
import { LabEnvironment } from "@/components/three/LabEnvironment";
import { BOARD_MODELS } from "@/models/boards";
import { BOARDS } from "@/data/boards";
import type { BoardId } from "@/data/types";
import { MM, PCB_THICKNESS } from "@/models/shared/units";
import { WireShowcase } from "./WireShowcase";

/**
 * Dev-only viewer for the screenshot self-check:
 *   /dev/models?model=uno|mega|nano|pi4|pico|esp32|esp8266|microbit&view=top|three-quarter|close
 * Cameras scale with the board's size; "close" looks at the left third of the board.
 */
export function ModelViewer() {
  const params = useSearchParams();
  if (params.get("model") === "wire") return <WireShowcase view={params.get("view") ?? "three-quarter"} />;
  const id = (params.get("model") ?? "uno") as BoardId;
  const entry = BOARD_MODELS[id] ?? BOARD_MODELS.uno!;
  const spec = BOARDS[id] ?? BOARDS.uno;
  const r = (Math.max(spec.size.w, spec.size.h) * MM) / 6.86; // 1 for the Uno
  const views: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
    top: { pos: [0, 14 * r, 0.001], target: [0, 0, 0] },
    "three-quarter": { pos: [7 * r, 7 * r, 9 * r], target: [0, 0, 0] },
    close: { pos: [-3.2 * r, 2.2 * r, 3.6 * r], target: [-2.2 * r, 0.4 * r, 0.6 * r] },
  };
  const view = views[params.get("view") ?? "three-quarter"] ?? views["three-quarter"];
  const { Model } = entry;
  const lift = entry.lift * MM;

  return (
    <div className="h-[80svh] w-full">
      <Canvas shadows="percentage" camera={{ position: view.pos, fov: 35 }} gl={{ alpha: true }}>
        <LabEnvironment intensity={0.6} />
        <directionalLight position={[5, 10, 4]} intensity={2.2} castShadow />
        <Model powered userLed position-y={lift} />
        <mesh rotation-x={-Math.PI / 2} position-y={-PCB_THICKNESS * MM - 0.01} receiveShadow>
          <planeGeometry args={[60, 60]} />
          <meshStandardMaterial color="#c3ced8" roughness={0.9} />
        </mesh>
        <OrbitControls target={view.target} enableDamping makeDefault />
      </Canvas>
    </div>
  );
}
