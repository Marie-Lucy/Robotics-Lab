"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MM } from "../shared/units";
import { epoxy, steel, tin, blackPlastic } from "../shared/materials";
import { chipMarking } from "../shared/canvas";

/** Marked epoxy body with a top texture. Origin: footprint centre, board top. */
export function MarkedBody({ w, d, h, z = 0, marking }: { w: number; d: number; h: number; z?: number; marking: string[] }) {
  const mats = useMemo(() => {
    const top = new THREE.MeshStandardMaterial({ map: chipMarking(w, d, marking, { pin1: "tl" }), roughness: 0.6 });
    const side = epoxy();
    return [side, side, top, side, side, side];
  }, [w, d, marking]);
  return (
    <mesh position={[0, (z + h / 2) * MM, 0]} material={mats} castShadow receiveShadow>
      <boxGeometry args={[w * MM, h * MM, d * MM]} />
    </mesh>
  );
}

/**
 * Gull-wing leads on two opposite sides. side "z": rows along x, leads point ±z.
 * side "x": rows along z, leads point ±x. One InstancedMesh for all of them.
 */
export function GullLeads({
  count,
  pitch,
  side,
  span,
  h,
  len = 1.0,
}: {
  count: number;
  pitch: number;
  side: "x" | "z";
  span: number;
  h: number;
  len?: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.BoxGeometry(Math.min(0.55 * pitch, 0.42) * MM, 0.2 * MM, len * MM), [pitch, len]);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mat = new THREE.Matrix4();
    let i = 0;
    for (const s of [-1, 1]) {
      for (let k = 0; k < count; k++) {
        const t = (k - (count - 1) / 2) * pitch;
        const out = s * (span / 2);
        if (side === "z") {
          mat.makeTranslation(t * MM, h * MM, out * MM);
        } else {
          mat.makeRotationY(Math.PI / 2);
          mat.setPosition(out * MM, h * MM, t * MM);
        }
        m.setMatrixAt(i++, mat);
      }
    }
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [count, pitch, side, span, h]);
  return <instancedMesh ref={ref} args={[geo, tin(), count * 2]} />;
}

/** QFN / MLF: leadless square package with pads peeking out at the edges. */
export function Qfn({ size = 5, h = 0.9, marking }: { size?: number; h?: number; marking: string[] }) {
  return (
    <group>
      <MarkedBody w={size} d={size} h={h} marking={marking} />
      <GullLeads count={Math.round(size / 0.5) - 2} pitch={0.5} side="z" span={size} h={0.08} len={0.45} />
      <GullLeads count={Math.round(size / 0.5) - 2} pitch={0.5} side="x" span={size} h={0.08} len={0.45} />
    </group>
  );
}

/** TQFP / LQFP: square body with gull-wing leads on all four sides. */
export function Tqfp({ body = 7, pins = 32, pitch = 0.8, marking }: { body?: number; pins?: number; pitch?: number; marking: string[] }) {
  const n = pins / 4;
  return (
    <group>
      <MarkedBody w={body} d={body} h={1.0} z={0.1} marking={marking} />
      <GullLeads count={n} pitch={pitch} side="z" span={body + 1.0} h={0.12} />
      <GullLeads count={n} pitch={pitch} side="x" span={body + 1.0} h={0.12} />
    </group>
  );
}

/** SOIC-8 / SOIC-n: 3.9 mm body, 1.27 mm pitch. */
export function Soic({ pins = 8, marking }: { pins?: number; marking: string[] }) {
  const n = pins / 2;
  const len = n * 1.27 + 0.1;
  return (
    <group>
      <MarkedBody w={len} d={3.9} h={1.5} z={0.15} marking={marking} />
      <GullLeads count={n} pitch={1.27} side="z" span={5.4} h={0.12} />
    </group>
  );
}

/** SOT-223: regulator body with a wide tab on one side. */
export function Sot223({ marking }: { marking: string[] }) {
  return (
    <group>
      <MarkedBody w={6.5} d={3.5} h={1.65} z={0.05} marking={marking} />
      {/* tab */}
      <mesh position={[0, 0.1 * MM, 3.0 * MM]} material={tin()} castShadow>
        <boxGeometry args={[3.0 * MM, 0.25 * MM, 2.2 * MM]} />
      </mesh>
      {/* three leads */}
      {[-2.3, 0, 2.3].map((x) => (
        <mesh key={x} position={[x * MM, 0.1 * MM, -2.9 * MM]} material={tin()}>
          <boxGeometry args={[0.7 * MM, 0.25 * MM, 1.8 * MM]} />
        </mesh>
      ))}
    </group>
  );
}

