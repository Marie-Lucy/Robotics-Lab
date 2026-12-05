"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MM, PCB_THICKNESS, PITCH } from "./units";
import { blackPlastic, gold, tin } from "./materials";
import { useAssembly } from "./assembly";

type Props = {
  /** Pins along the header (x axis). */
  cols: number;
  /** Rows across the header (z axis). */
  rows?: number;
  /** Male: pins stick up out of a plastic spacer. Female: tall socket with openings. */
  kind: "male" | "female";
  position?: [number, number, number];
  rotationY?: number;
  /**
   * "bottom": a male header soldered in from below, pins pointing down (Nano,
   * ESP32, NodeMCU). Only solder joints and stubs show on top.
   */
  mount?: "top" | "bottom";
  /** Thickness of the board a bottom-mounted header sits under, mm (default 1.6). */
  pcb?: number;
};

/**
 * 0.1" pin header. Pins are a single InstancedMesh, so a 2x20 header is one
 * draw call for the metal and one for the plastic.
 */
export function PinHeader({ cols, rows = 1, kind, position = [0, 0, 0], rotationY = 0, mount = "top", pcb = PCB_THICKNESS }: Props) {
  const pinRef = useRef<THREE.InstancedMesh>(null);
  const count = cols * rows;
  // In build mode the joints are soldered by the user, so the factory ones are left out.
  const unsoldered = useAssembly()?.unsoldered ?? false;

  const body = useMemo(() => {
    const h = kind === "male" ? 2.5 : 8.5;
    const g = new THREE.BoxGeometry(cols * PITCH * MM, h * MM, rows * PITCH * MM);
    g.translate(0, (h / 2) * MM, 0);
    return g;
  }, [cols, rows, kind]);

  const pinGeo = useMemo(() => {
    if (kind === "male") {
      // 0.64 mm square post, 6 mm above the spacer
      const g = new THREE.BoxGeometry(0.64 * MM, 8.5 * MM, 0.64 * MM);
      g.translate(0, 4.25 * MM, 0);
      return g;
    }
    // Female: dark square opening on top of the socket
    const g = new THREE.BoxGeometry(1.0 * MM, 0.05 * MM, 1.0 * MM);
    g.translate(0, 8.53 * MM, 0);
    return g;
  }, [kind]);

  const openingMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#050506", roughness: 1 }),
    [],
  );

  useLayoutEffect(() => {
    const mesh = pinRef.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    let i = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c - (cols - 1) / 2) * PITCH * MM;
        const z = (r - (rows - 1) / 2) * PITCH * MM;
        m.makeTranslation(x, 0, z);
        mesh.setMatrixAt(i++, m);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [cols, rows]);

  const header = (
    <>
      <mesh geometry={body} material={blackPlastic()} castShadow receiveShadow />
      <instancedMesh
        ref={pinRef}
        args={[pinGeo, kind === "male" ? gold() : openingMat, count]}
        castShadow={kind === "male"}
      />
    </>
  );

  if (mount === "bottom") {
    return (
      <group position={position} rotation-y={rotationY}>
        <group position-y={-pcb * MM} rotation-x={Math.PI}>
          {header}
        </group>
        {!unsoldered && <SolderJoints cols={cols} rows={rows} />}
      </group>
    );
  }

  return (
    <group position={position} rotation-y={rotationY}>
      {header}
    </group>
  );
}

/** Shiny solder cones with the pin stub poking through, on the top face. */
export function SolderJoints({ cols, rows = 1 }: { cols: number; rows?: number }) {
  const coneRef = useRef<THREE.InstancedMesh>(null);
  const stubRef = useRef<THREE.InstancedMesh>(null);
  const geos = useMemo(
    () => ({
      cone: new THREE.CylinderGeometry(0.42 * MM, 0.85 * MM, 0.7 * MM, 16).translate(0, 0.35 * MM, 0),
      stub: new THREE.BoxGeometry(0.64 * MM, 1.4 * MM, 0.64 * MM).translate(0, 0.7 * MM, 0),
    }),
    [],
  );
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    let i = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        m.makeTranslation((c - (cols - 1) / 2) * PITCH * MM, 0, (r - (rows - 1) / 2) * PITCH * MM);
        coneRef.current?.setMatrixAt(i, m);
        stubRef.current?.setMatrixAt(i, m);
        i++;
      }
    }
    for (const mesh of [coneRef.current, stubRef.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [cols, rows]);
  return (
    <group>
      <instancedMesh ref={coneRef} args={[geos.cone, tin(), cols * rows]} castShadow />
      <instancedMesh ref={stubRef} args={[geos.stub, tin(), cols * rows]} />
    </group>
  );
}
