"use client";

import { motion } from "motion/react";
import { spring } from "@/lib/motion";
import { BOARDS } from "@/data/boards";
import {
  LED_MODEL,
  PART_DEFS,
  PART_ORDER,
  RESISTOR_VALUES,
  BAND_HEX,
  formatOhms,
  ldrOhms,
  resistorBands,
  type LedColor,
  type PartType,
  type PlacedPart,
} from "@/sim/parts";
import type { SimResult, Warning } from "@/sim/simulate";
import { GPIO_PINS, PWM_PINS, type PinCtl } from "@/sim/uno";
import { PICO_GPIO } from "@/sim/pico";
import { picoPinAt, type BenchBoard } from "@/sim/bench";
import { WIRE_COLORS } from "@/models/wire/JumperWire";
import { useWireStore } from "@/store/useWireStore";

const fmtA = (i: number) => (Math.abs(i) < 0.001 ? `${(Math.abs(i) * 1e6).toFixed(0)} µA` : `${(Math.abs(i) * 1000).toFixed(1)} mA`);
const fmtV = (v: number) => `${v.toFixed(2)} V`;

/** Small line drawings for the parts bin (drawn in code). */
export function PartGlyph({ type }: { type: PartType }) {
  const d: Record<PartType, React.ReactNode> = {
    led: <><path d="M8 13a4 4 0 1 1 8 0v3H8z" /><path d="M10 16v5M14 16v3" /></>,
    resistor: <><path d="M2 12h4M18 12h4" /><rect x="6" y="9" width="12" height="6" rx="3" /><path d="M9.5 9v6M12 9v6M14.5 9v6" /></>,
    button: <><rect x="5" y="7" width="14" height="12" rx="1.5" /><circle cx="12" cy="13" r="3" /><path d="M7 19v2M17 19v2" /></>,
    pot: <><rect x="6" y="9" width="12" height="9" rx="1" /><circle cx="12" cy="7" r="3.5" /><path d="M8 18v3M12 18v3M16 18v3" /></>,
    ldr: <><circle cx="12" cy="10" r="5" /><path d="M9 8h6M9 10h6M9 12h6M10 15v6M14 15v6" /></>,
    hcsr04: <><rect x="2" y="6" width="20" height="10" rx="1" /><circle cx="7" cy="11" r="3" /><circle cx="17" cy="11" r="3" /><path d="M10 16v4M12 16v4M14 16v4" /></>,
    motor: <><rect x="3" y="7" width="12" height="10" rx="3" /><path d="M15 12h4M20 8v8" /></>,
    transistor: <><path d="M7 14a5 5 0 0 1 10 0z" /><path d="M8 14v6M12 14v6M16 14v6" /></>,
    diode: <><path d="M2 12h5M17 12h5" /><rect x="7" y="9" width="10" height="6" rx="1" /><path d="M14 9v6" /></>,
    servo: <><rect x="4" y="8" width="12" height="11" rx="1" /><circle cx="13" cy="8" r="2.5" /><path d="M13 8l7-3" /></>,
  };
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-navy" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {d[type]}
    </svg>
  );
}

export function PartsBin({ onPick }: { onPick: (t: PartType) => void }) {
  const tool = useWireStore((s) => s.tool);
  return (
    <div role="list" aria-label="Parts" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
      {PART_ORDER.map((t) => {
        const on = tool.kind === "place" && tool.type === t;
        return (
          <div role="listitem" key={t}>
            <motion.button
              whileTap={{ scale: 0.96 }}
              transition={spring.snappy}
              aria-pressed={on}
              onClick={() => onPick(t)}
              className={`flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-[13.5px] font-semibold text-navy ring-1 transition-colors ${
                on ? "bg-copper-light ring-copper" : "bg-white/75 ring-line hover:bg-white"
              }`}
            >
              <PartGlyph type={t} />
              {PART_DEFS[t].short}
            </motion.button>
          </div>
        );
      })}
    </div>
  );
}