/** SOT-23 (3 or 5 lead). */
export function Sot23({ leads = 5, marking }: { leads?: 3 | 5; marking: string[] }) {
  const top = leads === 5 ? [-0.95, 0, 0.95] : [-0.95, 0.95];
  const bot = leads === 5 ? [-0.95, 0.95] : [0];
  return (
    <group>
      <MarkedBody w={2.9} d={1.6} h={1.1} z={0.05} marking={marking} />
      {top.map((x) => (
        <mesh key={`t${x}`} position={[x * MM, 0.08 * MM, -1.15 * MM]} material={tin()}>
          <boxGeometry args={[0.4 * MM, 0.15 * MM, 0.8 * MM]} />
        </mesh>
      ))}
      {bot.map((x) => (
        <mesh key={`b${x}`} position={[x * MM, 0.08 * MM, 1.15 * MM]} material={tin()}>
          <boxGeometry args={[0.4 * MM, 0.15 * MM, 0.8 * MM]} />
        </mesh>
      ))}
    </group>
  );
}

/** HC-49/US SMD crystal: stamped steel can with rounded ends on a plastic base. */
export function CrystalHC49({ marking = "16.000" }: { marking?: string }) {
  const can = useMemo(() => {
    const L = 11.4;
    const W = 4.7;
    const s = new THREE.Shape();
    const r = W / 2;
    s.moveTo(-L / 2 + r, -r);
    s.lineTo(L / 2 - r, -r);
    s.absarc(L / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(-L / 2 + r, r);
    s.absarc(-L / 2 + r, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 3.2,
      bevelEnabled: true,
      bevelSize: 0.35,
      bevelThickness: 0.35,
      bevelSegments: 3,
      curveSegments: 24,
    });
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.7, 0);
    g.scale(MM, MM, MM);
    return g;
  }, []);
  const label = useMemo(() => {
    const t = chipMarking(8, 3, [marking], { pxPerMm: 40 });
    return t;
  }, [marking]);
  return (
    <group>
      <mesh position={[0, 0.35 * MM, 0]} material={blackPlastic()}>
        <boxGeometry args={[12.6 * MM, 0.7 * MM, 5.0 * MM]} />
      </mesh>
      <mesh geometry={can} material={steel()} castShadow receiveShadow />
      {/* etched value on the can */}
      <mesh position={[0, 4.62 * MM, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[6 * MM, 2.2 * MM]} />
        <meshStandardMaterial map={label} transparent opacity={0.35} metalness={0.6} roughness={0.5} />
      </mesh>
    </group>
  );
}

/** SMD aluminium electrolytic capacitor: can on a black base, with a polarity stripe. */
export function SmdElectrolytic({ d = 6.3, h = 5.4 }: { d?: number; h?: number }) {
  const r = d / 2;
  const capTop = useMemo(() => {
    // dark polarity half-moon on the top face
    return new THREE.MeshStandardMaterial({ color: "#d5d8dc", metalness: 1, roughness: 0.3 });
  }, []);
  return (
    <group>
      <mesh position={[0, 0.5 * MM, 0]} material={blackPlastic()} castShadow>
        <boxGeometry args={[(d + 0.3) * MM, 1.0 * MM, (d + 0.3) * MM]} />
      </mesh>
      <mesh position={[0, (1.0 + (h - 1.0) / 2) * MM, 0]} material={steel()} castShadow receiveShadow>
        <cylinderGeometry args={[r * MM, r * MM, (h - 1.0) * MM, 40]} />
      </mesh>
      <mesh position={[0, (h + 0.001) * MM, 0]} rotation-x={-Math.PI / 2} material={capTop}>
        <circleGeometry args={[(r - 0.15) * MM, 40]} />
      </mesh>
      {/* negative-side marking */}
      <mesh position={[0, (h + 0.004) * MM, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[(r - 0.15) * MM, 40, Math.PI * 0.62, Math.PI * 0.76]} />
        <meshStandardMaterial color="#121418" roughness={0.6} />
      </mesh>
      {/* pressure-vent cross */}
      {[0, Math.PI / 2].map((a) => (
        <mesh key={a} position={[0, (h + 0.006) * MM, 0]} rotation={[-Math.PI / 2, 0, a]}>
          <planeGeometry args={[r * 1.2 * MM, 0.18 * MM]} />
          <meshStandardMaterial color="#8a8f96" metalness={1} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

/** SMD tactile switch: steel frame with a black plunger. */
export function TactSwitch({
  w = 6,
  d = 3.6,
  h = 2.5,
  round = false,
  capColor,
}: {
  w?: number;
  d?: number;
  h?: number;
  /** Round plunger (6 × 6 mm switches) instead of a small rectangle. */
  round?: boolean;
  capColor?: string;
}) {
  return (
    <group>
      <mesh position={[0, (h / 2) * MM, 0]} material={blackPlastic()} castShadow receiveShadow>
        <boxGeometry args={[w * MM, h * MM, d * MM]} />
      </mesh>
      <mesh position={[0, (h + 0.05) * MM, 0]} material={steel()}>
        <boxGeometry args={[w * MM, 0.1 * MM, d * MM]} />
      </mesh>
      {round ? (
        <mesh position={[0, (h + 0.7) * MM, 0]} castShadow>
          <cylinderGeometry args={[1.75 * MM, 1.75 * MM, 1.4 * MM, 32]} />
          <meshStandardMaterial color={capColor ?? "#1a1b1e"} roughness={0.55} />
        </mesh>
      ) : (
        <mesh position={[0, (h + 0.6) * MM, 0]} material={blackPlastic()} castShadow>
          <boxGeometry args={[3.0 * MM, 1.0 * MM, 1.6 * MM]} />
        </mesh>
      )}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (w / 2 + 0.6) * MM, 0.1 * MM, 0]} material={tin()}>
          <boxGeometry args={[1.2 * MM, 0.2 * MM, 1.0 * MM]} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * 0603 SMD LED: white diffuser body. When lit its emissive goes well above 1,
 * so the bloom pass (threshold > 1) picks up only lit LEDs.
 */
export function SmdLed({ color, lit, intensity = 1 }: { color: string; lit: boolean; intensity?: number }) {
  const body = useMemo(() => new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.55), [color]);
  return (
    <group>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.68 * MM, 0.22 * MM, 0]} material={tin()}>
          <boxGeometry args={[0.3 * MM, 0.44 * MM, 0.82 * MM]} />
        </mesh>
      ))}
      <mesh position={[0, 0.3 * MM, 0]}>
        <boxGeometry args={[1.1 * MM, 0.6 * MM, 0.82 * MM]} />
        <meshStandardMaterial color={lit ? color : body} roughness={0.3} emissive={color} emissiveIntensity={lit ? 9 * intensity : 0} />
      </mesh>
    </group>
  );
}

