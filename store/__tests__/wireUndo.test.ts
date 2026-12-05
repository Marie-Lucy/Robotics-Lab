import { beforeEach, describe, expect, it } from "vitest";
import { useWireStore } from "../useWireStore";

const st = () => useWireStore.getState();

describe("Wire undo and redo", () => {
  beforeEach(() => {
    st().openBoard(`test:${Math.random()}`); // a fresh, empty board with no history
  });

  it("undoes and redoes placing a part", () => {
    st().setTool({ kind: "place", type: "resistor", props: { ohms: 220 }, rot: 0 });
    expect(st().placeAt(5, 2)).toBe(true);
    expect(st().parts).toHaveLength(1);
    st().undo();
    expect(st().parts).toHaveLength(0);
    expect(st().future).toHaveLength(1);
    st().redo();
    expect(st().parts).toHaveLength(1);
  });

  it("undoes wires, removals and clearing, one step each", () => {
    st().setTool({ kind: "wire", color: "red", start: null });
    st().connect("a3");
    st().connect("T+3");
    expect(st().wires).toHaveLength(1);
    st().select({ kind: "wire", id: st().wires[0].id });
    st().removeSelected();
    expect(st().wires).toHaveLength(0);
    st().undo();
    expect(st().wires).toHaveLength(1);
    st().clear();
    st().undo();
    expect(st().wires).toHaveLength(1);
    st().undo();
    expect(st().wires).toHaveLength(0);
    expect(st().past).toHaveLength(0);
  });

  it("joins picking a part up and putting it down into one step", () => {
    st().setTool({ kind: "place", type: "led", props: { color: "red" }, rot: 0 });
    st().placeAt(5, 2);
    const id = st().parts[0].id;
    st().pickUp(id);
    st().placeAt(9, 2);
    expect(st().parts[0].c).toBe(9);
    st().undo();
    expect(st().parts).toHaveLength(1);
    expect(st().parts[0].c).toBe(5);
  });

  it("turns a burst of edits to one value into one step", () => {
    st().setTool({ kind: "place", type: "pot", props: { pos: 0.5 }, rot: 0 });
    st().placeAt(5, 2);
    const id = st().parts[0].id;
    const before = st().parts[0].props;
    for (const pos of [0.1, 0.2, 0.3, 0.4]) st().setProps(id, { pos });
    st().undo();
    expect(st().parts[0].props).toEqual(before);
  });

  it("a new edit clears redo, and switching boards clears history", () => {
    st().setPin("D13", { mode: "output", high: true });
    st().undo();
    expect(st().future).toHaveLength(1);
    st().setPin("D12", { mode: "output", high: true });
    expect(st().future).toHaveLength(0);
    st().openBoard("test:other");
    expect(st().past).toHaveLength(0);
  });
});
