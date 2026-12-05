"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { ThreeEvent } from "@react-three/fiber";
import { AssemblyGroup, useAssembly } from "./assembly";

/**
 * Optional pointer handlers for named parts. Models wrap each part in <Part>.
 * Without a provider (landing page, hero) parts are inert, so no raycasting cost.
 */
export type PartHandlers = {
  onOver?: (id: string, e: ThreeEvent<PointerEvent>) => void;
  onOut?: (id: string, e: ThreeEvent<PointerEvent>) => void;
  onClick?: (id: string, e: ThreeEvent<MouseEvent>) => void;
  onDouble?: (id: string, e: ThreeEvent<MouseEvent>) => void;
};

const Ctx = createContext<PartHandlers | null>(null);
export const PartInteractionProvider = Ctx.Provider;

export function Part({ id, children }: { id: string; children: ReactNode }) {
  const assembly = useAssembly();
  const inner = <PartHandlersGroup id={id}>{children}</PartHandlersGroup>;
  return assembly ? <AssemblyGroup id={id}>{inner}</AssemblyGroup> : inner;
}

function PartHandlersGroup({ id, children }: { id: string; children: ReactNode }) {
  const h = useContext(Ctx);
  if (!h) return <group>{children}</group>;
  return (
    <group
      name={id}
      onPointerOver={(e) => {
        e.stopPropagation();
        h.onOver?.(id, e);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        h.onOut?.(id, e);
      }}
      onClick={(e) => {
        e.stopPropagation();
        h.onClick?.(id, e);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        h.onDouble?.(id, e);
      }}
    >
      {children}
    </group>
  );
}
