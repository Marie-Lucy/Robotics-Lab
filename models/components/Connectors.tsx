"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM } from "../shared/units";
import { blackPlastic, steel, whitePlastic } from "../shared/materials";

/*
 * Connectors, all procedural. Convention for every component here:
 *   origin = footprint centre on the board top (y = 0)
 *   the mouth faces -x; callers rotate the group to face another edge.
 * Sizes in mm.
 */

const dark = () => new THREE.MeshStandardMaterial({ color: "#060708", roughness: 1, side: THREE.DoubleSide });

/** Profile (in the u = across, v = up plane) extruded along x into a shell with an opening. */
function shellGeometry(outer: THREE.Shape, len: number) {
  const g = new THREE.ExtrudeGeometry(outer, { depth: len, bevelEnabled: false, curveSegments: 20 });
  g.rotateY(Math.PI / 2); // extrusion now runs along +x
  g.translate(-len / 2, 0, 0);
  g.scale(MM, MM, MM);
  return g;
}

/** Rectangle profile with chamfered bottom corners (micro-USB, micro-HDMI style). */
function trapezoid(w: number, h: number, c: number, y0 = 0) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + c, y0);
  s.lineTo(w / 2 - c, y0);
  s.lineTo(w / 2, y0 + c);
  s.lineTo(w / 2, y0 + h);
  s.lineTo(-w / 2, y0 + h);
  s.lineTo(-w / 2, y0 + c);
  s.closePath();
  return s;
}

function stadium(w: number, h: number, y0 = 0) {
  const r = h / 2;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, y0);
  s.lineTo(w / 2 - r, y0);
  s.absarc(w / 2 - r, y0 + r, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(-w / 2 + r, y0 + h);
  s.absarc(-w / 2 + r, y0 + r, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  return s;
}

function withHole(outer: THREE.Shape, inner: THREE.Shape) {
  outer.holes.push(new THREE.Path(inner.getPoints(24).reverse()));
  return outer;
}

/** Shell with a mouth at -x, a back wall, a dark cavity and a tongue. */
function Receptacle({
  outer,
  inner,
  len,
  tongue,
  tongueMat,
}: {
  outer: THREE.Shape;
  inner: THREE.Shape;
  len: number;
  tongue: [number, number, number, number]; // w, h, y-centre, depth
  tongueMat?: THREE.Material;
}) {
  const shell = useMemo(() => shellGeometry(withHole(outer, inner), len), [outer, inner, len]);
  const cavity = useMemo(() => {
    const g = new THREE.ShapeGeometry(inner);
    g.rotateY(Math.PI / 2);
    g.scale(MM, MM, MM);
    return g;
  }, [inner]);
  const back = useMemo(() => dark(), []);
  const [tw, th, ty, td] = tongue;
  return (
    <group>
      <mesh geometry={shell} material={steel()} castShadow receiveShadow />
      {/* dark back of the cavity */}
      <mesh geometry={cavity} position-x={(len / 2 - 0.4) * MM} material={back} />
      <mesh position={[(len / 2 - 0.4 - td / 2) * MM, ty * MM, 0]} material={tongueMat ?? blackPlastic()}>
        <boxGeometry args={[td * MM, th * MM, tw * MM]} />
      </mesh>
    </group>
  );
}

/** Micro-B (default) or Mini-B USB receptacle. */
export function UsbMicro({ variant = "micro" }: { variant?: "micro" | "mini" }) {
  const d =
    variant === "mini"
      ? { w: 7.7, h: 3.9, c: 1.1, len: 9.2, t: 0.35 }
      : { w: 7.5, h: 2.5, c: 0.7, len: 5.0, t: 0.25 };
  const outer = useMemo(() => trapezoid(d.w, d.h, d.c), [d.w, d.h, d.c]);
  const inner = useMemo(() => trapezoid(d.w - 2 * d.t, d.h - 2 * d.t, d.c * 0.8, d.t), [d.w, d.h, d.c, d.t]);
  return (
    <group>
      <Receptacle outer={outer} inner={inner} len={d.len} tongue={[d.w * 0.6, 0.6, d.h * 0.62, d.len - 1]} />
      {/* solder tabs */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0.3 * MM, s * (d.w / 2 + 0.5) * MM]} material={steel()}>
          <boxGeometry args={[2.0 * MM, 0.6 * MM, 1.0 * MM]} />
        </mesh>
      ))}
    </group>
  );
}

/** USB-C receptacle (Pi 4 power). */
export function UsbC() {
  const outer = useMemo(() => stadium(8.94, 3.26), []);
  const inner = useMemo(() => stadium(8.34, 2.66, 0.3), []);
  return (
    <group>
      <Receptacle outer={outer} inner={inner} len={7.35} tongue={[6.7, 0.7, 1.63, 6.2]} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[1.5 * MM, 0.6 * MM, s * 4.9 * MM]} material={steel()}>
          <boxGeometry args={[2.4 * MM, 1.2 * MM, 0.8 * MM]} />
        </mesh>
      ))}
    </group>
  );
}

