/**
 * Connects a running sketch to the breadboard simulator: digitalRead,
 * analogRead and pulseIn ask the circuit what the pin really sees.
 */
import type { PinReading, SketchIO } from "./arduino/interpreter";
import type { PlacedPart } from "./parts";
import { simulate, type SimResult, type Wire } from "./simulate";
import { UNO, type PinCtl } from "./uno";
import type { Controller } from "./controller";

export type Circuit = { parts: PlacedPart[]; wires: Wire[]; powered: boolean; pressed: string[] };

export function circuitIO(get: () => Circuit, controller: Controller = UNO): SketchIO & { solve: (pins: Record<string, PinCtl>) => SimResult } {
  let last: { c: Circuit; pins: Record<string, PinCtl>; res: SimResult } | null = null;
  const solve = (pins: Record<string, PinCtl>) => {
    const c = get();
    if (last && last.pins === pins && last.c.parts === c.parts && last.c.wires === c.wires && last.c.powered === c.powered && last.c.pressed === c.pressed)
      return last.res;
    const res = simulate({ ...c, pins, controller });
    last = { c, pins, res };
    return res;
  };
  return {
    solve,
    read(pin, pins): PinReading {
      const r = solve(pins).pins[pin];
      return r ? { digital: r.digital, analog: r.analog } : { digital: "floating" };
    },
    echo(pin, pins) {
      const res = solve(pins);
      for (const p of Object.values(res.parts)) if (p.echo && p.echo.pin === pin) return { trig: p.echo.trig, micros: p.echo.micros };
      return null;
    },
  };
}
