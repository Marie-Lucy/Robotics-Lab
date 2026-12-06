# Robotics Lab — Progress

New session? Read this file first, then VERIFY.md, then continue with **Next**.

## Phases completed
- **Phase 0. Skills setup** ✅
  Installed into `.claude/skills/`:
  - From CloudAI-X/threejs-skills @ `0e18186`: threejs-fundamentals, threejs-geometry, threejs-materials,
    threejs-lighting, threejs-shaders, threejs-postprocessing, threejs-interaction, threejs-performance,
    threejs-react-three-fiber (MIT license copied into each folder)
  - From anthropics/skills @ `6e83444`: frontend-design, webapp-testing (upstream LICENSE.txt kept)
- **Phase 1. Project setup, brand theme, animation system, landing page** ✅
  - Next.js 16.5 (App Router, Turbopack) + TS. Exact versions: three 0.186.0, @react-three/fiber 9.8.2,
    drei 10.7.9, @react-three/postprocessing 3.2.2 (postprocessing 6.39.6), zustand 5.1.0, motion 14.14.0,
    tailwindcss 4.3.3, React 19.3.1. Peer dependencies checked (fiber needs React <19.4).
  - Brand tokens in `app/globals.css` (`@theme`): navy, navy-2, lab background, glass utility, copper,
    light copper, danger, and pin-layer colours (GPIO pink, analog purple, comm blue, power red, ground).
  - Fonts via next/font: Plus Jakarta Sans (`--font-jakarta`), JetBrains Mono (`--font-jetbrains`).
  - Motion system (`lib/motion.ts` + `components/ui/*`):
    - `CopperButton`: copper trace draws around the border on hover, spark pulse on press.
    - `ModeTabs`: copper "current" dot slides along an underline trace with via pads.
    - `TraceProgress`: fill with drifting current highlight and a glowing leading edge.
    - `StepCheck`: checkmark draws itself in, then an LED switches on.
    - `GlassPanel`: fade and slide in, blur to sharp. Stagger variants for card lists.
    - `MotionConfig reducedMotion="user"` at the root. The CSS current-flow animation is off under reduced motion.
  - Landing `/`: glass hero card, headline, Explore/Build/Wire buttons (link to `/lab?mode=…`),
    PCB trace canvas background (procedural, ~30fps, pauses when hidden, off screen or `sceneBusy`, static
    under reduced motion), rotating Pi 4 + Uno preview models on a lathe pedestal, modes overview, board list.
  - 3D groundwork: `models/shared/` (mm units, PCB outline extrusion with holes, cached PBR material library,
    instanced `PinHeader`), `components/three/LabEnvironment` (RoomEnvironment + PMREM), simplified
    `models/preview/UnoPreview` and `Pi4Preview` built from real board dimensions.
  - `/lab`: mode tabs synced to `?mode=` and the Zustand store, with placeholder panels per mode.
  - `/learn`: the full beginner glossary (10 terms) as text. The mini 3D illustrations come later.
  - `/styleguide` (noindex): interactive demo of every motion component.
  - `/dev/models` (noindex): fixed top / three-quarter / close-up cameras for the screenshot self-check.
  - Footer: "Every 3D model on this site was generated in code."
  - VERIFY.md and README.md created.

