# Robotics Lab

A free, browser-based robotics and electronics lab for complete beginners.
Inspect real boards, assemble and solder one, and wire beginner circuits,
all without buying a kit.

## What's inside

- **Explore**: eight real boards (Arduino Uno R3, Mega 2560, Nano, Raspberry Pi 4, Pico, ESP32-DevKitC,
  NodeMCU ESP8266, BBC micro:bit). Hover any pin or part to see what it does.
- **Build**: put a board together part by part, then solder its header pins in a small soldering game.
- **Wire**: a breadboard, an Arduino Uno or a Raspberry Pi Pico, and beginner parts, with a live circuit
  simulator, warnings (too much current, short circuits, floating pins), animated current flow, and
  undo/redo (Ctrl+Z).
- **Projects**: seven guided Arduino projects and four Raspberry Pi Pico projects. Build the circuit step by
  step, then run the code in a built-in Arduino C++ or MicroPython interpreter. The MicroPython side covers
  `machine.Pin` (with `irq`), `PWM`, `ADC`, `Timer`, the `time` module, lists and dictionaries.
- **Record**: a clean full-screen studio for screen recording, with a cinematic orbit, five preset close-up
  shots and a 9:16 frame for vertical video.
- **Learn** (`/learn`): a beginner glossary with small 3D illustrations.

## No 3D files: everything is generated in code

Every 3D model on this site is built procedurally from three.js geometry
(`BoxGeometry`, `CylinderGeometry`, `ExtrudeGeometry`, `LatheGeometry`,
`TubeGeometry`, shape paths, and `InstancedMesh` for repeated pins).

- No GLTF, OBJ, FBX or other downloaded 3D files.
- No photos, image textures or external asset URLs.
- Surface detail (silkscreen, traces, chip markings) is drawn in code with
  `CanvasTexture` or shaders.
- The lighting environment is three's `RoomEnvironment` prefiltered with
  `PMREMGenerator`. There are no HDR files.
- The site icons are rendered in code too (`app/icon.tsx`, `app/apple-icon.tsx`).

Each board's geometry lives in its own file under [`/models`](./models).

## Stack

- Next.js 16 (App Router) and TypeScript
- three.js r186, React Three Fiber 9, drei 10, @react-three/postprocessing 3
- Zustand for state, Tailwind CSS 4 for styling, motion (Framer Motion) for UI animation
- No backend. Progress is saved in `localStorage` (wrapped in try/catch).

## Run it locally

You need Node.js 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:3000.

Other scripts:

```bash
npm run build
```

```bash
npm run lint
```

```bash
npm test
```

`npm test` runs the circuit simulator (Uno and Raspberry Pi Pico), the Arduino and MicroPython
interpreters, the guided project and the Wire undo tests (`sim/__tests__`, `store/__tests__`, Vitest).

## Deploy to Vercel

1. Push the repo to GitHub.
2. In Vercel, choose **Add New → Project** and import the repo.
3. Keep the detected framework preset (**Next.js**) and the default build
   settings. No environment variables are needed.
4. Click **Deploy**. Every later push to the branch gets a preview URL.

Vercel builds the repo's default branch for production. If the work is on another branch, merge it into the
default branch (or pick that branch under **Settings → Git → Production Branch**). The Node.js version comes from
`engines` in `package.json` (20 or newer).

## Performance notes

- Each 3D view lowers its own quality (no ambient occlusion or depth of field, 1× pixel ratio) when frames get
  slow, and starts that way on software WebGL (SwiftShader, llvmpipe), where every frame runs on the CPU.
  There the landing hero also shows one still frame instead of turning.
- Run Lighthouse on a machine with a real GPU. Headless runs that use software WebGL measure the CPU
  drawing the 3D scene, not the site.

## Folder structure

```
app/          routes: / (landing), /lab, /learn, /styleguide, /dev/models
components/   UI, landing, lab (explore/, build/, wire/, projects/, studio/, stage/) and three.js helper components
models/       procedural 3D models, one file per board or component
  boards/     one file per board: ArduinoUno, ArduinoMega, ArduinoNano, RaspberryPi4,
              RaspberryPiPico, Esp32DevKitC, NodeMcuEsp8266, MicroBit (+ index.ts registry)
  components/ connectors (USB-B/C/micro/mini, HDMI, RJ45, audio, FFC), DIP/QFP/QFN chips,
              SMD parts, RF shield cans and modules
  wire/       Wire mode, one file per part: Breadboard, Led, Resistor, Diode, Pushbutton,
              Potentiometer, Photoresistor, Transistor, Ultrasonic, DcMotor, Servo, JumperWire
  shared/     units, PCB outline extrusion, board artwork textures, PBR materials,
              pin headers, canvas helpers
data/         board specs (boards.ts + specs/ per board), build plans (build.ts), Wire examples,
              the 7 guided projects (projects.ts), glossary
sim/          circuit simulator: breadboard.ts (holes and strips), parts.ts (part legs and
              values), uno.ts (pin model), mna.ts (DC solver), simulate.ts (netlist, checks, warnings),
              projectCheck.ts (guided step checks), sketchIO.ts (sketch ↔ circuit)
  arduino/    the Arduino C++ interpreter: lexer, parser, friendly errors, runner
store/        Zustand stores
lib/          motion tokens, storage helpers, synthesised sound effects (sfx.ts), sketch runner
```

## Accuracy

Pin labels, pin counts, voltages and sample code must match the real
boards. Anything not yet checked against a datasheet is listed in
[`VERIFY.md`](./VERIFY.md) instead of being guessed.

## Dev pages

- `/styleguide`: live demo of the UI motion system (buttons, tabs, progress, steps).
- `/dev/models?model=uno|mega|nano|pi4|pico|esp32|esp8266|microbit&view=top|three-quarter|close`: fixed camera views
  used for the screenshot self-check of each 3D model. `?model=wire` shows every Wire mode part on a breadboard.