function Chip({ on, onClick, children, label }: { on: boolean; onClick: () => void; children: React.ReactNode; label?: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      aria-label={label}
      className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ring-1 transition-colors ${on ? "bg-copper-light text-navy ring-copper" : "bg-white/70 text-slate ring-line hover:bg-white"}`}
    >
      {children}
    </button>
  );
}

function Slider({ label, value, min, max, step = 1, onChange, suffix }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; suffix: string }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-[13px] font-semibold text-navy">
        {label}
        <span className="font-mono text-[12.5px] text-slate tabular-nums">{suffix}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1.5 w-full accent-[#C47A45]" />
    </label>
  );
}

export function Bands({ ohms }: { ohms: number }) {
  return (
    <span className="inline-flex h-4 items-center gap-[3px] rounded-full bg-[#dcc59a] px-2" aria-hidden>
      {resistorBands(ohms).map((b, i) => (
        <span key={i} className={`h-4 w-[5px] ${i === 3 ? "ml-1.5" : ""}`} style={{ background: BAND_HEX[b] }} />
      ))}
    </span>
  );
}

function ActionButton({ onClick, children, danger }: { onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold ring-1 transition-colors ${danger ? "text-danger ring-danger/30 hover:bg-danger/10" : "bg-white/70 text-navy ring-line hover:bg-white"}`}
    >
      {children}
    </button>
  );
}

export function Inspector({ part, sim }: { part: PlacedPart; sim: SimResult }) {
  const setProps = useWireStore((s) => s.setProps);
  const remove = useWireStore((s) => s.removeSelected);
  const pickUp = useWireStore((s) => s.pickUp);
  const rotate = useWireStore((s) => s.rotatePart);
  const press = useWireStore((s) => s.press);
  const pressed = useWireStore((s) => s.pressed.includes(part.id));
  const setNotice = useWireStore((s) => s.setNotice);
  const def = PART_DEFS[part.type];
  const r = sim.parts[part.id];
  const p = part.props;
  return (
    <div>
      <div className="flex items-center gap-2">
        <PartGlyph type={part.type} />
        <h3 className="font-bold text-navy">{def.name}</h3>
      </div>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate">{def.tip}</p>
      {r && (
        <p className="mt-2 rounded-2xl bg-white/70 px-3 py-2 text-[13px] font-medium text-navy ring-1 ring-line" aria-live="polite">
          {r.status}
        </p>
      )}
      <div className="mt-3 space-y-3">
        {part.type === "led" && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="LED colour">
            {(Object.keys(LED_MODEL) as LedColor[]).map((c) => (
              <Chip key={c} on={(p.color ?? "red") === c} onClick={() => setProps(part.id, { color: c })}>
                <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full ring-1 ring-black/10" style={{ background: LED_MODEL[c].hex }} />
                {LED_MODEL[c].label}
              </Chip>
            ))}
          </div>
        )}
        {part.type === "resistor" && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Resistor value">
            {RESISTOR_VALUES.map((v) => (
              <Chip key={v} on={(p.ohms ?? 220) === v} onClick={() => setProps(part.id, { ohms: v })}>
                <span className="mr-1.5 align-middle">
                  <Bands ohms={v} />
                </span>
                {formatOhms(v)}
              </Chip>
            ))}
          </div>
        )}
        {part.type === "pot" && (
          <Slider label="Knob" value={Math.round((p.pos ?? 0.5) * 100)} min={0} max={100} onChange={(v) => setProps(part.id, { pos: v / 100 })} suffix={`${Math.round((p.pos ?? 0.5) * 100)} %`} />
        )}
        {part.type === "ldr" && (
          <Slider
            label="Light on the sensor"
            value={Math.round((p.light ?? 0.6) * 100)}
            min={0}
            max={100}
            onChange={(v) => setProps(part.id, { light: v / 100 })}
            suffix={`${formatOhms(ldrOhms(p.light ?? 0.6))}`}
          />
        )}
        {part.type === "hcsr04" && (
          <Slider label="Object in front" value={p.distance ?? 30} min={2} max={400} onChange={(v) => setProps(part.id, { distance: v })} suffix={`${p.distance ?? 30} cm`} />
        )}
        {part.type === "button" && (
          <button
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              press(part.id, true);
            }}
            onPointerUp={() => press(part.id, false)}
            onPointerCancel={() => press(part.id, false)}
            onKeyDown={(e) => (e.key === " " || e.key === "Enter") && press(part.id, true)}
            onKeyUp={() => press(part.id, false)}
            className={`w-full rounded-full px-4 py-2.5 text-[14px] font-bold ring-1 transition-colors ${pressed ? "bg-copper text-navy ring-copper" : "bg-white/80 text-navy ring-line"}`}
          >
            {pressed ? "Pressed" : "Hold to press"}
          </button>
        )}
        {r && (
          <p className="font-mono text-[12.5px] text-slate tabular-nums">
            {fmtA(r.current)} · {fmtV(Math.abs(r.voltage))} across
          </p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <ActionButton onClick={() => (rotate(part.id) ? null : setNotice("There's no free spot to turn it here. Move it first."))}>Rotate</ActionButton>
        <ActionButton onClick={() => pickUp(part.id)}>Move</ActionButton>
        <ActionButton onClick={remove} danger>
          Remove
        </ActionButton>
      </div>
    </div>
  );
}

