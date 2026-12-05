"use client";

import { useMemo } from "react";
import { roundedRectShape, at, type Hole } from "../shared/pcb";
import { MM } from "../shared/units";
import { BoardPcb } from "../shared/BoardPcb";
import { boardTextures, type Art } from "../shared/artwork";
import { PinHeader } from "../shared/PinHeader";
import { Part } from "../shared/interaction";
import { At } from "../shared/Part";
import { UsbB } from "../components/UsbB";
import { BarrelJack } from "../components/BarrelJack";
import { SmdCrystal } from "../components/Modules";
import { CrystalHC49, Passives, Qfn, SmdElectrolytic, SmdLed, Sot223, Sot23, TactSwitch, Tqfp, type Passive } from "../components/SmdParts";
import { UNO_JACK, UNO_USB } from "./unoLayout";
import { UNO_MASK } from "./unoArtwork";
import { MEGA } from "@/data/boards";
import type { BoardModelProps } from "./types";

/**
 * Arduino Mega 2560 R3, procedural. Header pads and the six mounting holes come
 * from a KiCad Mega shield footprint (see data/specs/mega.ts). The USB and power
 * jack sit where they do on the Uno (shield compatible). Everything else is an
 * estimate listed in VERIFY.md. The ATmega2560 sits at 45°, as on the real board.
 */

const W = MEGA.size.w;
const H = MEGA.size.h;
const HOLES: Hole[] = [
  { x: 13.97, y: 2.54, d: 3.2 },
  { x: 15.24, y: 50.8, d: 3.2 },
  { x: 66.04, y: 7.62, d: 3.2 },
  { x: 66.04, y: 35.56, d: 3.2 },
  { x: 90.17, y: 50.8, d: 3.2 },
  { x: 96.52, y: 2.54, d: 3.2 },
];
export const MEGA_HEADER_TOP = 8.5;

const HDR = {
  power: { x0: 27.94, x1: 45.72, y: 2.54, n: 8 },
  analogA: { x0: 50.8, x1: 68.58, y: 2.54, n: 8 },
  analogB: { x0: 73.66, x1: 91.44, y: 2.54, n: 8 },
  topA: { x0: 18.796, x1: 41.656, y: 50.8, n: 10 },
  topB: { x0: 45.72, x1: 63.5, y: 50.8, n: 8 },
  topC: { x0: 68.58, x1: 86.36, y: 50.8, n: 8 },
};
const DOUBLE = { x: 95.25, y0: 7.62, y1: 50.8 };

const P = {
  mcu: { x: 50.5, y: 24.0 },
  usbChip: { x: 19.5, y: 37.6 },
  crystal: { x: 17.5, y: 27.5 },
  crystal2: { x: 37.5, y: 31.5 },
  reg5: { x: 17.5, y: 8.2 },
  reg33: { x: 25.0, y: 9.5 },
  capA: { x: 15.2, y: 17.2 },
  capB: { x: 22.2, y: 17.2 },
  reset: { x: 6.0, y: 49.0 },
  icsp: { x: 64.897, y: 27.94 },
  icspUsb: { x: 19.0, y: 45.5 },
  ledL: { x: 27.6, y: 41.4 },
  ledTx: { x: 27.6, y: 38.4 },
  ledRx: { x: 27.6, y: 35.6 },
  ledOn: { x: 80.0, y: 38.0 },
};

const PASSIVES: Passive[] = [
  { x: 14.6, y: 36.4, kind: "c", rot: true },
  { x: 14.6, y: 39.4, kind: "c", rot: true },
  { x: 23.6, y: 35.2, kind: "r" },
  { x: 23.6, y: 37.0, kind: "r" },
  { x: 30.2, y: 41.4, kind: "r" },
  { x: 30.2, y: 38.4, kind: "r" },
  { x: 30.2, y: 35.6, kind: "r" },
  { x: 82.6, y: 38.0, kind: "r" },
  { x: 25.0, y: 13.0, kind: "c", size: "0805" },
  { x: 28.2, y: 13.0, kind: "c", size: "0805" },
  { x: 40.2, y: 28.6, kind: "c" },
  { x: 40.2, y: 34.4, kind: "c" },
  { x: 60.0, y: 15.0, kind: "c", rot: true },
  { x: 62.0, y: 15.0, kind: "c", rot: true },
  { x: 41.0, y: 16.0, kind: "c" },
  { x: 58.0, y: 33.5, kind: "r" },
  { x: 9.8, y: 47.2, kind: "r", rot: true },
  { x: 11.6, y: 47.2, kind: "c", rot: true },
];

