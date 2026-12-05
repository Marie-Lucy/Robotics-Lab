# VERIFY.md

Anything we are not 100% sure of goes here instead of being guessed.

**Phase 8 accuracy pass (December 2026).** Checked against official sources: Arduino's docs (arduino/docs-content)
and the Uno Rev3 schematic (A000066), the Microchip ATmega328P datasheet (7810D), the onsemi PN2222A datasheet,
the Elecfreaks HC-SR04 datasheet, Espressif's ESP32 and ESP8266EX datasheets and DevKitC V4 dimension drawing, the
Raspberry Pi Pico datasheet and Pi 4 mechanical drawing, plus arduino-libraries/Servo, esp8266/Arduino,
raspberrypi/pico-sdk and nodemcu/nodemcu-devkit-v1.0 on GitHub. What is still open below had no source that
settles it. Each item
names where it is used and how to check it. Tick it off (and say against what)
once verified.

## Open

### Arduino Uno R3 (`data/boards.ts`, `models/boards/`)
Exact items are verified (see below). Still open:
- [ ] **Non-header part positions** (`UNO_PARTS` in `models/boards/unoLayout.ts`): ATmega16U2, 16 MHz crystal,
  ceramic resonator, 5 V regulator, 3.3 V regulator, both bulk capacitors, LMV358 op-amp, polyfuse, reset
  button, both ICSP headers and the L / TX / RX / ON LEDs. Estimated from the well-known layout. Check against
  the official Uno Rev3 board files (Eagle .brd) when reachable. arduino.cc is blocked from this environment.
- [ ] **ON LED position.** Modelled at (59.6, 38) mm.
- [x] **LED colours.** ON is green; L, TX and RX are yellow: Uno Rev3 schematic (A000066-schematics.pdf).
- [ ] **DIP notch orientation.** The ATmega328P notch faces +x (towards the analog header side). Confirm on the board files.
- [ ] **SDA / SCL front silkscreen.** Left unlabeled on the top face. Confirm whether Rev3 prints them on the front.
- [ ] **3.3 V regulator part** (LP2985 assumed). Its part number is not in the schematic PDF's text layer or the
  datasheet's topology table. Nothing on screen names it. The 5 V regulator is an NCP1117ST50T3G on the A000066
  schematic (the datasheet table says SPX1117M3-L-5: both are 1117-type 5 V regulators). The polyfuse is an
  MF-MSMF050-2 (500 mA).
- [x] **Clock parts.** The ATmega328P uses a 16 MHz ceramic resonator, CSTCE16M0V53-R0 (arduino/docs-content,
  `retired/01.boards/arduino-uno-rev3-with-long-pins/content.md`). The datasheet's topology table lists Y1 as an
  ECS-160-20-4X-DU 16 MHz crystal, so the crystal clocks the ATmega16U2 (`uno-rev3/datasheet/en-datasheet.md`).
  The same table names the 5 V regulator (SPX1117M3-L-5) and the LMV358 op-amp, matching our part list.
- [x] **Electrical limits.** Input 7–12 V recommended, 6–20 V limits (20 V is the absolute maximum); 20 mA per I/O
  pin as the recommended operating condition and 40 mA that must never be exceeded; pull-ups 20–50 kΩ; 50 mA
  maximum from the 3V3 pin; a 500 mA resettable polyfuse on USB. Source: the official Uno pages in
  arduino/docs-content (`uno-rev3/tech-specs.yml`, `uno-rev3/datasheet/en-datasheet.md` and the Uno Rev3 product text).
  The simulator's 3V3 warning now triggers at 50 mA (it was 150 mA, a regulator rating, not the board's limit).
- [ ] **Solder mask colour** `#0b6f86`. Tune on the real GPU preview.
- Copper traces on the board texture are illustrative, not the real routing. This is stated in `unoArtwork.ts`.

### Raspberry Pi 4 Model B (`data/specs/pi4.ts`, `models/boards/RaspberryPi4.tsx`)
- [x] **GPIO header position.** Header centre 3.5 + 29 = 32.5 mm from the left edge, on the 3.5 mm hole line
  (y = 52.5), so pin 1 is at (8.37, 51.23): Raspberry Pi 4 mechanical drawing.