/** "Uno D13", "hole a5", or "hole i20 (Pico GP15)" for a hole in a Pico pin's strip. */
export function holeName(h: string, board: BenchBoard = "uno") {
  if (h.startsWith("uno:")) return `Uno ${BOARDS.uno.pins.find((p) => p.id === h.slice(4))?.name ?? h.slice(4)}`;
  const pp = board === "pico" ? picoPinAt(h) : null;
  return pp ? `hole ${h} (Pico ${pp.id.replace(/-\d+$/, "")})` : `hole ${h}`;
}

export function WireInspector({ id, sim }: { id: string; sim: SimResult }) {
  const w = useWireStore((s) => s.wires.find((x) => x.id === id));
  const remove = useWireStore((s) => s.removeSelected);
  const board = useWireStore((s) => s.boardId);
  if (!w) return null;
  const i = sim.flow[w.id] ?? 0;
  return (
    <div>
      <h3 className="font-bold text-navy">Jumper wire</h3>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate">
        From {holeName(w.a, board)} to {holeName(w.b, board)}. A wire joins two strips so they become one connection.
      </p>
      <p className="mt-2 font-mono text-[12.5px] text-slate">{Math.abs(i) > 0.0002 ? `${fmtA(i)} flowing` : "No current right now"}</p>
      <div className="mt-3">
        <ActionButton onClick={remove} danger>
          Remove wire
        </ActionButton>
      </div>
    </div>
  );
}

export function WireColors() {
  const tool = useWireStore((s) => s.tool);
  const setTool = useWireStore((s) => s.setTool);
  const color = tool.kind === "wire" ? tool.color : null;
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Wire colour">
      {Object.entries(WIRE_COLORS).map(([name, hex]) => (
        <button
          key={name}
          role="radio"
          aria-checked={color === name}
          aria-label={`${name} wire`}
          onClick={() => setTool({ kind: "wire", color: name, start: null })}
          className={`h-7 w-7 rounded-full ring-2 ring-offset-2 ring-offset-white/60 transition-transform ${color === name ? "scale-110 ring-copper" : "ring-transparent hover:scale-105"}`}
          style={{ background: hex }}
        />
      ))}
    </div>
  );
}

const MODES: { id: PinCtl["mode"]; label: string; pwmOnly?: boolean }[] = [
  { id: "input", label: "INPUT" },
  { id: "pullup", label: "INPUT_PULLUP" },
  { id: "output", label: "OUTPUT" },
  { id: "pwm", label: "PWM (analogWrite)", pwmOnly: true },
  { id: "servo", label: "Servo" },
];

/** The same settings in MicroPython's words. Every Pico GPIO can do PWM. */
const PICO_MODES: { id: PinCtl["mode"]; label: string }[] = [
  { id: "input", label: "Pin.IN" },
  { id: "pullup", label: "Pin.IN, PULL_UP" },
  { id: "pulldown", label: "Pin.IN, PULL_DOWN" },
  { id: "output", label: "Pin.OUT" },
  { id: "pwm", label: "PWM (duty_u16)" },
  { id: "servo", label: "Servo (50 Hz PWM)" },
];

