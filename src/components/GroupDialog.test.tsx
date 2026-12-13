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

const { GroupDialog } = await import("./GroupDialog");
const { useDocumentStore } = await import("../store/useDocumentStore");
type Scene = ReturnType<typeof useDocumentStore.getState>["scene"];

let host: HTMLDivElement;
let root: Root;

const open = async (diagramType: string) => {
  await act(async () => {
    useDocumentStore.setState({
      engine: "mermaid",
      scene: { family: "graph", diagramType, nodes: [], edges: [], clusters: [] } as unknown as Scene,
    });
    root.render(<GroupDialog open onClose={() => {}} ids={["a"]} />);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
};

describe("the group window", () => {
  beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  it("is ready to type in as soon as it opens", async () => {
    await open("flowchart");
    expect(document.activeElement?.tagName).toBe("TEXTAREA");
  });

  it("says so when the diagram has no container to write", async () => {
    await open("state");
    expect(document.body.textContent).toContain("This diagram has no container ZDraft can write.");
  });
});