- [x] **Bottom-edge connector centres.** USB-C at 3.5 + 7.7 mm, micro HDMI 0 at +14.8 mm, micro HDMI 1 at +13.5 mm,
  audio jack 7.5 mm past the camera connector (53.5 mm): same drawing.
- [x] **Right-edge connector centres.** Ethernet at y = 45.75 mm, USB pairs at y = 27 and 9 mm; the connectors stand
  about 3 mm past the board edge (scaled from the drawing). The USB pairs moved 0.25 mm outwards to match.
- [ ] **SoC, RAM, VL805, PHY, PMIC, Wi-Fi can, DSI/CSI, PoE header and PWR/ACT LED positions** are approximate.
- [ ] **Solder mask colour** `#21894a`.
- [x] Board 85 × 56 mm, corner radius 3 mm, M2.5 holes (2.75 mm) on a 58 × 49 mm grid 3.5 mm from the edges (official mechanical drawing values).
- [x] GPIO pin functions: Pinout.xyz `pinout.yaml` (BCM numbers, I2C, SPI, UART, PWM roles).

### Arduino Mega 2560 R3 (`data/specs/mega.ts`, `models/boards/ArduinoMega.tsx`)
- [ ] **Outline.** Modelled as a 101.6 × 53.34 mm rectangle with rounded corners. The real board has the Uno-style angled corner.
- [ ] **All non-header part positions** (2560 TQFP, 16U2, crystal, regulators, capacitors, ICSP, reset, LEDs; ON LED at (80, 38)). Estimated.
- [x] Header pin positions: Alarm-Siren/arduino-kicad-library `Arduino_Mega2560_R3_Shield` footprint. Pin roles: ArduinoCore-avr `variants/mega/pins_arduino.h`, `boards.txt` (flash 256 KB, 8 KB bootloader).

### Arduino Nano (`data/specs/nano.ts`, `models/boards/ArduinoNano.tsx`)
- [ ] **The two USB-end mounting holes, part layout, and whether the ICSP pads are populated** (modelled as bare pads).
- [x] Outline 43.44 × 18.04 mm, pin pads and far-end holes: KiCad `Arduino_Nano` footprint. A6/A7 analog-only: ArduinoCore-avr `variants/eightanaloginputs`.

### Raspberry Pi Pico (`data/specs/pico.ts`, `models/boards/RaspberryPiPico.tsx`)
- [ ] **Part positions** (RP2040 at (24, 10.5) axis-aligned, flash, crystal, regulator, inductor, BOOTSEL, LED). Estimated from photos.
- [x] **Mounting holes** at x 2.0 / 49.0, y 4.8 / 16.2 (11.4 mm apart), d 2.1 mm: Pico datasheet, Figure 3.
- [x] Castellated pad positions and debug pads: ncarandini/KiCad-RP-Pico `RPi_Pico_SMD_TH`. LED on GP25 and 2 MB flash: pico-sdk `boards/include/boards/pico.h`.

### ESP32-DevKitC V4 (`data/specs/esp32.ts`, `models/boards/Esp32DevKitC.tsx`)
- [x] **Header rows.** Board 48.26 × 27.94 mm; rows 25.40 mm apart and centred; the last pin 1.29 mm from the USB
  end; the module stands 6.04 mm past the board (54.30 mm overall): Espressif `esp32_devkitc_v4_dimensions.pdf`.
  The model now uses these exact values (it had 48.2 × 27.9 mm and 54.4 mm).
- [ ] **Carrier part positions** (CP2102N, regulator, EN/BOOT buttons, power LED).
- [x] **ADC range.** With the highest attenuation (atten = 3) the effective range is 150–2450 mV: ESP32 datasheet,
  Table "ADC Calibration Results". The pin text now says readings are reliable from about 0.15 V to 2.45 V.
- [x] Board 48.2 × 27.9 mm, 54.4 mm with the module; pin order J2/J3: espressif/esp-dev-kits `esp32-devkitc` user guide and dimension drawing.

### NodeMCU ESP8266 DevKit V1.0 (`data/specs/esp8266.ts`, `models/boards/NodeMcuEsp8266.tsx`)
- [ ] **Outline 49 × 26 mm, row spacing 22.86 mm, corner holes** and all part positions. Clones vary.
- [x] **RAM.** "When ESP8266EX is working under the Station mode and connects to the router, the maximum programmable
  space accessible in Heap + Data section is around 50 kB": ESP8266EX datasheet, section 3. The spec card said
  "About 80 KB"; it now says "About 50 KB free for your program (with Wi-Fi on)".