/** Micro-HDMI (type D) receptacle. */
export function MicroHdmi() {
  const outer = useMemo(() => trapezoid(6.6, 3.0, 0.8), []);
  const inner = useMemo(() => trapezoid(6.0, 2.4, 0.65, 0.3), []);
  return <Receptacle outer={outer} inner={inner} len={7.5} tongue={[4.6, 0.6, 1.55, 6.4]} />;
}

/** 3.5 mm audio jack: black body, round nozzle at -x. */
export function AudioJack() {
  const hole = useMemo(() => dark(), []);
  return (
    <group>
      <mesh position={[0.6 * MM, 2.75 * MM, 0]} material={blackPlastic()} castShadow receiveShadow>
        <boxGeometry args={[11.0 * MM, 5.5 * MM, 6.0 * MM]} />
      </mesh>
      <mesh position={[-5.8 * MM, 2.75 * MM, 0]} rotation-z={Math.PI / 2} material={blackPlastic()} castShadow>
        <cylinderGeometry args={[2.5 * MM, 2.5 * MM, 2.4 * MM, 32]} />
      </mesh>
      <mesh position={[-7.01 * MM, 2.75 * MM, 0]} rotation-y={-Math.PI / 2} material={hole}>
        <circleGeometry args={[1.75 * MM, 32]} />
      </mesh>
    </group>
  );
}

/** Gigabit Ethernet jack: steel cage with a recessed mouth and two status LEDs. */
export function Rj45({ len = 21.3, width = 16, height = 13.5 }: { len?: number; width?: number; height?: number }) {
  const hole = useMemo(() => dark(), []);
  const ledG = useMemo(() => new THREE.MeshStandardMaterial({ color: "#5fd36b", roughness: 0.3 }), []);
  const ledA = useMemo(() => new THREE.MeshStandardMaterial({ color: "#f2b13a", roughness: 0.3 }), []);
  return (
    <group>
      <mesh position={[0, (height / 2) * MM, 0]} material={steel()} castShadow receiveShadow>
        <boxGeometry args={[len * MM, height * MM, width * MM]} />
      </mesh>
      {/* mouth: dark recess with the latch slot */}
      <mesh position={[(-len / 2 - 0.01) * MM, 5.3 * MM, 0]} rotation-y={-Math.PI / 2} material={hole}>
        <planeGeometry args={[11.8 * MM, 8.4 * MM]} />
      </mesh>
      <mesh position={[(-len / 2 - 0.02) * MM, 1.5 * MM, 0]} rotation-y={-Math.PI / 2} material={hole}>
        <planeGeometry args={[5.5 * MM, 1.6 * MM]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(-len / 2 - 0.02) * MM, 11.6 * MM, s * 5.8 * MM]} rotation-y={-Math.PI / 2} material={s < 0 ? ledG : ledA}>
          <planeGeometry args={[2.0 * MM, 1.4 * MM]} />
        </mesh>
      ))}
    </group>
  );
}

/** Two stacked USB-A ports in one cage. `usb3` gives the blue tongues. */
export function UsbADual({ usb3 = false, len = 17.5, width = 13.1, height = 15.6 }: { usb3?: boolean; len?: number; width?: number; height?: number }) {
  const hole = useMemo(() => dark(), []);
  const tongue = useMemo(
    () => (usb3 ? new THREE.MeshStandardMaterial({ color: "#2f8fe0", roughness: 0.45 }) : whitePlastic()),
    [usb3],
  );
  return (
    <group>
      <mesh position={[0, (height / 2) * MM, 0]} material={steel()} castShadow receiveShadow>
        <boxGeometry args={[len * MM, height * MM, width * MM]} />
      </mesh>
      {[4.0, 11.3].map((y) => (
        <group key={y}>
          <mesh position={[(-len / 2 - 0.01) * MM, y * MM, 0]} rotation-y={-Math.PI / 2} material={hole}>
            <planeGeometry args={[12.0 * MM, 5.0 * MM]} />
          </mesh>
          <mesh position={[(-len / 2 + 3.4) * MM, (y + 0.9) * MM, 0]} material={tongue}>
            <boxGeometry args={[7.0 * MM, 1.8 * MM, 11.0 * MM]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Ribbon-cable (FFC) socket: dark base with a pale actuator bar. Long axis along z. */
export function Ffc({ len = 22, depth = 3.2, height = 5.5 }: { len?: number; depth?: number; height?: number }) {
  const latch = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e9e2d2", roughness: 0.55 }), []);
  return (
    <group>
      <mesh position={[0, (height * 0.6 / 2) * MM, 0]} material={blackPlastic()} castShadow receiveShadow>
        <boxGeometry args={[depth * MM, height * 0.6 * MM, len * MM]} />
      </mesh>
      <mesh position={[0.4 * MM, (height * 0.6 + height * 0.2) * MM, 0]} material={latch} castShadow>
        <boxGeometry args={[(depth - 0.8) * MM, height * 0.4 * MM, (len - 1.0) * MM]} />
      </mesh>
    </group>
  );
}
