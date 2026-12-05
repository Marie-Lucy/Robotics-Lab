/**
 * Beginner glossary. Short sentences, zero prior knowledge assumed.
 * Numbers here are checked; see VERIFY.md for sources.
 */
export const GLOSSARY: { term: string; body: string[] }[] = [
  {
    term: "GPIO",
    body: [
      "GPIO means general-purpose input/output. It is a pin your code controls.",
      "As an output, it switches ON (the board's logic voltage, like 5 V on an Arduino Uno or 3.3 V on a Raspberry Pi) or OFF (0 V).",
      "As an input, it reads whether the voltage on it is high or low, like a button being pressed.",
    ],
  },
  {
    term: "PWM",
    body: [
      "PWM means pulse-width modulation. The pin switches on and off very fast.",
      "The share of time it spends on is called the duty cycle. At 50% duty, an LED gets half the average power, so it looks dimmer.",
      "The pin is still only ever fully on or fully off. It just switches too fast for your eyes to see.",
    ],
  },
  {
    term: "Analog vs digital",
    body: [
      "A digital signal has two states: high or low.",
      "An analog signal can be any value in a range, like the voltage from a light sensor.",
      "An analog input turns a voltage into a number. On an Arduino Uno, 0 V to 5 V becomes 0 to 1023.",
    ],
  },
  {
    term: "Voltage",
    body: [
      "Voltage is the electrical push between two points. It is measured in volts (V).",
      "It is always measured relative to something, usually ground.",
    ],
  },
  {
    term: "Current",
    body: [
      "Current is how much electric charge flows past a point each second. It is measured in amperes (A).",
      "A typical small LED runs at 10 to 20 milliamps (mA). A milliamp is one thousandth of an amp.",
    ],
  },
  {
    term: "Resistance",
    body: [
      "Resistance is how strongly something resists current. It is measured in ohms (Ω).",
      "Ohm's law links all three: voltage = current × resistance, or V = I × R.",
      "That's why an LED needs a resistor: the resistor limits the current so the LED doesn't burn out.",
    ],
  },
  {
    term: "Ground",
    body: [
      "Ground (GND) is the 0 V reference point of a circuit.",
      "Current needs a complete loop, so every circuit needs a path back to ground.",
      "When two boards work together, connect their grounds.",
    ],
  },
  {
    term: "Breadboard",
    body: [
      "A breadboard lets you build circuits without soldering. You just push wires and parts into its holes.",
      "In the middle, each short row of 5 holes is connected inside. A gap down the centre splits each row in two.",
      "The long strips along the edges are the power rails, for + and ground.",
    ],
  },
  {
    term: "Microcontroller vs single-board computer",
    body: [
      "A microcontroller, like an Arduino, Pico or ESP32, runs one program straight on the chip. It starts instantly and is great at timing and reading sensors.",
      "A single-board computer, like a Raspberry Pi 4, runs a full operating system such as Linux. It has USB, HDMI and networking, like a tiny desktop computer.",
    ],
  },
  {
    term: "Conventional current vs electron flow",
    body: [
      "Conventional current is drawn flowing from + to −. Circuit diagrams use this direction.",
      "Electrons actually move the other way, from − to +, because they carry negative charge.",
      "Both describe the same circuit. This site shows conventional current, from + to −.",
    ],
  },
];