- [x] **A0 range.** The bare ESP8266 reads 0–1.0 V (esp8266/Arduino `doc/reference.rst`, "Analog input"). The DevKit
  divider is 220 kΩ over 100 kΩ (R13/R14 in the nodemcu/nodemcu-devkit-v1.0 BOM), so 1.0 V at the chip is about
  3.2 V at A0. The pin text now says "about 0 to 3.2 V" (it said 3.3 V).
- [x] D-pin to GPIO mapping: esp8266/Arduino `variants/nodemcu/pins_arduino.h`; pin order from the nodemcu-devkit-v1.0 pin map.

### BBC micro:bit V2 (`data/specs/microbit.ts`, `models/boards/MicroBit.tsx`)
- [ ] **Ring pad size** (modelled 6.2 mm), the front corner graphic, and the small holes.
- [ ] **Back side** (only USB and battery socket are sketched, to give the board its height).
- [x] Board 51.60 × 42.00 mm, ring centres, LED grid, button and logo positions: microbit-foundation assembly drawing. Edge-connector strips and pin functions: dev-docs `edge-connector.mdx` and `pinmap.csv`.

### Build mode (`data/build.ts`)
- [x] **Uno: which part is the resonator and which the crystal.** Resonator for the ATmega328P, crystal for the ATmega16U2,
  as modelled. Source: the official Uno docs (see "Clock parts" in the Uno section).
