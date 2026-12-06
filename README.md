# Robotics Lab

**A robotics and electronics lab that runs in a browser tab.** I built it so that anyone can see what a
microcontroller is, what its pins do and how real circuits are wired, without buying a kit or installing
anything.

**▶ Try it live: [robotics-lab-lilac.vercel.app](https://robotics-lab-lilac.vercel.app)**

![The landing page: a glass card with the headline "A robotics lab in your browser tab" next to a 3D Raspberry Pi 4 and Arduino Uno on a pedestal](docs/images/landing.webp)

## Why I made this

Getting started with electronics usually means buying a starter kit, installing an IDE and hoping you
don't fry anything on the first try. I wanted a place where a complete beginner can do all of that first
step for free: turn a real board around, find out what every pin is for, put one together, wire an LED
and watch the current flow, then run real code on it.

Everything is in plain English, every mistake is safe, and progress is saved in the browser, so you can
close the tab and come back later.

## What you can do

The lab has four modes, plus a recording studio and a glossary.

### 1. Explore real boards

![Explore mode: a 3D Arduino Uno R3 with coloured pin labels on its headers, the board picker above and a spec card on the right](docs/images/explore.webp)

I modelled eight real boards: **Arduino Uno R3, Mega 2560 and Nano, Raspberry Pi 4 and Pico, ESP32-DevKitC,
NodeMCU ESP8266 and BBC micro:bit.** You can turn them around, zoom in with a double click and hover any pin
or part to read what it does. Layer switches colour the pins by job (power, ground, GPIO, analog,
communication), and a spec card sums up the chip, clock, voltage and memory, and what each board is good for.

![The Raspberry Pi 4 Model B in Explore mode, with its spec card: Broadcom BCM2711, 40 header pins, 28 GPIO](docs/images/explore-pi.webp)

### 2. Build a board and solder it

![Build mode: the underside of an Arduino Uno with a soldering iron over the header pins and a progress bar of 14 of 32 joints soldered](docs/images/build.webp)

You start from a bare circuit board and drag each part (the chip, the regulators, the USB port…) onto
its spot. Each one comes with a short card that explains what it does. Then you flip the board over and
solder its header pins in a small game: hold too briefly and you get a dull **cold joint** that you need to
fix, just like with a real iron.

### 3. Wire circuits on a breadboard

![Wire mode: an Arduino Uno on the left, jumper wires into a breadboard and a DC motor driven through a transistor, with the Pins panel on the right](docs/images/wire.webp)

This is a breadboard with an Arduino Uno or a Raspberry Pi Pico and beginner parts: LEDs, resistors,
buttons, a potentiometer, a light sensor, a transistor, a diode, an ultrasonic sensor, a DC motor and a
servo. A **live circuit simulator** works out the voltages and currents as you wire, shows the current
flowing as moving dots, and warns you about the classic beginner mistakes: too much current, short
circuits and floating pins. There is undo and redo (Ctrl+Z), and a menu of ready-made example circuits.

### 4. Guided projects with real code

![A guided project, "Blink an LED": the breadboard with a glowing outline where the LED goes, and the step list on the right](docs/images/projects.webp)

There are eleven step-by-step projects: **seven for the Arduino Uno** (blink an LED, a button, a dimmer
knob, a night light, a distance sensor, a DC motor and a servo) and **four for the Raspberry Pi Pico**.
Each step shows exactly where the next part goes, and checks your circuit as you build it.

![The Code tab of the Blink project: an Arduino sketch with setup() and loop() in a code editor, and a Serial Monitor below](docs/images/code.webp)

Then you press **Run**. I wrote two small interpreters for the browser, one for **Arduino C++** and one
for **MicroPython**, so the code really runs and drives the simulated circuit. Change a delay or a pin
number and you see the difference straight away. The MicroPython side covers `machine.Pin` (with
interrupts), `PWM`, `ADC`, `Timer`, the `time` module, lists and dictionaries.

### Recording studio

![The recording studio: a full-screen Raspberry Pi 4 on a clean background with a row of preset shots at the bottom](docs/images/studio.webp)

The **Record** button opens a clean, full-screen scene for making videos with any screen recorder: a
cinematic orbit, five close-up shots (chip drop, solder joint, LED blink, motor spin, board carousel)
and a 9:16 frame for vertical video.

### Learn

The [Learn page](https://robotics-lab-lilac.vercel.app/learn) is a short glossary of the ten ideas behind
every circuit in the lab (voltage, current, GPIO, PWM…), each one in plain English.

### On a phone

<img src="docs/images/mobile.webp" alt="Explore mode on a phone: the Arduino Uno fills the screen under the mode tabs and board picker" width="270" align="right">

The whole lab works on phones and tablets too. On touch screens a tap docks the pin tooltip, and the
panels move below the 3D view.

Phones and less powerful computers start the 3D scenes in a lighter mode, so they load fast. On any
device, the scenes drop to that mode on their own if the frame rate gets low.

If a browser can't show 3D at all (for example, with hardware acceleration switched off), the lab says so
and the rest of each page keeps working.

<br clear="right">

## Everything is made in code

There is not a single 3D file, photo or texture image in this project. **Every model is built in code**
from three.js shapes (boxes, cylinders, extrusions, lathed profiles, tubes and instanced pins), sized from
the boards' real dimensions and drawings.

- No GLTF, OBJ or FBX files, no photos and no image textures.
- The silkscreen, copper traces and chip markings are drawn in code onto canvases (`CanvasTexture`).
- The lighting comes from three's `RoomEnvironment`, with no HDR files.
- Even the site icons and the link preview image are drawn in code (`app/icon.tsx`, `app/opengraph-image.tsx`).

Each board lives in its own file under [`models/boards`](./models/boards).

### How the simulator works

When you wire something, I turn the breadboard into a list of electrical connections (a netlist) and solve
it with **modified nodal analysis**, the same method circuit simulators like SPICE use for DC circuits. That
gives the voltage at every point and the current through every part, which drives the LEDs' brightness,
the motor's speed, the current-flow animation and the warnings. The code is in [`sim/`](./sim).

## Accuracy

Pin names, pin counts, voltages and sample code have to match the real boards, so I checked them against
the manufacturers' datasheets and drawings. Anything I haven't been able to confirm yet (mostly the exact
position of small parts that no drawing gives) is listed in [`VERIFY.md`](./VERIFY.md) instead of being
guessed.

## Built with

| | |
|---|---|
| Framework | Next.js 16 (App Router) and TypeScript |
| 3D | three.js r186, React Three Fiber 9, drei 10, @react-three/postprocessing 3 |
| State and UI | Zustand, Tailwind CSS 4, motion (Framer Motion) |
| Tests | Vitest: 137 tests for the simulator, both interpreters, the guided projects and undo/redo |
| Hosting | Vercel, with Web Analytics and Speed Insights |

There is no backend: progress is saved in the browser's `localStorage`.

## Run it on your computer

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

## Deploy your own copy

1. Fork or push this repository to GitHub.
2. In Vercel, choose **Add New → Project** and import it.
3. Keep the detected **Next.js** preset and the default settings. No environment variables are needed.
4. Click **Deploy**. Every push to `main` updates the site, and every other branch gets its own preview URL.

Optional: set `NEXT_PUBLIC_SITE_URL` if you use a custom domain (link previews and the sitemap use it), and
switch on **Analytics** and **Speed Insights** in the Vercel project to see visits and real-world speed.

## Performance notes

- The 3D scenes compile their shaders before the first frame and bake their soft shadows over several frames,
  so loading a scene doesn't freeze the page.
- On software WebGL (SwiftShader, llvmpipe), where the CPU draws every frame, the scenes start in light mode
  and the landing page shows a still frame.
- Measure with Lighthouse on a machine with a real GPU: headless runs with software WebGL measure the CPU
  drawing the scene, not the site.

## Project structure

```
app/          routes: / (landing), /lab, /learn, plus the 404, error, sitemap, robots and link-preview image
components/   UI, landing, lab (explore/, build/, wire/, projects/, studio/, stage/) and three.js helpers
models/       the 3D models, built in code, one file per board or part
  boards/     ArduinoUno, ArduinoMega, ArduinoNano, RaspberryPi4, RaspberryPiPico,
              Esp32DevKitC, NodeMcuEsp8266, MicroBit (+ index.ts registry)
  components/ connectors (USB-B/C/micro/mini, HDMI, RJ45, audio, FFC), DIP/QFP/QFN chips,
              SMD parts, RF shield cans and modules
  wire/       one file per Wire mode part: Breadboard, Led, Resistor, Diode, Pushbutton,
              Potentiometer, Photoresistor, Transistor, Ultrasonic, DcMotor, Servo, JumperWire
  shared/     units, PCB outline extrusion, board artwork, materials, pin headers
data/         board specs, build plans, Wire examples, the 11 guided projects, glossary
sim/          circuit simulator: breadboard, parts, Uno and Pico pin models, DC solver (mna.ts),
              checks and warnings, guided-step checks
  arduino/    the Arduino C++ interpreter: lexer, parser, friendly errors, runner
  micropython/ the MicroPython interpreter
store/        Zustand stores
lib/          motion tokens, storage helpers, sound effects, GPU detection, site settings
docs/images/  the screenshots in this README
```

## Pages for development

- `/styleguide`: a live demo of the UI animation system (buttons, tabs, progress, steps).
- `/dev/models?model=uno|mega|nano|pi4|pico|esp32|esp8266|microbit&view=top|three-quarter|close`: fixed camera
  views I use to check each 3D model. `?model=wire` shows every Wire mode part on a breadboard.

Both are hidden from search engines.
