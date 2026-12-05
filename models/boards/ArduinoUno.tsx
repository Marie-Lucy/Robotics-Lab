"use client";

import { useMemo } from "react";
import { polygonShape, at } from "../shared/pcb";
import { BoardPcb } from "../shared/BoardPcb";
import { MM } from "../shared/units";
import { PinHeader } from "../shared/PinHeader";
import { Part } from "../shared/interaction";
import { UsbB } from "../components/UsbB";
import { BarrelJack } from "../components/BarrelJack";
import { DipChip } from "../components/DipChip";
import {
  CrystalHC49,
  Passives,
  Qfn,
  SmdElectrolytic,
  SmdLed,
  Soic,
  Sot223,
  Sot23,
  TactSwitch,
} from "../components/SmdParts";
import { UNO_HEADERS, UNO_HOLES, UNO_JACK, UNO_OUTLINE, UNO_PARTS, UNO_PASSIVES, UNO_USB } from "./unoLayout";
import { UNO_MASK, unoTextures } from "./unoArtwork";
import { UNO } from "@/data/boards";
import type { BoardModelProps } from "./types";

/**
 * Arduino Uno R3, built procedurally from its mechanical drawing.
 *
 * All geometry is three.js primitives, extrusions and instanced meshes.
 * Surface detail (silkscreen, traces, chip markings) is drawn into canvas
 * textures. Coordinates: board-local mm with a lower-left origin, then scaled
 * by MM and centred on the origin.
 *
 * Children are rendered in board-local space (top face at y = 0), so overlays
 * like pin highlights can use the same at(x, y, z) helper.
 */
export const UNO_HEADER_TOP = 8.5; // mm, female header height above the board



export function ArduinoUno({ silkscreen = true, powered = true, userLed = false, children, ...group }: BoardModelProps) {
  const { w: W, h: H } = UNO.size;
  const shape = useMemo(() => polygonShape(UNO_OUTLINE, UNO_HOLES), []);
  // Canvas textures need the DOM; R3F only renders this on the client.
  const tex = useMemo(() => unoTextures(), []);

  const P = UNO_PARTS;
  const hdr = (h: (typeof UNO_HEADERS)[keyof typeof UNO_HEADERS]) => at((h.x0 + h.x1) / 2, h.y);

  return (
    <group {...group}>
      <group position={[(-W / 2) * MM, 0, (H / 2) * MM]}>
        <BoardPcb shape={shape} textures={tex} silkscreen={silkscreen} mask={UNO_MASK} />

        <Part id="usb">
          <group position={at(UNO_USB.x, UNO_USB.y)}>
            <UsbB len={UNO_USB.len} width={UNO_USB.width} height={UNO_USB.height} />
          </group>
        </Part>
        <Part id="jack">
          <group position={at(UNO_JACK.x, UNO_JACK.y)}>
            <BarrelJack len={UNO_JACK.len} width={UNO_JACK.width} height={UNO_JACK.height} />
          </group>
        </Part>
        <Part id="mcu">
          <group position={at(P.mcu.x, P.mcu.y)}>
            <DipChip pins={28} marking={["ATMEGA328P-PU"]} notch="+x" />
          </group>
        </Part>
        <Part id="usb-serial">
          <group position={at(P.usbChip.x, P.usbChip.y)}>
            <Qfn size={5} marking={["MEGA16U2"]} />
          </group>
        </Part>
        <Part id="crystal">
          <group position={at(P.crystal.x, P.crystal.y)}>
            <CrystalHC49 marking="16.000" />
          </group>
        </Part>
        <Part id="resonator">
          <mesh position={at(P.resonator.x, P.resonator.y, 0.55)} castShadow>
            <boxGeometry args={[3.2 * MM, 1.1 * MM, 1.3 * MM]} />
            <meshStandardMaterial color="#c8b58f" roughness={0.6} />
          </mesh>
        </Part>
        <Part id="reg5">
          <group position={at(P.reg5.x, P.reg5.y)}>
            <Sot223 marking={[""]} />
          </group>
        </Part>
        <Part id="reg33">
          <group position={at(P.reg33.x, P.reg33.y)}>
            <Sot23 leads={5} marking={[""]} />
          </group>
        </Part>
        <Part id="caps">
          <group position={at(P.capA.x, P.capA.y)}>
            <SmdElectrolytic />
          </group>
          <group position={at(P.capB.x, P.capB.y)}>
            <SmdElectrolytic />
          </group>
        </Part>
        <group position={at(P.opamp.x, P.opamp.y)} rotation-y={Math.PI / 2}>
          <Soic pins={8} marking={[""]} />
        </group>
        <mesh position={at(P.polyfuse.x, P.polyfuse.y, 0.45)} castShadow>
          <boxGeometry args={[4.5 * MM, 0.9 * MM, 3.2 * MM]} />
          <meshStandardMaterial color="#8c7b3d" roughness={0.6} />
        </mesh>
        <Part id="reset">
          <group position={at(P.reset.x, P.reset.y)}>
            <TactSwitch />
          </group>
        </Part>

        <Part id="led-on">
          <group position={at(P.ledOn.x, P.ledOn.y)}>
            <SmdLed color="#36d66a" lit={powered} />
          </group>
        </Part>
        <Part id="led-l">
          <group position={at(P.ledL.x, P.ledL.y)}>
            <SmdLed color="#ffb020" lit={powered && userLed} />
          </group>
        </Part>
        <Part id="led-txrx">
          <group position={at(P.ledTx.x, P.ledTx.y)}>
            <SmdLed color="#ffb020" lit={false} />
          </group>
          <group position={at(P.ledRx.x, P.ledRx.y)}>
            <SmdLed color="#ffb020" lit={false} />
          </group>
        </Part>

        <Passives items={UNO_PASSIVES} />

        <Part id="header-power">
          <PinHeader kind="female" cols={UNO_HEADERS.power.n} position={hdr(UNO_HEADERS.power)} />
        </Part>
        <Part id="header-analog">
          <PinHeader kind="female" cols={UNO_HEADERS.analog.n} position={hdr(UNO_HEADERS.analog)} />
        </Part>
        <Part id="header-digital">
          <PinHeader kind="female" cols={UNO_HEADERS.digitalHigh.n} position={hdr(UNO_HEADERS.digitalHigh)} />
          <PinHeader kind="female" cols={UNO_HEADERS.digitalLow.n} position={hdr(UNO_HEADERS.digitalLow)} />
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
