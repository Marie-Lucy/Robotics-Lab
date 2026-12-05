"use client";

import { useMemo } from "react";
import { roundedRectShape, at, type Hole } from "../shared/pcb";
import { MM } from "../shared/units";
import { BoardPcb } from "../shared/BoardPcb";
import { boardTextures, silkKit, type Art } from "../shared/artwork";
import { PinHeader } from "../shared/PinHeader";
import { Part } from "../shared/interaction";
import { At, FACE } from "../shared/Part";
import { UsbMicro } from "../components/Connectors";
import { ShieldCan } from "../components/Modules";
import { Passives, Qfn, SmdLed, Sot223, TactSwitch, type Passive } from "../components/SmdParts";
import { ESP8266 } from "@/data/boards";
import type { BoardModelProps } from "./types";

/**
 * NodeMCU DevKit V1.0 with an ESP-12E module, procedural. Layout follows the
 * official board photo (module and antenna at one end, USB flanked by RST and
 * FLASH at the other). Outline and part positions are estimates (VERIFY.md).
 */

const W = ESP8266.size.w;
const H = ESP8266.size.h;
export const NODEMCU_MASK = "#1b1c1f";
const HOLES: Hole[] = [
  { x: 2.5, y: 2.5, d: 3.0 },
  { x: 46.5, y: 2.5, d: 3.0 },
  { x: 2.5, y: 23.5, d: 3.0 },
  { x: 46.5, y: 23.5, d: 3.0 },
];
const TOPY = 24.43;
const BOTY = 1.57;
const ROW_CX = (42.28 + 6.72) / 2;
/** ESP-12E: 24 × 16 mm module PCB. */
const MOD = { x0: 24.6, y0: 5.0, w: 24, d: 16, t: 0.8 };

const P = {
  usb: { x: 1.9, y: 13.0 },
  rst: { x: 4.8, y: 6.4 },
  flash: { x: 4.8, y: 19.6 },
  bridge: { x: 12.4, y: 13.0 },
  reg: { x: 19.6, y: 16.4 },
  tantA: { x: 19.6, y: 9.6 },
  ledBoard: { x: 9.8, y: 6.0 },
};

const PASSIVES: Passive[] = [
  { x: 9.8, y: 8.0, kind: "r" },
  { x: 15.8, y: 9.4, kind: "c", rot: true },
  { x: 15.8, y: 16.6, kind: "c", rot: true },
  { x: 9.2, y: 18.2, kind: "r" },
  { x: 9.2, y: 20.0, kind: "r" },
  { x: 22.8, y: 9.6, kind: "c", rot: true },
  { x: 22.8, y: 17.0, kind: "r", rot: true },
];

const top = ESP8266.pins.filter((p) => p.y > 13);
const bot = ESP8266.pins.filter((p) => p.y < 13);

function traces(a: Art) {
  a.ctx.strokeStyle = "rgba(200,210,220,0.10)";
  top.forEach((p, i) => a.line([[p.x, p.y - 1], [p.x, 22.0 - (i % 3) * 0.4]], 0.22));
  bot.forEach((p, i) => a.line([[p.x, p.y + 1], [p.x, 4.0 + (i % 3) * 0.4]], 0.22));
  for (const dy of [-0.5, 0.5]) a.line([[4.6, 13 + dy], [9.8, 13 + dy]], 0.25);
}

function metal(a: Art) {
  silkKit.thtPads(a, ESP8266.pins, 0.8);
  for (const h of HOLES) a.ring(h.x, h.y, 1.5, 2.3);
}

function silk(a: Art) {
  silkKit.rowLabels(a, top, -1, 0.8, 1.4);
  silkKit.rowLabels(a, bot, 1, 0.8, 1.4);
  a.text("RST", P.rst.x, P.rst.y - 2.4, 0.8, { weight: 700 });
  a.text("FLASH", P.flash.x, P.flash.y + 2.4, 0.8, { weight: 700 });
  a.rect(P.bridge.x, P.bridge.y, 6.0, 6.0, 0.12);
}