- **Phase 2. Procedural Arduino Uno R3 + Explore mode** ✅ (waiting for the user's realism review)
  - `data/types.ts`, `data/boards.ts`: Uno spec with all 32 header pins at KiCad positions, plain-English tips,
    roles, counts, memory, "good for" and the microcontroller-vs-computer explainer.
  - `models/boards/unoLayout.ts` (exact outline/holes/headers/connectors + approximate parts),
    `unoArtwork.ts` (CanvasTexture colour / roughness / clearcoat maps with and without silkscreen),
    `ArduinoUno.tsx` (PBR board, every part wrapped in `<Part id>` for hover).
  - `models/components/`: UsbB, BarrelJack, DipChip (instanced legs, socket, marking), SmdParts (QFN, SOIC,
    SOT-223, SOT-23, HC-49 crystal, SMD electrolytic, tact switch, instanced passives, emissive LEDs).
  - Explore mode (`components/lab/explore/`): CameraControls with damped orbit and aspect-aware home fit,
    double-click to focus (with DoF), AccumulativeShadows, N8AO, Bloom only on lit LEDs (threshold 1.1),
    ACES tone mapping, PerformanceMonitor low mode. Instanced invisible pin hit boxes, hover tooltips for
    every pin and part, tap-to-dock tooltip on touch, layer toggles (silkscreen, pin labels, power, ground,
    GPIO, analog, comm), "What is GPIO?" pulse highlight, spec card. L LED blinks like the factory sketch.
  - Landing hero now uses the full Uno model. `UnoPreview` removed.

- **Phase 3. The remaining 7 boards + Explore carousel** ✅
  - Specs in `data/specs/*.ts` (Mega 86 pins, Nano 30, Pi 4 40, Pico 43 incl. debug pads, ESP32 38,
    NodeMCU 30, micro:bit 25 edge pins), exported through `data/boards.ts` as `BOARDS` and `BOARD_ORDER`.
    Each has chip, clock, logic voltage, counts, memory, "good for", explainer and a `gpioNote`.
  - Models, one file each in `models/boards/`: ArduinoMega, ArduinoNano, RaspberryPi4, RaspberryPiPico,
    Esp32DevKitC, NodeMcuEsp8266, MicroBit. Registry `models/boards/index.ts` (`BOARD_MODELS`: model,
    pin-top height, lift above the bench, pin hit box).
  - Shared: `models/shared/artwork.ts` (`boardTextures` builds colour/roughness/metalness/clearcoat maps
    from traces/metal/silk callbacks), `BoardPcb`, `At`/`FACE` placement, bottom-mounted headers with
    solder joints; new connectors (USB-C, micro/mini USB, micro HDMI, audio, RJ45, dual USB-A, FFC),
    TQFP chips, shield cans, heat-spreader chips, inductors, SMD crystals.
  - Explore: board carousel (radio group, arrow keys, scroll-snap, remembered in localStorage), camera
    framing from board size, per-pin marker and hit sizes (pads or spacing), pin labels for rows and
    columns placed away from the neighbouring row or the board centre, tooltips/spec card/GPIO card per board.
  - Landing hero now uses the full Pi 4 model; `models/preview/` removed.
  - Self-check screenshots: 3 angles for every new board, Explore with all layers for all 8 boards, mobile.

- **Phase 4. Build mode: snapping parts and the soldering mini game** ✅
  - Plans in `data/build.ts` (`BUILD_PLANS`): the big parts of each board as tray steps with a "what this does"
    card, which side gets soldered (`bottom`, `top` or `none`), an intro, an optional "it's alive" line, and
    added headers for the Pico. Uno 13 steps/32 joints, Mega 11/86, Nano 6/30, Pi 4 15/40, Pico 7/40,
    ESP32 8/38, NodeMCU 8/30, micro:bit 4 parts and no soldering.
  - Progress per board in `store/useBuildStore.ts` (placed parts, joint states `good`/`cold`, sound on/off),
    saved in localStorage.
  - Assembly layer for the existing models (`models/shared/assembly.tsx`): every `<Part>` registers itself, so
    Build can hide unplaced parts, drop them in with a springy bounce, and leave the factory solder off.
    Footprints are measured from the real model (bounding boxes), so they always match.
  - Placing (`components/lab/build/`): drag from the tray (mouse or touch), or tap a part then tap the board,
    or press Enter to place it (keyboard). Wrong spots bounce back with a hint ("a bit further towards the
    back edge") and the right footprint pulses. A copper ripple and a click sound on a snap.
  - Soldering (`SolderLayer.tsx`, `Effects3D.tsx`): the board flips over for underside joints. A procedural
    iron follows the pointer; hold on a pad and the tip glows, smoke puffs rise and a shiny lathe-cone fillet
    grows over 0.8 s. Let go early = dull, lumpy cold joint that can be redone. Pulsing copper rings mark the
    pads still to do (bigger on hover). Hold and slide along a row to solder several. Counter "x/32 joints".
    "Solder the rest for me" after 8 good joints.
  - Done: power LED (or the board's own LED / display) lights with bloom, copper-and-navy confetti
    (instanced, skipped under reduced motion), "It's alive!" card.
  - Phones: the panel is a compact bottom sheet; picking a part slides the board up into view.
  - Sounds are synthesised with WebAudio (`lib/sfx.ts`), no audio files. Toggle in the stage.
  - Shared stage pieces moved to `components/lab/stage/stage.tsx` (bench, camera framing, glide rig),
    used by Explore and Build. The camera now glides between framings.
  - Self-check: the full flow (bare board, miss, snap, all parts, flip, good + cold joints, done) run on all
    8 boards with real pointer drags, plus the mobile tap-to-place flow at 390 × 844.

- **Phase 5. Wire mode: breadboard, parts, wires, simulator, current flow** ✅
  - Simulator in `sim/` (pure TypeScript, tested with `npm test`, 34 tests):
    - `breadboard.ts`: the 400 holes of a half-size breadboard, which strip each hole belongs to (columns
      a–e / f–j, four power rails in groups of 5), hover descriptions.
    - `parts.ts`: every part's legs (grid offsets), default values, tips, resistor colour bands, LED models.
    - `uno.ts`: the Uno pin model (output resistance, pull-up, limits, logic thresholds, PWM pins, servo pulse).
    - `mna.ts`: a small DC solver (modified nodal analysis) with straight-line diodes and an NPN transistor
      that iterates its on/off/active/saturated states.
    - `simulate.ts`: builds the netlist from strips + wires + parts, checks continuity, solves, and returns
      per-part current/brightness/speed/angle, per-pin voltage/digitalRead/analogRead, the current on every
      wire, and friendly warnings (no resistor on an LED → "This would burn out your red LED… Add a 220 Ω
      resistor in series", LED backwards, both legs in one strip, short circuit, pin over 20/40 mA, motor on
      a pin, missing flyback diode, floating input, resistor power, 3.3 V and USB limits).
  - Parts, one file each in `models/wire/`: breadboard (canvas texture with labels and rail stripes), LED
    (5 colours, glows with the real current), resistor (220 Ω/330 Ω/1 kΩ/10 kΩ, correct bands), 1N4001 diode,
    pushbutton (hold to press), 10 kΩ potentiometer (turnable), photoresistor (light slider), PN2222A
    transistor, HC-SR04 (distance slider), DC motor with leads (spins with the current), SG90 servo (horn
    follows the angle), Dupont jumper wires (TubeGeometry arcs, 8 colours).
  - Wire mode UI (`components/lab/wire/`, `store/useWireStore.ts`): parts bin, ghost preview with copper leg marks
    (rose where a leg can't go), click a hole to place, R to rotate, Wire tool (click start, click end; Uno header
    pins work too), select to inspect/rotate/move/remove, Delete and Esc keys, hover a hole to light up
    every hole it is joined to, Pins panel (USB power, pinMode, HIGH/LOW, analogWrite, servo angle,
    readouts), Checks tab with the warnings, short-circuit banner that cuts the power, 6 examples (LED +
    resistor, button input, dim an LED, motor + transistor, servo, distance sensor), saved in localStorage.
  - Current flow: glowing beads ride along the wires and through the parts from + to −, faster with more
    current, frozen under reduced motion. Toggle in the stage.
  - Phones: the panel is a bottom sheet; picking a part slides the breadboard into view.
  - Self-check: 3-angle screenshots of every part (`/dev/models?model=wire`), all 6 examples, an end-to-end
    run (place an LED, wire it straight to 5V/GND → burn warning; add a 5V–GND wire → short banner),
    mobile at 390 × 844, production build console check.

- **Phase 6. Guided projects with a code interpreter** ✅
  - `sim/arduino/`: a small Arduino C++ interpreter written for this site.
    - `lexer.ts` (numbers with suffixes, hex/binary, strings, chars, `#include`, simple `#define`),
      `parser.ts` (typed C++ subset: globals, functions, if/else, while, do, for, break/continue, arrays,
      casts), `errors.ts` (friendly errors, "did you mean …"), `interpreter.ts` (static checks, then a
      generator-based runner with a virtual clock in µs).
    - Supported: pinMode, digitalWrite, digitalRead, analogRead, analogWrite, delay, delayMicroseconds,
      millis, micros, pulseIn, map, constrain, min, max, abs, random, maths, Serial.begin/print/println,
      Servo (attach, write, writeMicroseconds, read, detach). Anything else gets a clear message that lists
      what is supported. int is 16-bit and overflows like on the Uno; float prints with 2 decimals.
    - Arduino-accurate details: digitalWrite HIGH on an input turns on the pull-up (with a note), the Servo
      library's 544–2400 µs pulses, analogWrite on pins 9/10 while a servo is attached is an error, pulseIn
      needs a ≥ 10 µs trigger pulse and times out after 1 s, Serial is limited by the baud rate.
  - `sim/sketchIO.ts`: digitalRead, analogRead and pulseIn ask the circuit simulator what the pin really sees.
  - `sim/projectCheck.ts`: build steps are checked by connections, not exact holes. A step counts when every
    group of Uno pins, rails and part legs the target joins is joined on your breadboard. Resistors, motors,
    photoresistors and potentiometers may be turned round; LEDs, diodes, the transistor and modules may not.
  - `data/projects.ts`: the 7 projects (blink, button, dimmer, night light, distance sensor, DC motor through a
    transistor, servo sweep). Each has a target circuit, build steps, a real sketch, try-this ideas and a
    "watch" check that ticks when the circuit really behaves (LED flips, follows the button, brightness
    changes, light/dark, distance printed, motor spins and stops, servo reaches both ends).
  - Projects mode (`/lab?mode=projects`, `?project=<id>`): project picker, step list with a copper ghost
    preview of the next part or wire and pulsing target holes, "Place it for me", "Build it all for me",
    "Show full wiring", "Start over". Code tab: editor with highlighting, line numbers, the error line in rose,
    Tab/Enter indentation, Reset code. Run / Stop / Upload again. Serial Monitor with Clear. Big live readout
    for the knob, light and distance projects. The LED blinks with bloom, the motor spins, the servo sweeps.
  - `lib/sketchRunner.ts`: runs the sketch in real time on requestAnimationFrame (at most 250 ms per frame, so
    a hidden tab pauses instead of jumping), stops on power loss or a short circuit, Stop puts every pin
    back to an input.
  - Each project has its own breadboard in localStorage (`wire:project:<id>`), separate from free Wire mode.
    Edited code and completed projects are saved too.
  - Tests: 76 (interpreter, project circuits and steps, and each project's sketch running on its circuit).
  - Self-check: all 7 projects built and run in the browser, a compile error and an unsupported function,
    the edited-while-running notice, switching modes keeps the boards apart, mobile 390 px, production build,
    ghost preview from 3 angles.

- **Phase 7. Recording mode and cinematic shots** ✅
  - "Record" button next to the lab mode tabs opens the recording studio (`components/lab/studio/`): a full-screen
    scene over the lab, with its own canvas. The mode's own 3D view unmounts meanwhile, so only one WebGL context runs.
  - One toggle hides every piece of UI (button or H). Double-click or H brings it back, Esc too (Esc again closes).
    The cursor hides with the UI. A short hint shows for 1.6 s after hiding.
  - Cinematic orbit (key 1): a slow 36 s loop around the current board in Explore/Build, or around your circuit
    in Wire/Projects. It starts on its own, except under reduced motion, where it waits for a press.
  - Preset shots, about 3 s each, played once and held on the last frame (keys 2–6, Space replays):
    chip drop (the current board's main chip drops onto its footprint, a copper ripple, then the power LED),
    solder joint (an iron flows four joints on an Arduino Nano header, with smoke), LED blink (the Blink
    project's LED, lit low-key so its glow carries the frame), motor spin (the DC motor project spins up through
    the transistor), board carousel (the eight boards on a turntable, starting with the current one).
    "Play all" chains the five presets (about 17 s).
  - 9:16 frame (button or V): the canvas itself becomes a centred 9:16 frame, so the framing adapts to it. Every
    shot camera fits its subject to the narrower side of the frame.
  - Full screen button (Fullscreen API, hidden where unsupported).
  - Shots run on their own clock (`studioClock`), advanced at most 1/20 s per frame, so slow frames never skip
    part of a shot. Cameras are scripted per shot from that clock; post: N8AO, bloom, depth of field on the
    close-ups, vignette, ACES.
  - LED and motor states in the shots come from the real circuit simulator (13 mA through 220 Ω; motor speed
    from the transistor circuit).

- **Phase 8. Polish, performance, accuracy, README and deploy readiness** ✅
  - Performance: the 3D views start in their light mode on software WebGL (`lib/gpu.ts`), and the landing hero
    shows one still frame there. Lighthouse (desktop preset, production build, this environment's SwiftShader):
    `/learn` 100; `/` 68 and `/lab` 61, both held back by the CPU drawing WebGL. Accessibility, best practices and
    SEO are 100 on all three pages.
  - Fixed: copper text contrast (`copper-deep` is now #8f5226, 4.9:1 on light copper), the footer jumping on
    `/lab` as the lab rendered (CLS 0.1 → 0).
  - Accuracy pass against official sources reachable from here (all on GitHub): the Uno's electrical limits,
    clock parts and supply limits; Servo library pulse widths; the ESP8266 A0 range; the Pi 4 GPIO count.
    Changes: the 3V3 warning now triggers at 50 mA, the documented limit (it was 150 mA); NodeMCU A0 reads
    about 0–3.2 V (it said 3.3 V); the ESP32 analog tip no longer quotes an unverified range.
  - Second accuracy pass with the manufacturers' datasheets (a "robotics-lab" cloud environment now allows those
    hosts): ATmega328P, PN2222A, HC-SR04, Uno Rev3 schematic, ESP32 and ESP8266EX datasheets, DevKitC V4 drawing,
    Pico datasheet, Pi 4 mechanical drawing. Fixes: ESP8266 RAM is about 50 KB free (it said 80 KB), the ESP32
    ADC tip gives the 0.15–2.45 V range, the ESP32-DevKitC model uses the exact 48.26 × 27.94 mm drawing values,
    the Pi 4 USB ports moved 0.25 mm, and the motor project says the E-B-C order is for the PN2222A.
  - Site icons are rendered in code (`app/icon.tsx`, `app/apple-icon.tsx`); the template favicon is gone.
  - README: what's inside, deploy steps including the production branch, performance notes. `engines.node >= 20`.
  - No console errors on any page or mode, on desktop and on an iPhone-sized screen; no sideways scrolling.

- **After Phase 8: undo and redo in Wire and Projects** ✅
  - Undo and Redo buttons in the stage toolbar, Ctrl/⌘+Z and Ctrl/⌘+Shift+Z (or Ctrl+Y). Up to 100 steps per
    breadboard. Everything that changes parts, wires or hand-set pins is a step, including Clear, examples and
    "Place it for me". Moving a part (pick up, put down) is one step; a burst of knob or slider changes is one step.
  - Switching boards (free Wire, each project) starts a fresh history. Tests: `store/__tests__/wireUndo.test.ts`.

- **MicroPython, step 1: the engine (simulator + interpreter)** ✅
  - The simulator takes a board profile (`sim/controller.ts`): the Uno (`UNO` in `sim/uno.ts`, unchanged
    behaviour) or a Raspberry Pi Pico plugged into the breadboard (`picoController(col)` in `sim/pico.ts`, pin 1
    in row h, pin 40 above it in row c). Pico numbers come from the RP2040 and Pico datasheets: 3.3 V logic,
    VIH 2.0 V / VIL 0.8 V, 50–80 kΩ pull-up and pull-down, 4 mA drive (VOH ≥ 2.62 V), 50 mA for all pins,
    3V3 pin up to 300 mA, VSYS through a Schottky diode, 3V3_EN or RUN to GND switches the board off, 5 V on a
    pin is flagged as damage. The ADC is 12-bit, scaled to `read_u16` exactly like MicroPython.
  - New pin setting `pulldown` (the Pico has internal pull-downs).
  - `sim/micropython/`: a MicroPython interpreter (lexer with indentation, parser, runtime) with the same
    run-by-frames design as the Arduino one. Language: ints, single-precision floats (printed like MicroPython
    1.26+), strings, f-strings, `format` and `%`, lists, tuples, `range`, comprehensions, `if/elif/else`,
    `while`/`for` (with `else`), `def` with defaults and keywords, `global`, `lambda`, `try/except/finally`,
    `raise`. Modules: `machine` (Pin with IN/OUT/OPEN_DRAIN, PULL_UP/PULL_DOWN, value/on/off/toggle/init and
    `Pin("LED")`; PWM with freq/duty_u16/duty_ns/deinit, 50 Hz pulses become a servo angle; ADC with read_u16,
    including the temperature channel), `time`/`utime`, `math`, `random`. Behaviour follows MicroPython's
    rp2 port source (pull handling, PWM starts only with a frequency and a duty, ADC channel rules, error texts).
  - Friendly errors with line numbers: NameError with "did you mean", missing imports, `true` vs `True`,
    missing colon, `=` in an if, indentation problems, `print "x"`, text + number, `led.value = 1`, wrong ADC
    pin, `time.sleep(500)` meaning milliseconds, and more.
  - Tests: `sim/__tests__/pico.test.ts` (12) and `sim/__tests__/micropython.test.ts` (17), 110 in total.

- **MicroPython, step 2: the Pico in Wire and Projects** ✅
  - Wire has a board picker (Arduino Uno / Raspberry Pi Pico), remembered between visits. Each board has its own
    saved breadboard and examples (Pico: LED on GP15, button with a pull-up).
  - The Pico stands in the breadboard on two 20-pin male headers (`sim/bench.ts`, `PICO_COL = 1`): pins 1–20 in
    row h of columns 1–20, pins 40–21 in row c. Rows c–h of those columns are taken (nothing can be placed or wired
    there, with a hint why); rows a, b, i and j reach the pins through their strips, and columns 21–30 are free.
    Hovering a hole names the Pico pin it reaches. The board LED (GP25) lights from the pin setting.
  - The Pins tab speaks MicroPython for the Pico (`Pin.IN`, `PULL_UP`, `PULL_DOWN`, `Pin.OUT`, `duty_u16`, 0/1 at
    3.3 V, `value()` and `read_u16` readings); GP25 is always listed.
  - Projects are grouped by board. Four Pico projects: blink the board LED (no wiring), button with
    `Pin.PULL_UP` lighting an LED, PWM fade, potentiometer with `ADC(26).read_u16()`. Step checks treat a strip
    that holds a Pico pin as that pin, and all Pico GND pins as one.
  - The runner runs `PyProgram` for Pico projects. A program that runs off its last line ends with a "finished"
    note and keeps its pins, as a real Pico does. Messages name the board ("The Pico lost power…").
  - Code editor: Python highlighting (comments, strings, keywords, `Pin`/`PWM`/`ADC`, `True`/`OUT`/`PULL_UP`),
    4-space Tab, and Enter indents after a line ending in `:`. The output box is called "Shell output" for the Pico.
  - Tests: Pico examples, the four projects end to end, step checks with another GND pin or the wrong GPIO, and
    the blocked holes (`store/__tests__/wirePico.test.ts`); 126 in total. Screenshots of the Pico on the
    breadboard from 3 angles.

- **MicroPython, step 3: dictionaries, `machine.Timer` and `Pin.irq`** ✅
  - Dictionaries (`sim/micropython/dict.ts`): `{}` and `{k: v}` literals, `dict()` (pairs or `name=value`),
    `d[k]` get/set/`del`, `in`, `len`, loops over keys, `keys()`/`values()`/`items()` views, `get`, `pop`,
    `popitem`, `setdefault`, `update`, `clear`, `copy`, `==` and `|`. They keep MicroPython's own hash-table order
    (py/map.c, djb2 string hashes cut to one byte on rp2), so `{'a': 1, 'b': 2, 'c': 3}` prints
    `{'c': 3, 'a': 1, 'b': 2}` as on a Pico. KeyError names the key; a list as a key, sets and dict
    comprehensions get clear messages.
  - `machine.Timer` (ports/rp2/machine_timer.c): only the virtual timer `Timer()`/`Timer(-1)`; `init(mode=…,
    period=…, tick_hz=…, freq=…, callback=…)`, `deinit()`, `PERIODIC`/`ONE_SHOT`, the same printed form.
  - `Pin.irq(handler, trigger, hard)` with `IRQ_FALLING` (4) and `IRQ_RISING` (8), `irq().flags()` and
    `irq().trigger()`; `irq(None)` switches it off. Pins are checked for edges every 1 ms of virtual time and
    straight after the program changes a pin, so an output wired to an input works too.
  - Callbacks run like MicroPython's soft scheduler: between two lines of the main program or during a sleep,
    one at a time, never inside another callback. An error in a callback is printed in the shell and the
    program carries on. When the program reaches its end, timers and interrupts keep running until Stop.
  - Editor highlighting knows `Timer`, `dict`, `PERIODIC`, `ONE_SHOT`. Tests: dictionaries, timers and
    interrupts in `sim/__tests__/micropython.test.ts` (28 there), 137 in total.

- **Deploy + performance pass 1** ✅
  - Deployed on Vercel from `main` (robotics-lab-lilac.vercel.app). Lighthouse on `/lab?mode=projects` with a
    real GPU, before this pass: Desktop 69 (FCP 0.4 s, LCP 1.2 s, TBT 650 ms, CLS 0); Mobile 43 (LCP 6.7 s,
    TBT 4,890 ms). Accessibility, best practices and SEO 100.
  - Fix 1: `/lab?mode=X` mounted Explore for ~200 ms first (the store defaults to explore and the URL effect
    ran after paint), which also started loading Explore's 3D chunk. `LabShell` now shows the URL's mode from
    the first render.
  - Fix 2: drei's AccumulativeShadows re-bakes on every render of itself, and with `temporal={false}` the
    whole bake (32–48 passes x 6 shadow lights) ran in one long task, again on every parent re-render.
    New `components/three/SoftShadows.tsx`: memoised (re-bakes only on its `key`) and temporal (one pass per
    frame, the shadow fades in). Used by Explore, Build and Wire.
  - Fix 3: `components/three/ShaderWarmup.tsx`, last child of every Canvas: pauses the loop, compiles all scene
    shaders with `renderer.compileAsync` (KHR_parallel_shader_compile where available, which real GPUs in
    Chrome have and SwiftShader does not), then resumes. Post-processing shaders still compile on frame one.
  - Measured here (SwiftShader, so only relative): no Explore flash; the first long task split in two.
    Re-measure with Lighthouse on Vercel after merging.

- **Robustness, sharing and mobile pass** ✅
  - No WebGL (hardware acceleration off, locked-down computers): three threw while creating the renderer and
    the whole page became Next's error screen, the landing too. `components/three/SceneBoundary.tsx` wraps every
    scene: the lab shows a "This browser can't show 3D" card in the scene frame with every panel still working;
    the landing hero keeps its placeholder. Checked with Chromium's WebGL switched off on /, Explore, Build, Wire.
  - Link previews and search: `lib/site.ts` (SITE_URL from NEXT_PUBLIC_SITE_URL, else Vercel's
    VERCEL_PROJECT_PRODUCTION_URL), `metadataBase`, Open Graph and Twitter card metadata, `app/opengraph-image.tsx`
    (1200x630, drawn in code), `app/robots.ts` (hides /dev/ and /styleguide), `app/sitemap.ts` (/, /lab, /learn).
  - Branded `app/not-found.tsx` (404) and `app/error.tsx` (runtime errors; Next 16 passes `retry`, not `reset`).
  - Phones and low-end machines start the lab scenes in light mode (`startsLow` in `lib/gpu.ts`: touch screen under
    820 px, or both <=4 cores and <=4 GB). Light mode is now 1.5x pixel ratio except on software WebGL (1x), so
    phones stay sharp. Studio and the hero are unchanged.

- **Vercel Analytics + Speed Insights** ✅ (switch both on in the Vercel project dashboard)
  - `components/site/VercelInsights.tsx` in the root layout loads Vercel's plain scripts
    (`/_vercel/insights/script.js`, `/_vercel/speed-insights/script.js`), lazyOnload, only when `VERCEL` is set.
    The npm packages were not used: `npm install @vercel/analytics` fails with ERESOLVE (its optional SvelteKit
    peer wants Vite 8, Vitest 3 has Vite 7).

## Next
- Re-run Lighthouse (Desktop and Mobile) on `/lab?mode=projects` and `/` after this pass reaches `main`.
- VERIFY.md: 37 items are still open, mostly estimated positions of small parts that no drawing gives (they need
  the boards' CAD files or measurements).

## Known issues
- Console warning `THREE.Clock: This module has been deprecated` comes from inside @react-three/fiber 9.8.2
  running on three r186, not from our code. It is a warning, not an error. Revisit if a newer fiber
  release fixes it.
- drei pulls a nested `three@0.170` through `stats-gl`. It is only loaded if we import drei's Stats/StatsGl,
  so avoid those (or use r3f-perf) to keep a single three.js copy.
- Non-header part positions on all boards are approximate (VERIFY.md). The Mega outline is a plain rectangle.
- micro:bit back side is only sketched (USB + battery socket).
- arduino.cc is blocked by this environment's network proxy. Uno data came from KiCad and ArduinoCore-avr on GitHub.
- Build: in Build mode the models' own factory solder joints are always hidden; the joints you see are the
  ones made in the mini game. Footprints follow the approximate part positions listed in VERIFY.md.
- Wire: undo history lives in memory only, so a reload starts a fresh history (the board itself is saved).
- Wire: the hint text mentions the R and Esc keys on phones too; there are Rotate and Select buttons for touch.
- The Pico always sits in columns 1–20 in Wire; it can't be moved. The micro:bit and the Pi are not planned for now.
- Python highlighting works line by line, so a triple-quoted string over several lines is only coloured on its
  first line.
- MicroPython: no I2C/SPI/UART, PIO, sets or classes yet; each gives a clear message. Whole numbers are limited to
  ±2^53 (a real Pico has unlimited ints).
- MicroPython: `hard=True` interrupts and timers run like soft ones (between two lines). Level interrupts are not
  simulated. A floating pin never fires an interrupt here (on a real Pico it can fire at random). An uncaught
  error in the main program stops everything, timers included; on a Pico the timers would keep running.
- Projects: the interpreter covers the Arduino subset listed above, not all of C++ (no String, switch,
  classes, pointers or function-like macros). Multi-line /* */ comments are only coloured on their first line.
- Projects that need a hand (button, knob, night light, distance) only tick their last step once you press,
  turn or slide the part; that is on purpose.
- Studio: the solder-joint shot always uses the Arduino Nano (top-side soldering keeps the close-up simple);
  the chip drop on the micro:bit drops its LED display, since it has no separate chip step in Build mode.
- Studio: recording itself is done with the user's screen recorder (OBS, QuickTime, the phone's recorder).
  There is no in-browser video export.
- Lighthouse performance above 80 on desktop could not be confirmed here: with software WebGL, `/` scores 68
  and `/lab` 61 because the CPU draws every frame. Check it on the Vercel preview with a real GPU.
- WebGL in this cloud environment is software-rendered (SwiftShader). Judge lighting and colour on the Vercel preview.

## Decisions
- Software WebGL (SwiftShader, llvmpipe, Microsoft Basic Render) is detected from the WebGL renderer string.
  There the 3D views start in light mode and the hero is a still frame. It is decoration, so nothing is lost.
- Primary buttons use **navy text on copper**: white on #C47A45 is only ~3.4:1 contrast. Navy is ~5:1.
- Kept Next 16 defaults `cacheComponents` + `partialPrefetching`. With Cache Components, hidden routes stay
  mounted in `<Activity>`, but effects (including the R3F canvas) are cleaned up, so WebGL contexts are released.
- Every 3D scene is wrapped in `SceneBoundary`; a new scene needs it too.
- Lab scenes bake shadows through `SoftShadows` (memoised, temporal) and every Canvas ends with `ShaderWarmup`.
  Keep both when adding a scene.
- The hero canvas mounts on `requestIdleCallback`, so the headline paints first (helps Lighthouse LCP). It renders
  with `frameloop="never"` when scrolled off screen.
- Scene units: 1 unit = 10 mm. Every board is modelled in mm from its drawing (`models/shared/units.ts`,
  `at(x, y, z)` helper with a lower-left board origin).
- Hero uses directional-light PCF shadows and no post-processing, to stay cheap on mobile. Bloom, AO and DoF
  arrive with the lab scenes.
- Lighting environment: RoomEnvironment at intensity 0.6 (hero) / 0.7 (Explore). Uno mask `#0b6f86`, Pi mask
  `#17652f`. Tune on the real GPU preview.
- The pmndrs EffectComposer turns off renderer tone mapping, so Explore adds an explicit ACES `ToneMapping` effect last.
- Bloom: threshold 1.1 and lit LEDs at emissiveIntensity 9, so nothing else blooms.
- Pin hover uses one invisible InstancedMesh of hit boxes enclosing each header pin (`instanceId` → pin).
  Handlers call `stopPropagation` so the header part underneath never steals the hover.
- Board data uses board-local mm with a lower-left origin, matching the KiCad footprint after the shift.
- Boards whose header pins point down (Nano, ESP32, NodeMCU) stand on their pins in Explore (lift 8.5 mm);
  the micro:bit is lifted by its back-side parts (5.5 mm). The Pico ships without headers, so it lies flat.
- Pin labels and halos use `renderOrder` 10 so the transparent bench never draws over them.
- Explore UI and tooltip text are plain English for beginners. The site itself is in English; chat is in Spanish.
- Build footprints are measured from the model at runtime, not typed in, so moving a part in a model
  moves its footprint too.
- Build progress is per board and survives reloads. A joint held for the full time counts as good even if
  the release arrives before the frame that finishes it (slow devices).
- Particle sims clamp each step to 1/30 s, because AccumulativeShadows recomputes cause long frames.
- `window.__buildBridge` (projection helpers for the end-to-end test) exists only in development.
- Decorative meshes (iron, smoke, confetti, solder cones, rings) do not take part in raycasting.
- Simulator: a straight-line (piecewise-linear) model for LEDs and diodes and a three-state model for the
  transistor. Good enough to teach Ohm's law and to warn correctly, and it never shows a burnt-out part
  working. Numbers are listed in VERIFY.md.
- Jumper wires are 0.01 Ω resistors in the solver, so each wire's current is known for the flow animation.
  "Is this pin wired to that leg?" questions use a separate wire-only connectivity check.
- PWM and servo pins are solved for every HIGH/LOW combination (at most 5 such pins) and the results are
  weighted by the duty. Pin current readouts for PWM/servo pins show the current while HIGH.
- A short circuit (5V or 3.3V straight to GND) cuts the power, like the USB polyfuse, and only the short
  warning is shown.
- Each hole takes one leg or one wire end, like a real breadboard. Wires can start on any Uno header pin.
- Wire scene bloom threshold is 1.6 (the white breadboard bloomed at 1.1).
- The camera's closest zoom is 30 mm, so it can't move inside the parts.
- The interpreter runs on a virtual clock: each statement costs 1 µs, digitalWrite/digitalRead 4 µs, analogRead
  112 µs. Real time drives it, so delay(1000) takes a real second. It yields every 60 000 statements per frame,
  so a loop with no delay can't freeze the page.
- A guided step's ghost shows the exact holes from the target circuit, but any equivalent layout counts.
- Pins driven by a running sketch live in `driven` in the Wire store, not saved, so stopping always returns
  every pin to an input, like holding reset.