function traces(a: Art) {
  a.ctx.strokeStyle = "rgba(160,235,240,0.15)";
  // fan-out from the rotated chip to the analog headers and the double header
  for (let i = 0; i < 16; i++) {
    const x = i < 8 ? 50.8 + i * 2.54 : 73.66 + (i - 8) * 2.54;
    a.line([[44 + i * 0.7, 15.5 - i * 0.2], [44 + i * 0.7, 9.5], [x, 6.2], [x, 2.54]], 0.25);
  }
  for (let k = 0; k < 16; k++) {
    const y = 48.26 - k * 2.54;
    a.line([[58 + k * 0.3, 26 + k * 0.4], [88.6, 26 + k * 0.4 + (y - 26) * 0.2], [92.6, y]], 0.22);
  }
  for (let i = 0; i < 8; i++) a.line([[48 + i * 0.6, 32.6], [48 + i * 0.6, 40.0], [68.58 + i * 2.54, 46.0], [68.58 + i * 2.54, 50.8]], 0.25);
  for (const dy of [-0.5, 0.5]) a.line([[UNO_USB.x + UNO_USB.len / 2, UNO_USB.y + dy], [14, UNO_USB.y + dy], [16.4, 37.6 + dy]], 0.3);
  a.ctx.fillStyle = "rgba(170,240,245,0.22)";
  for (const [x, y] of [[9.2, 14.4], [12.4, 22.4], [34.6, 30.5], [56.4, 36.4], [70, 20], [78, 30], [86, 16], [44.4, 40.6], [7.2, 26.2]] as [number, number][]) a.dot(x, y, 0.38);
}

function silk(a: Art) {
  // header frames
  for (const h of Object.values(HDR)) a.rect((h.x0 + h.x1) / 2, h.y, h.n * 2.54 + 0.5, 3.04, 0.15);
  a.rect(DOUBLE.x, (DOUBLE.y0 + DOUBLE.y1) / 2, 5.6, 18 * 2.54 + 0.5, 0.15);
  // pin labels, read bottom-to-top like the real board
  for (const p of MEGA.pins) {
    if (!p.silk) continue;
    if (p.x > 92) continue;
    if (p.y > 26) a.text(p.silk, p.x, 48.6, 1.0, { rot: Math.PI / 2, align: "right" });
    else a.text(p.silk, p.x, 4.4, 1.0, { rot: Math.PI / 2, align: "left" });
  }
  // double-header numbers either side
  for (const p of MEGA.pins) {
    if (p.x < 92 || !/^D\d+$/.test(p.id)) continue;
    const n = p.id.slice(1);
    if (p.x < 95) a.text(n, 91.6, p.y, 1.0, { align: "right" });
    else a.text(n, 98.6, p.y, 1.0, { align: "left" });
  }
  a.text("5V", 95.25, 53.0 - 0.3, 0.9, { weight: 700 });
  a.text("GND", 95.25, 5.2, 0.9, { weight: 700 });
  // captions
  a.text("PWM", 46.5, 42.8, 1.2, { weight: 700 });
  a.text("COMMUNICATION", 77.5, 42.8, 1.2, { weight: 700 });
  a.text("DIGITAL", 87.2, 29.2, 1.3, { weight: 700, rot: Math.PI / 2 });
  a.text("POWER", 38.1, 10.4, 1.2, { weight: 700 });
  a.text("ANALOG IN", 71.1, 10.4, 1.2, { weight: 700 });
  a.line([[29.9, 9.0], [46.3, 9.0]], 0.15);
  a.line([[50.2, 9.0], [92.0, 9.0]], 0.15);
  // parts
  a.text("L", P.ledL.x - 2.0, P.ledL.y, 1.1, { weight: 700 });
  a.text("TX", P.ledTx.x - 2.3, P.ledTx.y, 1.0, { weight: 700 });
  a.text("RX", P.ledRx.x - 2.3, P.ledRx.y, 1.0, { weight: 700 });
  a.text("ON", P.ledOn.x - 2.4, P.ledOn.y, 1.1, { weight: 700 });
  a.text("RESET", P.reset.x, P.reset.y - 2.7, 1.0, { weight: 700 });
  a.text("ICSP", P.icsp.x - 3.0, P.icsp.y, 1.0, { rot: Math.PI / 2, weight: 700 });
  a.rect(P.icsp.x, P.icsp.y, 5.4, 7.9, 0.15);
  a.rect(P.icspUsb.x, P.icspUsb.y, 7.9, 5.4, 0.15);
  for (const c of [P.capA, P.capB]) a.circle(c.x, c.y, 3.6, 0.15);
  // rotated outline for the main chip
  const c = P.mcu;
  const r = 9.2;
  a.poly(
    [0, 1, 2, 3].map((k): [number, number] => [c.x + r * Math.cos((k * Math.PI) / 2), c.y + r * Math.sin((k * Math.PI) / 2)]),
    false,
  );
  a.dot(c.x - 6.6, c.y, 0.4);
  // product text (plain lettering, no logo)
  a.ctx.lineWidth = 0.3 * a.S;
  a.ctx.beginPath();
  a.ctx.roundRect(a.px(68.0), a.py(34.2), 19 * a.S, 6.4 * a.S, 1.2 * a.S);
  a.ctx.stroke();
  a.text("MEGA 2560", 77.5, 31.0, 3.2, { weight: 800 });
  a.text("ARDUINO", 77.5, 26.0, 1.9, { weight: 800 });
}

