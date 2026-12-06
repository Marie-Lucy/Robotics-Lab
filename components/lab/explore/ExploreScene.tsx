"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { CameraControls, PerformanceMonitor } from "@react-three/drei";
import { Bloom, DepthOfField, EffectComposer, N8AO, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { lightDpr, startsLow } from "@/lib/gpu";
import { LabEnvironment } from "@/components/three/LabEnvironment";
import { SoftShadows } from "@/components/three/SoftShadows";
import { BOARD_MODELS } from "@/models/boards";
import { PartInteractionProvider, type PartHandlers } from "@/models/shared/interaction";
import { BOARDS } from "@/data/boards";
import { useExploreStore } from "@/store/useExploreStore";
import { PinLayer } from "./PinLayer";
import { MM } from "@/models/shared/units";
import { Bench, Rig, UNO_FRAME, frameFor, homePos, useBlink } from "../stage/stage";
import { ShaderWarmup } from "@/components/three/ShaderWarmup";

/** Keeps the DoF focus point in a ref so it can follow the camera target. */
function FocusTracker({ controls, target }: { controls: React.RefObject<CameraControls | null>; target: THREE.Vector3 }) {
  useFrame(() => controls.current?.getTarget(target));
  return null;
}

export default function ExploreScene() {
  const controls = useRef<CameraControls>(null);
  const [low, setLow] = useState(startsLow);
  const [lowDpr] = useState(lightDpr);
  const focused = useExploreStore((s) => s.focused);
  const setFocused = useExploreStore((s) => s.setFocused);
  const silkscreen = useExploreStore((s) => s.layers.silkscreen);
  const setHover = useExploreStore((s) => s.setHover);
  const setSelected = useExploreStore((s) => s.setSelected);
  const boardId = useExploreStore((s) => s.boardId);
  const board = BOARDS[boardId];
  const { Model, pinTop, lift, pinHit } = BOARD_MODELS[boardId];
  const frame = useMemo(() => frameFor(board, lift), [board, lift]);
  const userLed = useBlink(true);
  const resetTick = useExploreStore((s) => s.resetViewTick);
  const dofTarget = useMemo(() => new THREE.Vector3(), []);

  const focusOn = (p: THREE.Vector3) => {
    const c = controls.current;
    if (!c) return;
    const cam = new THREE.Vector3();
    c.getPosition(cam);
    const tgt = new THREE.Vector3();
    c.getTarget(tgt);
    const dir = cam.sub(tgt).normalize();
    const to = p.clone().add(dir.multiplyScalar(3.2));
    c.setLookAt(to.x, to.y, to.z, p.x, p.y, p.z, true);
    setFocused(true);
  };

  const handlers: PartHandlers = {
    onOver: (id) => setHover({ kind: "part", id }),
    onOut: () => setHover(null),
    onClick: (id) => setSelected({ kind: "part", id }),
    onDouble: (_, e) => focusOn(e.point.clone()),
  };

  return (
    <Canvas
      shadows={false}
      dpr={low ? lowDpr : [1, 1.75]}
      gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}
      camera={{ position: homePos(UNO_FRAME, 35, 1.6).toArray(), fov: 35, near: 0.05, far: 80 }}
      onPointerMissed={() => setSelected(null)}
    >
      <color attach="background" args={["#5d7a92"]} />
      <PerformanceMonitor onDecline={() => setLow(true)} />
      <LabEnvironment intensity={0.7} />
      <directionalLight position={[4, 8, 3]} intensity={1.6} />
      <directionalLight position={[-5, 3, -4]} intensity={0.35} color="#cfe0ff" />

      <Bench />
      <SoftShadows key={boardId} frames={low ? 20 : 48} opacity={0.85} scale={18} lx={3} ly={9} lz={3} />

      <PartInteractionProvider value={handlers}>
        <Model key={boardId} silkscreen={silkscreen} powered userLed={userLed} position-y={lift * MM}>
          <PinLayer board={board} top={pinTop} hit={pinHit} onFocus={focusOn} />
        </Model>
      </PartInteractionProvider>

      <CameraControls
        ref={controls}
        makeDefault
        smoothTime={0.35}
        minDistance={1.6}
        maxDistance={22}
        maxPolarAngle={Math.PI * 0.46}
        dollyToCursor
        onStart={() => setFocused(false)}
      />
      <Rig controls={controls} frame={frame} tick={resetTick} />
      <FocusTracker controls={controls} target={dofTarget} />

      <EffectComposer multisampling={low ? 0 : 4} enableNormalPass={false}>
        {!low ? <N8AO halfRes aoRadius={0.35} distanceFalloff={0.6} intensity={2.2} quality="medium" /> : <></>}
        <Bloom mipmapBlur luminanceThreshold={1.1} luminanceSmoothing={0.2} intensity={0.9} radius={0.6} />
        {focused && !low ? <DepthOfField target={dofTarget} focalLength={0.06} bokehScale={2.2} /> : <></>}
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
      <ShaderWarmup />
    </Canvas>
  );
}