function defaultCtl(mode: PinCtl["mode"]): PinCtl {
  if (mode === "output") return { mode, high: true };
  if (mode === "pwm") return { mode, duty: 0.5 };
  if (mode === "servo") return { mode, angle: 90 };
  return { mode };
}

export function PinsPanel({ sim }: { sim: SimResult }) {
  const pins = useWireStore((s) => s.pins);
  const setPin = useWireStore((s) => s.setPin);
  const powered = useWireStore((s) => s.powered);
  const setPowered = useWireStore((s) => s.setPowered);
  const pico = useWireStore((s) => s.boardId === "pico");
  // the Pico's GP25 drives its on-board LED, so it is always worth showing
  const shown = (pico ? PICO_GPIO : GPIO_PINS).filter((p) => (pico && p === "GP25") || sim.pins[p]?.connected || (pins[p] && pins[p].mode !== "input"));
  const isPwm = (pin: string) => pico || PWM_PINS.has(pin);
  const vHigh = pico ? "3.3 V" : "5 V";
  return (
    <div>
      <label className="flex items-center justify-between gap-3 rounded-2xl bg-white/70 px-3 py-2.5 ring-1 ring-line">
        <span>
          <span className="block text-[14px] font-bold text-navy">USB power</span>
          <span className="block text-[12.5px] text-slate">
            {pico ? "The Pico runs from your computer’s USB: 5 V on VBUS, and 3.3 V for its pins." : "The Uno runs from your computer’s 5 V."}
          </span>
        </span>
        <input type="checkbox" role="switch" checked={powered} onChange={(e) => setPowered(e.target.checked)} className="h-5 w-9 accent-[#C47A45]" />
      </label>
      <p className="mt-3 text-[13px] leading-relaxed text-slate">
        {pico ? (
          <>
            In a real program, <code className="font-mono text-[12.5px] text-navy">Pin(15, Pin.OUT)</code> and{" "}
            <code className="font-mono text-[12.5px] text-navy">led.value(1)</code> set these. Here you set them by hand.
          </>
        ) : (
          <>
            In a real sketch, <code className="font-mono text-[12.5px] text-navy">pinMode</code> and{" "}
            <code className="font-mono text-[12.5px] text-navy">digitalWrite</code> set these. Here you set them by hand.
          </>
        )}
      </p>
      {shown.length === 0 && (
        <p className="mt-3 text-[13.5px] font-medium text-navy">
          {pico ? "Wire a part to a Pico pin's column to control that pin here." : "Connect a wire to one of the Uno’s pins to control it here."}
        </p>
      )}
      <ul className="mt-3 space-y-2.5">
        {shown.map((pin) => {
          const ctl = pins[pin] ?? { mode: "input" };
          const r = sim.pins[pin];
          const label = pico ? (pin === "GP25" ? "GP25 · on-board LED" : pin) : pin + (PWM_PINS.has(pin) ? " ~" : "");
          return (
            <li key={pin} className="rounded-2xl bg-white/70 p-3 ring-1 ring-line">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[14px] font-bold text-navy">{label}</span>
                <select
                  aria-label={`${pin} mode`}
                  value={ctl.mode}
                  onChange={(e) => setPin(pin, defaultCtl(e.target.value as PinCtl["mode"]))}
                  className="rounded-full bg-white px-2.5 py-1 font-mono text-[12.5px] text-navy ring-1 ring-line"
                >
                  {(pico ? PICO_MODES : MODES.filter((m) => !m.pwmOnly || isPwm(pin))).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              {ctl.mode === "output" && (
                <div className="mt-2 flex gap-1.5" role="group" aria-label={`${pin} level`}>
                  <Chip on={!ctl.high} onClick={() => setPin(pin, { mode: "output", high: false })}>
                    {pico ? "0 (0 V)" : "LOW (0 V)"}
                  </Chip>
                  <Chip on={ctl.high} onClick={() => setPin(pin, { mode: "output", high: true })}>
                    {pico ? "1" : "HIGH"} ({vHigh})
                  </Chip>
                </div>
              )}
              {ctl.mode === "pwm" && (
                <div className="mt-2">
                  {pico ? (
                    <Slider
                      label="duty_u16 value"
                      value={Math.round(ctl.duty * 65535)}
                      min={0}
                      max={65535}
                      step={655}
                      onChange={(v) => setPin(pin, { mode: "pwm", duty: Math.min(1, v / 65535) })}
                      suffix={`${Math.round(ctl.duty * 65535)} (${Math.round(ctl.duty * 100)} % on)`}
                    />
                  ) : (
                    <Slider
                      label="analogWrite value"
                      value={Math.round(ctl.duty * 255)}
                      min={0}
                      max={255}
                      onChange={(v) => setPin(pin, { mode: "pwm", duty: v / 255 })}
                      suffix={`${Math.round(ctl.duty * 255)} (${Math.round(ctl.duty * 100)} % on)`}
                    />
                  )}
                </div>
              )}
              {ctl.mode === "servo" && (
                <div className="mt-2">
                  <Slider label="Servo angle" value={ctl.angle} min={0} max={180} onChange={(v) => setPin(pin, { mode: "servo", angle: v })} suffix={`${ctl.angle}°`} />
                </div>
              )}
              {r && (
                <p className="mt-2 font-mono text-[12px] leading-relaxed text-slate">
                  {ctl.mode === "input" || ctl.mode === "pullup" || ctl.mode === "pulldown" ? (
                    <>
                      {pico ? "value()" : "digitalRead"}:{" "}
                      <span className="font-bold text-navy">
                        {r.digital === "floating"
                          ? "floating (random)"
                          : r.digital === "between"
                            ? "unclear (between)"
                            : pico
                              ? r.digital === "HIGH"
                                ? "1"
                                : "0"
                              : r.digital}
                      </span>
                      {r.analog !== undefined && (
                        <>
                          {" "}
                          · {pico ? "read_u16" : "analogRead"}: <span className="font-bold text-navy">{r.analog}</span>
                        </>
                      )}{" "}
                      · {fmtV(r.voltage)}
                    </>
                  ) : (
                    <>
                      {ctl.mode === "output" ? fmtV(r.voltage) : `${fmtV(r.voltage)} average`} ·{" "}
                      {fmtA(Math.abs(r.current))} {r.current < 0 ? "into the pin" : "out"}
                      {ctl.mode === "output" ? "" : " while HIGH"}
                    </>
                  )}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const LEVEL_STYLE: Record<Warning["level"], string> = {
  danger: "bg-danger/10 text-danger ring-danger/30",
  warn: "bg-copper-light text-copper-deep ring-copper/40",
  info: "bg-white/75 text-navy ring-line",
};

export function Checks({ sim }: { sim: SimResult }) {
  const select = useWireStore((s) => s.select);
  const order = { danger: 0, warn: 1, info: 2 };
  const list = [...sim.warnings].sort((a, b) => order[a.level] - order[b.level]);
  return (
    <div>
      {list.length === 0 ? (
        <p className="rounded-2xl bg-white/75 px-3 py-2.5 text-[13.5px] font-medium text-navy ring-1 ring-line">Everything checks out. No part is over its limit.</p>
      ) : (
        <ul className="space-y-2" aria-live="polite">
          {list.map((w, i) => (
            <li key={i}>
              <button
                onClick={() => w.partId && select({ kind: "part", id: w.partId })}
                className={`w-full rounded-2xl px-3 py-2.5 text-left text-[13.5px] font-medium leading-snug ring-1 ${LEVEL_STYLE[w.level]}`}
              >
                {w.text}
              </button>
            </li>
          ))}
        </ul>
      )}
      {!sim.fault && (
        <p className="mt-3 font-mono text-[12px] text-slate">Drawing {fmtA(sim.supply)} from USB (the limit is 500 mA).</p>
      )}
    </div>
  );
}