export type Passive = { x: number; y: number; kind: "r" | "c"; rot?: boolean; size?: "0603" | "0805" };

/**
 * Many 0603/0805 resistors and capacitors as two instanced meshes (bodies)
 * plus one for the tinned end caps. Board-local mm positions.
 */
export function Passives({ items }: { items: Passive[] }) {
  const rRef = useRef<THREE.InstancedMesh>(null);
  const cRef = useRef<THREE.InstancedMesh>(null);
  const eRef = useRef<THREE.InstancedMesh>(null);
  const body = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const rMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#16171a", roughness: 0.6 }), []);
  const cMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#b08a62", roughness: 0.55 }), []);
  const rCount = useMemo(() => items.filter((i) => i.kind === "r").length, [items]);
  const cCount = items.length - rCount;

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const place = (mesh: THREE.InstancedMesh | null, list: Passive[]) => {
      if (!mesh) return;
      list.forEach((p, i) => {
        const big = p.size === "0805";
        const L = big ? 2.0 : 1.6;
        const W = big ? 1.25 : 0.8;
        const H = p.kind === "r" ? 0.45 : 0.8;
        q.setFromAxisAngle(up, p.rot ? Math.PI / 2 : 0);
        m.compose(new THREE.Vector3(p.x * MM, (H / 2) * MM, -p.y * MM), q, new THREE.Vector3((L - 0.6) * MM, H * MM, W * MM));
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    };
    place(rRef.current, items.filter((i) => i.kind === "r"));
    place(cRef.current, items.filter((i) => i.kind === "c"));
    const e = eRef.current;
    if (e) {
      let k = 0;
      for (const p of items) {
        const big = p.size === "0805";
        const L = big ? 2.0 : 1.6;
        const W = big ? 1.25 : 0.8;
        const H = p.kind === "r" ? 0.45 : 0.8;
        for (const s of [-1, 1]) {
          const off = (s * (L - 0.3)) / 2;
          const x = p.rot ? p.x : p.x + off;
          const y = p.rot ? p.y + off : p.y;
          q.setFromAxisAngle(up, p.rot ? Math.PI / 2 : 0);
          m.compose(new THREE.Vector3(x * MM, (H / 2) * MM, -y * MM), q, new THREE.Vector3(0.3 * MM, H * MM, W * MM));
          e.setMatrixAt(k++, m);
        }
      }
      e.instanceMatrix.needsUpdate = true;
      e.computeBoundingSphere();
    }
  }, [items]);

  return (
    <group>
      {rCount > 0 && <instancedMesh ref={rRef} args={[body, rMat, rCount]} castShadow />}
      {cCount > 0 && <instancedMesh ref={cRef} args={[body, cMat, cCount]} castShadow />}
      <instancedMesh ref={eRef} args={[body, tin(), items.length * 2]} />
    </group>
  );
}
