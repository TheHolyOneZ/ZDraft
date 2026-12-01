import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const save = vi.fn((_options: { defaultPath?: string }) => Promise.resolve(null));

vi.mock("@tauri-apps/plugin-dialog", () => ({ save }));
vi.mock("@tauri-apps/plugin-clipboard-manager", () => ({
  writeImage: () => Promise.resolve(),
  writeText: () => Promise.resolve(),
}));
vi.mock("../lib/tauri", () => ({
  isTauri: () => true,
  appWindow: () => null,
  describeError: (e: unknown) => ({ message: String(e) }),
  api: {},
}));
vi.mock("../core/render/svg", () => ({ sceneToSvg: () => "<svg></svg>" }));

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

const { ExportDialog } = await import("./ExportDialog");
const { useDocumentStore } = await import("../store/useDocumentStore");
const { useWorkspaceStore } = await import("../store/useWorkspaceStore");
type Theme = Parameters<typeof ExportDialog>[0]["theme"];
type Scene = ReturnType<typeof useDocumentStore.getState>["scene"];

let host: HTMLDivElement;
let root: Root;

const button = (text: string) => {
  const found = [...document.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === text,
  );
  if (!found) throw new Error(`no button "${text}"`);
  return found;
};

const press = async (text: string) => {
  await act(async () => {
    button(text).click();
  });
};

const render = async () => {
  await act(async () => {
    root.render(<ExportDialog open onClose={() => {}} theme={{} as Theme} />);
  });
};

describe("the export window", () => {
  beforeEach(() => {
    save.mockClear();
    useWorkspaceStore.setState({ root: "/home/z" });
    useDocumentStore.setState({
      path: "/home/z/docs/flow.mmd",
      name: "flow.mmd",
      scene: { nodes: [], edges: [], clusters: [] } as unknown as Scene,
    });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  it("opens the save dialog in the diagram's folder for every format", async () => {
    await render();

    await press("Save SVG");
    await press("PNG");
    await press("Save PNG");
    await press("PDF");
    await press("Save PDF");

    expect(save.mock.calls.map(([options]) => options.defaultPath)).toEqual([
      "/home/z/docs/flow.svg",
      "/home/z/docs/flow.png",
      "/home/z/docs/flow.pdf",
    ]);
  });

  it("starts in the open folder for a diagram that was never saved", async () => {
    useDocumentStore.setState({ path: null, name: "untitled" });
    await render();

    await press("Save SVG");

    expect(save.mock.calls[0]?.[0].defaultPath).toBe("/home/z/untitled.svg");
  });
});