- [ ] **Nano: 16 MHz resonator or crystal.** Called a resonator in the parts tray; clones differ.
- [ ] **NodeMCU: the blue LED that blinks at power-on** (the ESP-12E module LED on GPIO2 is active-low; the DevKit's second LED on GPIO16). The done text just says "the small blue LED blinks".
- [x] **Pico regulator and crystal.** "VSYS … feeds the RT6150 buck-boost SMPS, which generates a fixed 3.3 V output"
  and the Abracon crystal: Pico datasheet. 12 MHz: pico-sdk `platform_defs.h` (`XOSC_HZ` default 12000000).
- [x] **Pi 4: "28 of these pins are GPIO"**: BCM GPIO 0–27 on the header (GPIO 0/1 are ID_SD/ID_SC), from the same
  Pinout.xyz `pinout.yaml` used for the pin functions.
- [ ] **Pi 4: the green ACT LED flickers on SD card access.**
- [ ] **Which boards are soldered from which side.** Uno, Mega and Pi 4: header pins through the board, soldered underneath. Nano, ESP32, NodeMCU and Pico: header pins come from below, soldered on top. The number of joints is the number of header pins in each board's spec.
- [x] The tiny resistors and capacitors start already on the board (a pick-and-place step, not something a beginner hand-places). This is a teaching simplification, stated on screen.

### Wire mode and the simulator (`sim/`, `models/wire/`)
These are modelling choices. Each is a typical or datasheet-style value, but none has been checked against a datasheet in this project yet.
- [ ] **Breadboard layout.** Half size, 400 points: 30 columns × rows a–e and f–j, plus two rails on each side with 25 holes in 5 groups of 5. Rail order (+ outside or − outside) and rail colours differ between makers; we draw red + on the outside top and bottom. Some boards split the rails in the middle; ours run the full length (stated in the hover text).
- [ ] **Pushbutton (6 × 6 mm tact switch) leg pairing.** The button straddles the middle gap. The two legs in the same column (one each side of the gap) are always joined inside; pressing joins the left column to the right column. This matches the usual tutorial wiring, but the leg pairing should be checked on a real 6 × 6 mm switch drawing.
- [ ] **LED model.** A straight-line diode: forward voltage + series resistance. Red 1.8 V/10 Ω, yellow 1.9 V/10 Ω, green 1.9 V/12 Ω, blue 2.8 V/15 Ω, white 2.8 V/15 Ω. 20 mA nominal, 30 mA treated as the absolute maximum (common 5 mm LEDs). The glossary's "10 to 20 mA" matches.
- [x] **Uno pin model.** ATmega328P datasheet (7810D), DC characteristics: VOH at least 4.1 V at 20 mA and 5 V (our
  25 Ω gives 4.5 V, inside that), RPU 20–50 kΩ (we use 35 kΩ), VIL max 0.3 VCC and VIH min 0.6 VCC (1.5 V / 3.0 V),
  40 mA absolute maximum per pin. The D0/D1 1 kΩ resistors to the USB chip are ignored on purpose.
- [x] **Supply limits.** USB polyfuse 500 mA and 3V3 pin 50 mA, from the official Uno Rev3 docs (see the Uno section).
- [x] **analogRead = floor(V × 1024 / 5)**, capped at 1023 (10-bit ADC, 5 V reference): ATmega328P datasheet,
  ADC section (ADC = VIN × 1024 / VREF).
- [ ] **PWM.** Shown as the average voltage (duty × 5 V); the LED brightness and motor speed follow the duty. The circuit is solved at HIGH and LOW and the results are weighted, which is exact for resistive loads.
- [x] **Servo signal timing.** 544–2400 µs, 1500 µs at attach, refreshed every 20 ms: arduino-libraries/Servo `src/Servo.h`
  (`MIN_PULSE_WIDTH`, `MAX_PULSE_WIDTH`, `DEFAULT_PULSE_WIDTH`, `REFRESH_INTERVAL`).
- [ ] **SG90 load.** Modelled as a 500 Ω idle load on 5 V; the signal pin is high-impedance.
- [x] **HC-SR04.** 15 mA working current at 5 V, a 10 µs trigger, an 8-cycle 40 kHz burst, pins Vcc, Trig, Echo, GND:
  Elecfreaks HC-SR04 datasheet. The datasheet uses 340 m/s (µs / 58 = cm); we use 343 m/s (20 °C), about 1 % apart.
- [ ] **Photoresistor.** R = 10^(6 − 2 × light) Ω, so 1 MΩ dark and 10 kΩ bright (a GL5528-style range, rounded).
- [ ] **Potentiometer.** 10 kΩ track plus 2 Ω end resistance; the wiper splits the track linearly.
- [ ] **DC motor.** Modelled as a 33 Ω resistor (a small hobby motor's stall-ish winding resistance at 5 V). No back-EMF, so the running current is simplified. Speed is shown from the current.
- [x] **PN2222A transistor.** onsemi datasheet: TO-92 pin order EBC; hFE 100–300 at 150 mA (we use 150); VCE(sat)
  at most 0.3 V at 150 mA (we use 0.2 V); VBE(sat) 0.6–1.2 V (we use 0.65 V). Other 2N2222 parts in TO-92 can
  use other pin orders; the part text says to check the part you buy.
- [ ] **1N4001 flyback diode.** 0.65 V + 0.2 Ω straight-line model; the cathode band goes towards +.
- [ ] **Current-flow dots** travel along wires and through parts only, not inside the breadboard's metal strips. Direction is conventional (+ to −). Speed grows with the log of the current and is a visual hint, not to scale.

### Guided projects and the interpreter (`data/projects.ts`, `sim/arduino/`)
- [x] Dictionaries are MicroPython hash tables, not insertion-ordered (`py/map.c`, `py/objdict.c`): a literal
  starts with one slot per item (`BUILD_MAP n` in `py/compile.c`/`py/vm.c`), `{}` and `dict()` with none; the table
  grows only when full, through `hash_allocation_sizes`; deleting leaves a tombstone unless the next slot is empty;
  `popitem()` takes the first filled slot. String hashes are djb2 `& 0xff` (rp2 sets `MICROPY_QSTR_BYTES_IN_HASH`
  to 1, `py/qstr.c`), small ints hash to themselves, floats use `mp_float_hash`. Views print as `dict_keys([…])`.
- [x] `machine.Timer` on rp2 (`ports/rp2/machine_timer.c`): only id -1 ("Timer doesn't exist" otherwise); settings
  are keyword-only; mode defaults to PERIODIC (ONE_SHOT = 0, PERIODIC = 1); period in ticks of `tick_hz`
  (default 1000) or `freq=` (period = 1 000 000 / freq µs, at least 1 µs); prints as
  `Timer(mode=…, tick_hz=1000000, period=<µs>)`; the callback gets the Timer.
- [x] `Pin.irq(handler=None, trigger=IRQ_FALLING | IRQ_RISING, hard=False)` (`ports/rp2/machine_pin.c`,
  `shared/runtime/mpirq.c`): IRQ_FALLING = 4, IRQ_RISING = 8 (pico-sdk `GPIO_IRQ_EDGE_*`); called with no
  arguments it only returns the irq object; the handler gets the Pin; `flags()` gives the edge that fired.
  Soft callbacks are queued (`mp_sched_schedule`) and run with `mp_call_function_1_protected`, which prints an
  uncaught error and carries on (`py/scheduler.c`).
- [ ] **Dict order on a real Pico.** The order follows the source above, but has not been checked on a board.
  Keys that are None, tuples or objects hash from memory addresses on a Pico, so their order here is a stand-in.
  Ints of 2^30 or more are big ints on a Pico, hashed differently.
- [ ] **Interrupt timing.** Pins are checked for edges every 1 ms of virtual time (and right after the program
  changes a pin). A real RP2040 sees edges within microseconds, so pulses shorter than 1 ms can be missed here.
  Button bounce isn't simulated, so one press is one edge.
- [ ] **A timer slower than its callback.** If a callback takes longer than the period, missed calls are skipped
  here. On a Pico they queue up and can end in "RuntimeError: schedule queue full".
- [ ] **Callback error printout.** The traceback lines are modelled on MicroPython's format; check the exact text
  (file name and frames) on a board.
- [ ] **Statement timing.** Each statement costs 1 µs, digitalWrite/digitalRead 4 µs, analogRead 112 µs. The 13 ADC
  clocks per conversion and the 50–200 kHz ADC clock (125 kHz on a 16 MHz Uno, so 104 µs) are from the ATmega328P
  datasheet; the rest is an estimate, since real loops depend on the compiler.
- [ ] **HC-SR04 echo delay.** The echo pulse starts 250 µs after the trigger ends (`ECHO_DELAY_US`). The datasheet
  confirms the 10 µs trigger and the 8 × 40 kHz burst (200 µs) but gives no figure for the delay.
- [ ] **analogWrite on pin 9 is about 490 Hz.** Pins 5 and 6 are about 980 Hz. Only the duty is simulated, so this is in the text only.
- [x] **Servo pulses** follow the Arduino Servo library (544 µs = 0°, 2400 µs = 180°, 1500 µs at attach): `src/Servo.h`.
  How far a real SG90 turns at those pulses varies; the project text says "about 0.5 ms … about 2.4 ms".
- [ ] **Motor project text:** "a small motor wants well over 100 mA" is a typical small hobby motor, not a datasheet
  value. The pin limits in the same text (20 mA safe, 40 mA at most) are verified (Uno section).
- [ ] **Distance maths** in the sketch: `duration * 0.0343 / 2` (343 m/s at 20 °C), printed with 2 decimals like `Serial.print(float)`.
- [ ] **Night light threshold** of 200 on A0 is a choice for this simulated photoresistor and 10 kΩ divider, not a standard value.
- [x] Arduino `map()` uses long integer maths and truncates; `int` is 16-bit and wraps on overflow; `Serial.print(float)` defaults to 2 decimals; `HEX` prints upper case: ArduinoCore-avr `WMath.cpp` and `Print.cpp`.
- [x] `digitalWrite(pin, HIGH)` on a pin in INPUT mode turns on its pull-up; `pulseIn` default timeout is 1 second: ArduinoCore-avr `wiring_digital.c` and `wiring_pulse.c`.

### Raspberry Pi Pico in the simulator (`sim/pico.ts`)
Checked against the RP2040 datasheet (table 646 and the PADS_BANK0 reset values) and the Pico datasheet (sections
2.1, 4.2–4.4):
- [x] VIH min 2.0 V, VIL max 0.8 V at IOVDD 3.3 V; pull-up and pull-down 50–80 kΩ (we use 65 kΩ); at most 50 mA
  sourced by all GPIO together; voltage on a pin at most IOVDD + 0.5 V; drive strength 4 mA after reset.
- [x] 3V3 pin: keep the load under 300 mA. ADC_VREF is the 3.3 V through 201 Ω. 3V3_EN is pulled to VSYS by
  100 kΩ and switches the board off when grounded. RUN has a ~50 kΩ pull-up and resets the chip when grounded.
- [x] Pinout (pin numbers and names) and GP25 = the on-board LED (pico-sdk `PICO_DEFAULT_LED_PIN`).
- [ ] **Output resistance 170 Ω.** Taken from the datasheet's worst case (VOH ≥ 2.62 V at 4 mA). Real pins are
  usually stronger, so LEDs may be a little brighter than simulated. The datasheet gives no typical I–V curve.
- [ ] **Per-pin warning at 4 mA and "too much" at 12 mA.** 4 mA is the reset drive setting and 12 mA the strongest
  setting; the datasheet gives no absolute per-pin limit, only the 50 mA total.
- [ ] **VBUS → VSYS Schottky drop 0.3 V.** The datasheet says "minus the Schottky diode drop" without a figure.
- [ ] **AGND is treated as GND.** The datasheet describes a separate analog ground plane ending at this pin and says it
  can be joined to digital ground; check the Pico schematic for how it is tied on the board.
- [ ] **Short-circuit limits.** VBUS over 500 mA (a USB 2.0 port) or 3V3 over 1 A counts as a short. The RT6150's
  own current limit is not modelled.
- [ ] **Unconfigured pins are high-impedance inputs.** After reset the RP2040 pads have the pull-down on (PDE = 1),
  but MicroPython clears the pulls whenever a pin is set up, so this only matters for pins the program never touches.
- [ ] **On-board LED** is not part of the circuit solve (its resistor value isn't in the datasheet text); the board
  model shows it lit from the pin setting.
- [ ] **Height on the breadboard.** In Wire the Pico stands on 2.5 mm header spacers (a common 0.1" male header);
  the header's exact spacer height varies by maker.
- [ ] **Pico project LEDs** get about 3.7 mA through 220 Ω at the 170 Ω worst-case pin strength, so they look dim
  next to the Uno's. A real Pico's stronger pins give a little more (see "Output resistance" above).

### MicroPython interpreter (`sim/micropython/`)
Checked against MicroPython's source on GitHub (master, December 2026):
- [x] `Pin(id, mode, pull)` sets the pulls every time it configures a pin, so no pull means none
  (`ports/rp2/machine_pin.c`); `Pin("LED")` is GP25 (`boards/RPI_PICO/pins.csv`); pins 0–29 are valid.
- [x] PWM only starts once both a frequency and a duty are set; `duty_u16` above 65535 is limited to 65535;
  "freq too small" / "freq too large" errors; `deinit()` stops the whole slice; two pins share a slice's frequency
  (`ports/rp2/machine_pwm.c`, rp2 quick reference: 8 Hz to 62.5 MHz).
- [x] `ADC(n)` with n in 0–4 is a channel, anything else a pin, and a pin without an ADC raises "Pin doesn't have
  ADC capabilities"; `read_u16` = raw << 4 | raw >> 8 (`ports/rp2/machine_adc.c`).
- [x] Floats are single precision on rp2 (`MICROPY_FLOAT_IMPL_FLOAT`) and print with the shortest round-trip digits
  since v1.26 (`py/formatfloat.c`, `MP_FLOAT_REPR_PREC`); v1.25 and older print fewer digits.
- [x] `time.ticks_*` wrap at 2^30 (`MICROPY_PY_TIME_TICKS_PERIOD`); `machine.freq()` = 125 MHz.
- [x] Dictionaries are MicroPython hash tables, not insertion-ordered (`py/map.c`, `py/objdict.c`): a literal
  starts with one slot per item (`BUILD_MAP n` in `py/compile.c`/`py/vm.c`), `{}` and `dict()` with none; the table
  grows only when full, through `hash_allocation_sizes`; deleting leaves a tombstone unless the next slot is empty;
  `popitem()` takes the first filled slot. String hashes are djb2 `& 0xff` (rp2 sets `MICROPY_QSTR_BYTES_IN_HASH`
  to 1, `py/qstr.c`), small ints hash to themselves, floats use `mp_float_hash`. Views print as `dict_keys([…])`.
- [x] `machine.Timer` on rp2 (`ports/rp2/machine_timer.c`): only id -1 ("Timer doesn't exist" otherwise); settings
  are keyword-only; mode defaults to PERIODIC (ONE_SHOT = 0, PERIODIC = 1); period in ticks of `tick_hz`
  (default 1000) or `freq=` (period = 1 000 000 / freq µs, at least 1 µs); prints as
  `Timer(mode=…, tick_hz=1000000, period=<µs>)`; the callback gets the Timer.
- [x] `Pin.irq(handler=None, trigger=IRQ_FALLING | IRQ_RISING, hard=False)` (`ports/rp2/machine_pin.c`,
  `shared/runtime/mpirq.c`): IRQ_FALLING = 4, IRQ_RISING = 8 (pico-sdk `GPIO_IRQ_EDGE_*`); called with no
  arguments it only returns the irq object; the handler gets the Pin; `flags()` gives the edge that fired.
  Soft callbacks are queued (`mp_sched_schedule`) and run with `mp_call_function_1_protected`, which prints an
  uncaught error and carries on (`py/scheduler.c`).
- [ ] **Dict order on a real Pico.** The order follows the source above, but has not been checked on a board.
  Keys that are None, tuples or objects hash from memory addresses on a Pico, so their order here is a stand-in.
  Ints of 2^30 or more are big ints on a Pico, hashed differently.
- [ ] **Interrupt timing.** Pins are checked for edges every 1 ms of virtual time (and right after the program
  changes a pin). A real RP2040 sees edges within microseconds, so pulses shorter than 1 ms can be missed here.
  Button bounce isn't simulated, so one press is one edge.
- [ ] **A timer slower than its callback.** If a callback takes longer than the period, missed calls are skipped
  here. On a Pico they queue up and can end in "RuntimeError: schedule queue full".
- [ ] **Callback error printout.** The traceback lines are modelled on MicroPython's format; check the exact text
  (file name and frames) on a board.
- [ ] **Statement timing.** Each statement costs 10 µs of virtual time, an estimate for MicroPython bytecode on a
  125 MHz RP2040. Only programs that busy-loop without sleeping notice it.
- [ ] **Temperature channel** returns the reading for 0.706 V (27 °C in the RP2040 datasheet's formula). The real
  sensor varies from chip to chip.
- [ ] **PWM pulses as a servo angle.** Frequencies 40–330 Hz with 400–2600 µs pulses are shown as a servo angle,
  using the same 544–2400 µs scale as the Arduino Servo library. Real servos differ a little.
- [ ] **Error wording.** Exception names and the first words follow MicroPython (for example "name 'x' isn't
  defined"); the extra beginner help after them is ours.

### Glossary (`data/glossary.ts`)
- [ ] "A typical small LED runs at 10 to 20 mA". This is true for common 5 mm indicator LEDs, but confirm the wording against a typical LED datasheet before Phase 6 uses it in the simulator.
- [x] Uno analog input: 0–5 V maps to 0–1023 (10-bit ADC with the default 5 V reference, per the ATmega328P datasheet and the Arduino `analogRead` reference).

## Verified
- [x] **Uno outline, mounting holes, all 32 header pin positions, USB-B and barrel-jack envelopes.**
  Source: KiCad footprint `Arduino_UNO_R3_WithMountingHoles` (KiCad/kicad-footprints, Module.pretty),
  shifted by (+27.94, +2.54) mm to a lower-left origin. Pad → pin name mapping from the KiCad
  `MCU_Module` symbol for Arduino UNO R3. Includes the 160-mil gap between D7 and D8.
- [x] **Uno specs.** ATmega328P at 16 MHz, flash 32 KB with 0.5 KB bootloader (`maximum_size=32256`),
  SRAM 2 KB: ArduinoCore-avr `boards.txt`. EEPROM 1 KB (`E2END 0x3FF`), RAM end `0x8FF`: avr-libc `iom328p.h`.
- [x] **Uno pin roles.** PWM on 3, 5, 6, 9, 10, 11; SPI SS 10, MOSI 11, MISO 12, SCK 13; I2C SDA = A4 (18),
  SCL = A5 (19), also on the two pins next to AREF; LED_BUILTIN 13; external interrupts on 2 and 3;
  20 digital pins in total (D0–D13 + A0–A5): ArduinoCore-avr `variants/standard/pins_arduino.h`.
