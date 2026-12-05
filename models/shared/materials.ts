import * as THREE from "three";

/**
 * PBR material library shared by every procedural board.
 * Materials are cached so many meshes share one GPU program.
 */
const cache = new Map<string, THREE.Material>();

function cached<T extends THREE.Material>(key: string, make: () => T): T {
  let m = cache.get(key) as T | undefined;
  if (!m) {
    m = make();
    cache.set(key, m);
  }
  return m;
}

/** Glossy solder mask: a clear lacquer over a coloured base. */
export const solderMask = (color: string) =>
  cached(`mask:${color}`, () =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.42,
      metalness: 0,
      clearcoat: 0.7,
      clearcoatRoughness: 0.22,
    }),
  );

/** FR-4 board edge (the fibreglass core seen on the side). */
export const fr4Edge = () =>
  cached("fr4", () => new THREE.MeshStandardMaterial({ color: "#c9b98a", roughness: 0.8 }));

/** Brushed / stamped steel, e.g. USB shells, RJ45 cage. */
export const steel = () =>
  cached("steel", () =>
    new THREE.MeshStandardMaterial({ color: "#c9ccd1", metalness: 1, roughness: 0.32 }),
  );

/** Nickel-plated heat spreader (BCM2711 lid). */
export const nickel = () =>
  cached("nickel", () =>
    new THREE.MeshStandardMaterial({ color: "#b8bcc2", metalness: 1, roughness: 0.18 }),
  );

/** Gold-plated pins and pads. */
export const gold = () =>
  cached("gold", () =>
    new THREE.MeshStandardMaterial({ color: "#e3b55a", metalness: 1, roughness: 0.25 }),
  );

/** Black epoxy chip package. */
export const epoxy = () =>
  cached("epoxy", () =>
    new THREE.MeshStandardMaterial({ color: "#16171a", roughness: 0.55, metalness: 0 }),
  );

/** Black moulded connector plastic (headers, barrel jack). */
export const blackPlastic = () =>
  cached("blackPlastic", () =>
    new THREE.MeshStandardMaterial({ color: "#121316", roughness: 0.7 }),
  );

/** Light plastic inserts, e.g. USB-A tongues. */
export const whitePlastic = () =>
  cached("whitePlastic", () =>
    new THREE.MeshStandardMaterial({ color: "#e8e6e1", roughness: 0.6 }),
  );

/** Shiny tin solder with a slightly wet look. */
export const tin = () =>
  cached("tin", () =>
    new THREE.MeshPhysicalMaterial({
      color: "#d9dce0",
      metalness: 1,
      roughness: 0.12,
      clearcoat: 0.4,
      clearcoatRoughness: 0.1,
    }),
  );
