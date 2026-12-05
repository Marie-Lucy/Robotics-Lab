"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { isSoftwareGL } from "@/lib/gpu";
import { LabEnvironment } from "@/components/three/LabEnvironment";
import { ArduinoUno } from "@/models/boards/ArduinoUno";
import { RaspberryPi4 } from "@/models/boards/RaspberryPi4";
import { ShaderWarmup } from "@/components/three/ShaderWarmup";

function Turntable({ spin, children }: { spin: boolean; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (spin && ref.current) ref.current.rotation.y += dt * 0.12;
  });
  return (
    <group ref={ref} rotation-y={-0.35}>
      {children}
    </group>
  );
}

/** Soft, slightly domed pedestal the boards rest on. Lathe profile in code. */
function Pedestal() {
  const geo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(7.9, 0),
      new THREE.Vector2(8.25, -0.08),
      new THREE.Vector2(8.4, -0.3),
      new THREE.Vector2(8.32, -0.55),
      new THREE.Vector2(8.0, -0.62),
      new THREE.Vector2(0, -0.62),
    ];
    return new THREE.LatheGeometry(pts, 96);
  }, []);
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial color="#c3ced8" roughness={0.9} metalness={0} side={THREE.DoubleSide} />
    </mesh>
  );
}

export default function HeroScene({
  active,
  reduceMotion,
  onReady,
}: {
  active: boolean;
  reduceMotion: boolean;
  onReady: () => void;
}) {
  // without a GPU every frame is slow, so the hero shows one still frame (it is only decoration)
  const [software] = useState(isSoftwareGL);
  const still = reduceMotion || software;
  return (
    <Canvas
      shadows={software ? false : "percentage"}
      dpr={software ? 1 : [1, 1.75]}
      frameloop={active ? (still ? "demand" : "always") : "never"}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      camera={{ position: [0, 13.5, 26], fov: 30, near: 0.5, far: 120 }}
      onCreated={({ camera }) => {
        camera.lookAt(0, -0.6, 0);
        onReady();
      }}
    >
      <LabEnvironment intensity={0.6} />
      <directionalLight
        position={[5, 10, 4]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={4}
      />
      <directionalLight position={[-6, 4, -6]} intensity={0.6} color="#cfe0ff" />

      <Turntable spin={!still}>
        <Pedestal />
        <RaspberryPi4 position={[-2.5, 0.0, -2.75]} rotation-y={0.12} />
        <ArduinoUno position={[3.0, 0.0, 2.9]} rotation-y={-0.12} powered />
      </Turntable>
      <ShaderWarmup frameloop={active ? (still ? "demand" : "always") : "never"} />
    </Canvas>
  );
}
