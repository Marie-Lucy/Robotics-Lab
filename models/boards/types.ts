import type { ReactNode } from "react";

/** Props every procedural board model accepts. */
export type BoardModelProps = React.ComponentProps<"group"> & {
  /** Show the white silkscreen ink. */
  silkscreen?: boolean;
  /** Power LED on. */
  powered?: boolean;
  /** The user LED (Uno L, Pico GP25, Pi ACT...). */
  userLed?: boolean;
  /** Rendered in board-local space, top face at y = 0. */
  children?: ReactNode;
};
