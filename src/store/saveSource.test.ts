import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: Array<[string, ...unknown[]]> = [];

vi.mock("../lib/tauri", () => {
  const record =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push([name, ...args]);
      return Promise.resolve(undefined);
    };
  return {
    isTauri: () => true,
    appWindow: () => null,
    api: {
      writeFile: record("writeFile"),
      writeLayout: record("writeLayout"),
      resolveLayoutConflict: record("resolveLayoutConflict"),
      deleteLayout: record("deleteLayout"),
      layoutPathFor: (p: string) => Promise.resolve(`${p}.zlayout.toml`),
      pathExists: () => Promise.resolve(true),
      readFile: (path: string) =>
        Promise.resolve({ path, name: "x.mmd", text: "", engine: "mermaid", layoutText: null }),
    },
  };
});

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

const { useDocumentStore } = await import("./useDocumentStore");
const { useSettingsStore } = await import("./useSettingsStore");

const SPACED = "flowchart LR  \n  a -.-> b \n  b --> c\t\n";
const CLEAN = "flowchart LR\n  a -.-> b\n  b --> c\n";

function open(name: string, source: string) {
  useDocumentStore.setState({
    path: `/d/${name}`,
    name,
    engine: "mermaid",
    source,
    eol: "\r\n",
    dirty: true,
    layoutDirty: false,
    conflict: null,
    activeBlock: null,
    blocks: [],
    stale: false,
    sidecar: { version: 1, blocks: {} },
    layout: {},
  });
}

describe("saving trims trailing spaces", () => {
  beforeEach(() => {
    calls.length = 0;
    useSettingsStore.getState().set("trimOnSave", true);
  });

  it("writes the file without them and shows the trimmed text in the editor", async () => {
    open("flow.mmd", SPACED);
    await useDocumentStore.getState().saveSource();

    expect(calls[0]).toEqual(["writeFile", "/d/flow.mmd", CLEAN.replace(/\n/g, "\r\n")]);
    expect(useDocumentStore.getState().source).toBe(CLEAN);
    expect(useDocumentStore.getState().dirty).toBe(false);
  });

  it("trims the copy written by Save as too", async () => {
    open("flow.mmd", SPACED);
    await useDocumentStore.getState().saveAs("/d/copy.mmd");

    expect(calls[0]).toEqual(["writeFile", "/d/copy.mmd", CLEAN.replace(/\n/g, "\r\n")]);
  });

  it("leaves a Markdown file alone, where two spaces end a line on purpose", async () => {
    const markdown = "Some text  \nmore text\n";
    open("notes.md", markdown);
    await useDocumentStore.getState().saveSource();

    expect(calls[0]).toEqual(["writeFile", "/d/notes.md", markdown.replace(/\n/g, "\r\n")]);
    expect(useDocumentStore.getState().source).toBe(markdown);
  });

  it("writes the text as it is when the setting is off", async () => {
    useSettingsStore.getState().set("trimOnSave", false);
    open("flow.mmd", SPACED);
    await useDocumentStore.getState().saveSource();

    expect(calls[0]).toEqual(["writeFile", "/d/flow.mmd", SPACED.replace(/\n/g, "\r\n")]);
    expect(useDocumentStore.getState().source).toBe(SPACED);
  });
});