function moduleMetal(a: Art) {
  // exposed gold meander antenna at the far end
  const x0 = 17.6;
  const pts: [number, number][] = [[x0, 1.8]];
  for (let i = 0; i < 6; i++) {
    const y = 1.8 + i * 2.4;
    pts.push([x0, y], [22.8, y], [22.8, y + 1.2], [x0 + 0.8, y + 1.2]);
  }
  a.line(pts, 0.5);
  // castellated pads on both long sides and the short side
  for (let i = 0; i < 8; i++) {
    a.fillRect(0.6, 2.0 + i * 2.0, 1.2, 1.0);
    a.fillRect(1.6 + i * 2.0, 0.5, 1.0, 1.0);
    a.fillRect(1.6 + i * 2.0, 15.5, 1.0, 1.0);
  }
}

function moduleTextures() {
  return boardTextures({ key: "esp12e", w: MOD.w, h: MOD.d, mask: "#14171c", S: 30, metal: moduleMetal, mottle: 0.5 });
}

export function nodemcuTextures() {
  return boardTextures({ key: "nodemcu", w: W, h: H, mask: NODEMCU_MASK, S: 24, traces, metal, silk, metalColor: "#d6d8dc", mottle: 0.6 });
}

export function NodeMcuEsp8266({ silkscreen = true, powered = true, userLed = false, children, ...group }: BoardModelProps) {
  const shape = useMemo(() => roundedRectShape(W, H, 1.2, HOLES), []);
  const modShape = useMemo(() => roundedRectShape(MOD.w, MOD.d, 0.3), []);
  const tex = useMemo(() => nodemcuTextures(), []);
  const modTex = useMemo(() => moduleTextures(), []);
  return (
    <group {...group}>
      <group position={[(-W / 2) * MM, 0, (H / 2) * MM]}>
        <BoardPcb shape={shape} textures={tex} silkscreen={silkscreen} mask={NODEMCU_MASK} />

        <group position={at(MOD.x0, MOD.y0, MOD.t)}>
          <Part id="module">
            <BoardPcb shape={modShape} textures={modTex} silkscreen mask="#14171c" thickness={MOD.t} />
            <At x={8.6} y={MOD.d / 2}>
              <ShieldCan w={15} d={12.2} h={2.4} lines={["ESP8266MOD", "", "ISM 2.4GHz", "802.11b/g/n"]} />
            </At>
          </Part>
          <Part id="led">
            <At x={17.0} y={14.6}>
              <SmdLed color="#3a7bff" lit={powered && userLed} />
            </At>
          </Part>
        </group>

        <Part id="usb">
          <At x={P.usb.x} y={P.usb.y} r={FACE.left}>
            <UsbMicro />
          </At>
        </Part>
        <Part id="rst">
          <At x={P.rst.x} y={P.rst.y}>
            <TactSwitch w={4.2} d={3.2} h={1.6} />
          </At>
        </Part>
        <Part id="flash-btn">
          <At x={P.flash.x} y={P.flash.y}>
            <TactSwitch w={4.2} d={3.2} h={1.6} />
          </At>
        </Part>
        <Part id="usb-serial">
          <At x={P.bridge.x} y={P.bridge.y}>
            <Qfn size={5} marking={["CP2102"]} />
          </At>
        </Part>
        <Part id="reg">
          <At x={P.reg.x} y={P.reg.y} r={Math.PI}>
            <Sot223 marking={["1117"]} />
          </At>
          {/* orange tantalum capacitors */}
          <mesh position={at(P.tantA.x, P.tantA.y, 0.8)} castShadow>
            <boxGeometry args={[3.4 * MM, 1.6 * MM, 1.8 * MM]} />
            <meshStandardMaterial color="#d98a1c" roughness={0.5} />
          </mesh>
        </Part>
        <Part id="led">
          <At x={P.ledBoard.x} y={P.ledBoard.y}>
            <SmdLed color="#3a7bff" lit={false} />
          </At>
        </Part>
        <Passives items={PASSIVES} />
        <Part id="headers">
          <PinHeader kind="male" cols={15} mount="bottom" position={at(ROW_CX, TOPY)} />
          <PinHeader kind="male" cols={15} mount="bottom" position={at(ROW_CX, BOTY)} />
        </Part>
        {children}
      </group>
    </group>
  );
}
