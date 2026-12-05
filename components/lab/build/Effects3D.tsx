"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MM } from "@/models/shared/units";
import { solderLive } from "./SolderLayer";

/** Decorative meshes never catch clicks meant for the pads below them. */
const noRay = () => null;

const _ray = new THREE.Raycaster();
const _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/**
 * Procedural soldering iron: conical tip, steel barrel, navy grip with a
 * copper ring. The tip sits at the group origin; the body leans back towards
 * the camera. It follows the pointer over the board, touches down on the pad
 * being heated, and its tip glows while hot.
 */
export function SolderingIron() {
  const group = useRef<THREE.Group>(null);
  const tipMat = useRef<THREE.MeshStandardMaterial>(null);
  const light = useRef<THREE.PointLight>(null);
  const { camera, pointer } = useThree();
  const target = useMemo(() => new THREE.Vector3(0, 2, 0), []);
  const hit = useMemo(() => new THREE.Vector3(), []);

  // lean: body axis points up, back towards the viewer, and a little right
  const lean = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.45, 0.78, 0.44).normalize()),
    [],
  );

  const parts = useMemo(() => {
    const steel = new THREE.MeshStandardMaterial({ color: "#c7ccd3", metalness: 1, roughness: 0.28 });
    const grip = new THREE.MeshStandardMaterial({ color: "#133363", roughness: 0.75 });
    const ring = new THREE.MeshStandardMaterial({ color: "#C47A45", metalness: 0.9, roughness: 0.3 });
    const cable = new THREE.MeshStandardMaterial({ color: "#1a1d22", roughness: 0.8 });
    const at = (len: number, y: number) => (g: THREE.BufferGeometry) => g.translate(0, (y + len / 2) * MM, 0);
    return [
      { g: at(28, 6)(new THREE.CylinderGeometry(1.25 * MM, 1.5 * MM, 28 * MM, 24)), m: steel },
      { g: at(3, 34)(new THREE.CylinderGeometry(2.6 * MM, 2.6 * MM, 3 * MM, 24)), m: ring },
      { g: at(52, 37)(new THREE.CylinderGeometry(4.6 * MM, 3.8 * MM, 52 * MM, 32)), m: grip },
      { g: at(6, 89)(new THREE.CylinderGeometry(1.6 * MM, 3.0 * MM, 6 * MM, 20)), m: cable },
    ];
  }, []);
  const tipGeo = useMemo(() => new THREE.ConeGeometry(1.25 * MM, 6 * MM, 24).rotateX(Math.PI).translate(0, 3 * MM, 0), []);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const heat = solderLive.heat;
    if (heat) target.copy(heat.pos);
    else if (solderLive.hover) target.copy(solderLive.hover).add(new THREE.Vector3(0, 0.25, 0));
    else {
      _ray.setFromCamera(pointer, camera);
      _plane.constant = -solderLive.surfaceY;
      if (_ray.ray.intersectPlane(_plane, hit)) target.copy(hit).add(new THREE.Vector3(0, 0.45, 0));
    }
    const k = 1 - Math.exp(-dt * (heat ? 30 : 16));
    g.position.lerp(target, k);
    const glow = heat ? 2 + heat.progress * 4 : 0.25;
    if (tipMat.current) tipMat.current.emissiveIntensity = THREE.MathUtils.lerp(tipMat.current.emissiveIntensity, glow, k);
    if (light.current) light.current.intensity = heat ? 0.6 + heat.progress : 0;
  });

  return (
    <group ref={group} quaternion={lean}>
      <mesh geometry={tipGeo} raycast={noRay}>
        <meshStandardMaterial ref={tipMat} color="#8a8f96" metalness={1} roughness={0.35} emissive="#ff6a1a" emissiveIntensity={0.25} />
      </mesh>
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.g} material={p.m} raycast={noRay} />
      ))}
      <pointLight ref={light} color="#ff8a3a" distance={1.5} decay={2} intensity={0} position={[0, 0.05, 0]} />
    </group>
  );
}

/* ------------------------------------------------------------------ */

const SMOKE_N = 90;

/** Particle pool for the smoke. Plain class, so the per-frame mutation lives outside React. */
class SmokeSim {
  g = new THREE.BufferGeometry();
  pos = new Float32Array(SMOKE_N * 3);
  life = new Float32Array(SMOKE_N).fill(1);
  vel = new Float32Array(SMOKE_N * 3);
  next = 0;
  acc = 0;
  constructor() {
    const seed = new Float32Array(SMOKE_N);
    for (let i = 0; i < SMOKE_N; i++) seed[i] = Math.random();
    this.g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.g.setAttribute("aLife", new THREE.BufferAttribute(this.life, 1));
    this.g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  }
  emit(p: THREE.Vector3) {
    const i = this.next;
    this.next = (i + 1) % SMOKE_N;
    this.pos.set([p.x + (Math.random() - 0.5) * 0.06, p.y + 0.05, p.z + (Math.random() - 0.5) * 0.06], i * 3);
    this.vel.set([(Math.random() - 0.5) * 0.12, 0.9 + Math.random() * 0.5, (Math.random() - 0.5) * 0.12], i * 3);
    this.life[i] = 0;
  }
  step(frameDt: number) {
    const dt = Math.min(frameDt, 1 / 30);
    const heat = solderLive.heat;
    if (heat) {
      this.acc += dt * 28;
      while (this.acc > 1) {
        this.emit(heat.pos);
        this.acc -= 1;
      }
    }
    while (solderLive.puffs.length) {
      const p = solderLive.puffs.pop()!;
      for (let k = 0; k < 8; k++) this.emit(p);
    }
    for (let i = 0; i < SMOKE_N; i++) {
      if (this.life[i] >= 1) continue;
      this.life[i] = Math.min(1, this.life[i] + dt / 1.5);
      const drift = Math.sin((this.life[i] + i) * 6) * 0.04;
      this.pos[i * 3] += (this.vel[i * 3] + drift) * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt * (1 - this.life[i] * 0.6);
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    }
    this.g.attributes.position.needsUpdate = true;
    this.g.attributes.aLife.needsUpdate = true;
  }
}

const smokeMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uScale: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aLife; attribute float aSeed;
      uniform float uScale; varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float s = mix(0.12, 0.55, aLife) * (0.8 + 0.4 * aSeed);
        gl_PointSize = aLife >= 1.0 ? 0.0 : s * uScale / -mv.z;
        vA = smoothstep(0.0, 0.12, aLife) * (1.0 - aLife);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.2, d) * vA * 0.32;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(0.93, 0.94, 0.96), a);
      }`,
  });

function setScale(mat: THREE.ShaderMaterial, height: number, fov: number) {
  mat.uniforms.uScale.value = height / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
}

/** Soft smoke puffs rising from the hot joint (points with a tiny shader). */
export function Smoke() {
  const { size, camera } = useThree();
  const sim = useMemo(() => new SmokeSim(), []);
  const mat = useMemo(() => smokeMaterial(), []);
  useEffect(
    () => () => {
      sim.g.dispose();
      mat.dispose();
    },
    [sim, mat],
  );
  useFrame((_, dt) => {
    setScale(mat, size.height, (camera as THREE.PerspectiveCamera).fov);
    sim.step(dt);
  });
  return <points geometry={sim.g} material={mat} frustumCulled={false} renderOrder={20} raycast={noRay} />;
}

/* ------------------------------------------------------------------ */

const CONFETTI_N = 170;
const CONFETTI_COLORS = ["#C47A45", "#0A1D37", "#F3E3D6", "#133363", "#E3A77A"];

/** Confetti physics: a burst up, gravity, air drag, spin, then a fade. */
class ConfettiSim {
  p = new Float32Array(CONFETTI_N * 3);
  v = new Float32Array(CONFETTI_N * 3);
  r = new Float32Array(CONFETTI_N * 3);
  w = new Float32Array(CONFETTI_N * 3);
  t = -1;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private s = new THREE.Vector3();
  private x = new THREE.Vector3();
  burst(o: [number, number, number]) {
    for (let i = 0; i < CONFETTI_N; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.2 + Math.random() * 2.6;
      this.p.set(o, i * 3);
      this.v.set([Math.cos(a) * sp, 4 + Math.random() * 4, Math.sin(a) * sp], i * 3);
      this.r.set([Math.random() * 6, Math.random() * 6, Math.random() * 6], i * 3);
      this.w.set([(Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14], i * 3);
    }
    this.t = 0;
  }
  step(frameDt: number, mesh: THREE.InstancedMesh) {
    if (this.t < 0) return;
    // a long frame (e.g. shadows recomputing) must not skip the whole burst
    const dt = Math.min(frameDt, 1 / 30);
    this.t += dt;
    const life = 2.6;
    const fade = this.t > life - 0.5 ? Math.max(0, (life - this.t) / 0.5) : 1;
    for (let i = 0; i < CONFETTI_N; i++) {
      const j = i * 3;
      this.v[j + 1] -= 9.5 * dt;
      // air drag makes it flutter down
      this.v[j] *= 1 - 1.6 * dt;
      this.v[j + 1] *= 1 - 1.2 * dt;
      this.v[j + 2] *= 1 - 1.6 * dt;
      for (let k = 0; k < 3; k++) {
        this.p[j + k] += this.v[j + k] * dt;
        this.r[j + k] += this.w[j + k] * dt;
      }
      this.q.setFromEuler(this.e.set(this.r[j], this.r[j + 1], this.r[j + 2]));
      this.m.compose(this.x.set(this.p[j], this.p[j + 1], this.p[j + 2]), this.q, this.s.setScalar(fade));
      mesh.setMatrixAt(i, this.m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = this.t <= life;
    if (this.t > life) this.t = -1;
  }
}

/** A short copper-and-navy confetti burst when the board powers on. */
export function Confetti({ tick, origin }: { tick: number; origin: [number, number, number] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const sim = useMemo(() => new ConfettiSim(), []);
  const geo = useMemo(() => new THREE.PlaneGeometry(2.4 * MM, 1.3 * MM), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5, metalness: 0.2 }), []);

  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const c = new THREE.Color();
    for (let i = 0; i < CONFETTI_N; i++) m.setColorAt(i, c.set(CONFETTI_COLORS[i % CONFETTI_COLORS.length]));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!tick || reduced) return;
    sim.burst(origin);
  }, [tick, origin, sim]);

  useFrame((_, dt) => {
    if (ref.current) sim.step(dt, ref.current);
  });

  return <instancedMesh ref={ref} args={[geo, mat, CONFETTI_N]} frustumCulled={false} visible={false} raycast={noRay} />;
}
