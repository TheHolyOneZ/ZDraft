import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/tauri", () => ({
  isTauri: () => false,
  appWindow: () => null,
  describeError: (e: unknown) => ({ message: String(e) }),
  api: {},
}));

const memory = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
  removeItem: (key: string) => void memory.delete(key),
  clear: () => memory.clear(),
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() {
    return memory.size;
  },
});
vi.stubGlobal("matchMedia", (query: string) => ({
  matches: query.includes("reduce"),
  media: query,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { PropertiesBar } = await import("./PropertiesBar");
const { useDocumentStore } = await import("../store/useDocumentStore");
type Scene = ReturnType<typeof useDocumentStore.getState>["scene"];

let host: HTMLDivElement;
let root: Root;
const editNode = vi.fn(() => true);

const show = async (label: string, diagramType = "flowchart") => {
  const node = {
    id: "a",
    body: { kind: "label", text: label },
    shape: "rect",
    rect: { x: 0, y: 0, w: 80, h: 40 },
    fingerprint: "",
    sourceRange: { from: 0, to: 1 },
  };
  await act(async () => {
    useDocumentStore.setState({
      engine: "mermaid",
      name: "flow.mmd",
      scene: { family: "graph", diagramType, nodes: [node], edges: [], clusters: [] } as unknown as Scene,
      selection: new Set(["a"]),
      selectedEdge: null,
      editNode,
    });
    root.render(<PropertiesBar />);
  });
};

const button = (text: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);

const field = () => host.querySelector("textarea");

const type = (value: string) =>
  act(async () => {
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
    set.call(field(), value);
    field()!.dispatchEvent(new Event("input", { bubbles: true }));
  });

const key = (name: string, shiftKey = false) =>
  act(async () => {
    field()!.dispatchEvent(
      new KeyboardEvent("keydown", { key: name, shiftKey, bubbles: true, cancelable: true }),
    );
  });

describe("editing a label in the bottom bar", () => {
  beforeEach(() => {
    editNode.mockClear();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  it("keeps the line breaks a label already has", async () => {
    await show("first\nsecond");
    await act(async () => button("“first\nsecond”")!.click());

    expect(field()!.value).toBe("first\nsecond");
    expect(field()!.rows).toBe(2);
  });

  it("starts a line with Shift+Enter and applies with Enter", async () => {
    await show("first");
    await act(async () => button("“first”")!.click());

    await key("Enter", true);
    expect(editNode).not.toHaveBeenCalled();

    await type("first\nsecond");
    await key("Enter");
    expect(editNode).toHaveBeenCalledWith("a", { kind: "label", text: "first\nsecond" });
    expect(field()).toBeNull();
  });

  it("leaves the source alone on Escape and on an empty label", async () => {
    await show("first");
    await act(async () => button("“first”")!.click());
    await type("other");
    await key("Escape");
    expect(field()).toBeNull();

    await act(async () => button("“first”")!.click());
    await type("  ");
    await key("Enter");
    expect(editNode).not.toHaveBeenCalled();
  });

  it("offers a label to a node that only has its id", async () => {
    await show("a");
    await act(async () => button("add label")!.click());
    await type("Alpha\nnode");
    await key("Enter");

    expect(editNode).toHaveBeenCalledWith("a", { kind: "label", text: "Alpha\nnode" });
  });

  it("offers shapes only where the diagram has them", async () => {
    await show("first");
    expect(button("rect")).toBeDefined();

    await show("first", "state");
    expect(button("rect")).toBeUndefined();
  });
});
