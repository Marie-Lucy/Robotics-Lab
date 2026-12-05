"use client";

import type { PlacedPart } from "@/sim/parts";
import { LED_MODEL } from "@/sim/parts";
import type { PartResult } from "@/sim/simulate";
import { Led } from "@/models/wire/Led";
import { Resistor } from "@/models/wire/Resistor";
import { Diode } from "@/models/wire/Diode";
import { Pushbutton } from "@/models/wire/Pushbutton";
import { Potentiometer } from "@/models/wire/Potentiometer";
import { Photoresistor } from "@/models/wire/Photoresistor";
import { Transistor } from "@/models/wire/Transistor";
import { Ultrasonic } from "@/models/wire/Ultrasonic";
import { DcMotor } from "@/models/wire/DcMotor";
import { Servo } from "@/models/wire/Servo";
import { reachFor } from "./layout";

/** The right procedural model for a placed part, driven by its simulation result. */
export function PartModel({ part, result, pressed }: { part: PlacedPart; result?: PartResult; pressed?: boolean }) {
  const p = part.props;
  switch (part.type) {
    case "led":
      return <Led color={LED_MODEL[p.color ?? "red"].hex} brightness={result?.brightness ?? 0} />;
    case "resistor":
      return <Resistor ohms={p.ohms ?? 220} />;
    case "diode":
      return <Diode />;
    case "button":
      return <Pushbutton pressed={pressed} />;
    case "pot":
      return <Potentiometer pos={p.pos ?? 0.5} />;
    case "ldr":
      return <Photoresistor />;
    case "transistor":
      return <Transistor />;
    case "hcsr04":
      return <Ultrasonic />;
    case "motor":
      return <DcMotor speed={result?.speed ?? 0} reach={reachFor(part)} />;
    case "servo":
      return <Servo angle={result?.angle ?? 90} active={result?.angle !== undefined} reach={reachFor(part)} />;
  }
}