export function megaTextures() {
  return boardTextures({ key: "mega", w: W, h: H, mask: UNO_MASK, S: 20, traces, silk });
}

export function ArduinoMega({ silkscreen = true, powered = true, userLed = false, children, ...group }: BoardModelProps) {
  const shape = useMemo(() => roundedRectShape(W, H, 0.6, HOLES), []);
  const tex = useMemo(() => megaTextures(), []);
  const hdr = (h: (typeof HDR)[keyof typeof HDR]) => at((h.x0 + h.x1) / 2, h.y);

  return (
    <group {...group}>
      <group position={[(-W / 2) * MM, 0, (H / 2) * MM]}>
        <BoardPcb shape={shape} textures={tex} silkscreen={silkscreen} mask={UNO_MASK} />

        <Part id="usb">
          <At x={UNO_USB.x} y={UNO_USB.y}>
            <UsbB len={UNO_USB.len} width={UNO_USB.width} height={UNO_USB.height} />
          </At>
        </Part>
        <Part id="jack">
          <At x={UNO_JACK.x} y={UNO_JACK.y}>
            <BarrelJack len={UNO_JACK.len} width={UNO_JACK.width} height={UNO_JACK.height} />
          </At>
        </Part>
        <Part id="mcu">
          <At x={P.mcu.x} y={P.mcu.y} r={Math.PI / 4}>
            <Tqfp body={14} pins={100} pitch={0.5} marking={["ATMEGA2560", "16AU"]} />
          </At>
        </Part>
        <Part id="usb-serial">
          <At x={P.usbChip.x} y={P.usbChip.y}>
            <Qfn size={5} marking={["MEGA16U2"]} />
          </At>
        </Part>
        <Part id="crystal">
          <At x={P.crystal.x} y={P.crystal.y}>
            <CrystalHC49 marking="16.000" />
          </At>
          <At x={P.crystal2.x} y={P.crystal2.y}>
            <SmdCrystal />
          </At>
        </Part>
        <Part id="reg5">
          <At x={P.reg5.x} y={P.reg5.y}>
            <Sot223 marking={[""]} />
          </At>
          <At x={P.reg33.x} y={P.reg33.y}>
            <Sot23 leads={5} marking={[""]} />
          </At>
        </Part>
        <Part id="caps">
          <At x={P.capA.x} y={P.capA.y}>
            <SmdElectrolytic />
          </At>
          <At x={P.capB.x} y={P.capB.y}>
            <SmdElectrolytic />
          </At>
        </Part>
        <Part id="reset">
          <At x={P.reset.x} y={P.reset.y}>
            <TactSwitch />
          </At>
        </Part>
        <Part id="led-on">
          <At x={P.ledOn.x} y={P.ledOn.y}>
            <SmdLed color="#36d66a" lit={powered} />
          </At>
        </Part>
        <Part id="led-l">
          <At x={P.ledL.x} y={P.ledL.y}>
            <SmdLed color="#ffb020" lit={powered && userLed} />
          </At>
        </Part>
        <Part id="led-txrx">
          <At x={P.ledTx.x} y={P.ledTx.y}>
            <SmdLed color="#ffb020" lit={false} />
          </At>
          <At x={P.ledRx.x} y={P.ledRx.y}>
            <SmdLed color="#ffb020" lit={false} />
          </At>
        </Part>

        <Passives items={PASSIVES} />

        <Part id="header-power">
          <PinHeader kind="female" cols={8} position={hdr(HDR.power)} />
        </Part>
        <Part id="header-analog">
          <PinHeader kind="female" cols={8} position={hdr(HDR.analogA)} />
          <PinHeader kind="female" cols={8} position={hdr(HDR.analogB)} />
        </Part>
        <Part id="header-digital">
          <PinHeader kind="female" cols={10} position={hdr(HDR.topA)} />
          <PinHeader kind="female" cols={8} position={hdr(HDR.topB)} />
          <PinHeader kind="female" cols={8} position={hdr(HDR.topC)} />
        </Part>
        <Part id="header-double">
          <PinHeader kind="female" cols={2} rows={18} position={at(DOUBLE.x, (DOUBLE.y0 + DOUBLE.y1) / 2)} />
        </Part>
        <Part id="icsp">
          <PinHeader kind="male" cols={2} rows={3} position={at(P.icsp.x, P.icsp.y)} />
        </Part>
        <Part id="icsp-usb">
          <PinHeader kind="male" cols={3} rows={2} position={at(P.icspUsb.x, P.icspUsb.y)} />
        </Part>
        {children}
      </group>
    </group>
  );
}
