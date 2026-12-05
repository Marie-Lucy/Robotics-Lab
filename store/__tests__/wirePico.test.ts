import { beforeEach, describe, expect, it } from "vitest";
import { useWireStore } from "../useWireStore";

const st = () => useWireStore.getState();

describe("Wire bench with a Pico", () => {
  beforeEach(() => {
    st().openBoard(`test:pico:${Math.random()}`, "pico");
  });

  it("keeps parts and wires out of the holes under the Pico", () => {
    st().setTool({ kind: "place", type: "led", props: { color: "red" }, rot: 0 });
    expect(st().placeAt(10, 1)).toBe(false); // e10: under the Pico
    expect(st().notice).toMatch(/under the Pico/);
    expect(st().placeAt(10, 5)).toBe(true); // a10: free, joined to pin 31 (GP26)

    st().setTool({ kind: "wire", color: "red", start: null });
    st().connect("h3"); // pin 3 itself
    expect(st().tool).toMatchObject({ start: null });
    expect(st().notice).toMatch(/Pico pin/);
    st().connect("j3");
    st().connect("j25");
    expect(st().wires).toHaveLength(1);
  });

  it("the same holes are free with the Uno", () => {
    st().openBoard(`test:uno:${Math.random()}`, "uno");
    st().setTool({ kind: "place", type: "led", props: { color: "red" }, rot: 0 });
    expect(st().placeAt(10, 1)).toBe(true);
  });
});
