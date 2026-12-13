import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EngineId } from "../core/model/scene";

vi.mock("./tauri", () => ({
  isTauri: () => false,
  appWindow: () => null,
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
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { useDocumentStore } = await import("../store/useDocumentStore");
const { parseMarkdownBlocks } = await import("../core/markdown");
const { useSourceLink } = await import("./useSourceLink");

type Link = ReturnType<typeof useSourceLink>;

const FLOW = `flowchart LR
  a[Start]
  b[End]
  a --> b
  b -.-> c
  a --> b`;

const SEQUENCE = `sequenceDiagram
  A->>B: hi
  B-->>A: ok
  A->>B: again`;

const MARKDOWN = `# Notes

Some text.

\`\`\`mermaid
flowchart LR
  x --> y
\`\`\`
`;

let link: Link;

function Probe() {
  link = useSourceLink();
  return null;
}

function open(name: string, source: string, engine: EngineId = "mermaid") {
  const blocks = name.endsWith(".md") ? parseMarkdownBlocks(source) : [];
  useDocumentStore.setState({
    name,
    source,
    engine,
    blocks,
    activeBlock: blocks[0]?.id ?? null,
    selection: new Set(),
    selectedEdge: null,
  });
}

const text = (source: string) => (link.locate ? source.slice(link.locate.from, link.locate.to) : null);

describe("useSourceLink", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  const mount = () => act(() => root.render(<Probe />));

  it("shows the line of an edge clicked on the canvas", () => {
    open("flow.mmd", FLOW);
    mount();

    act(() => useDocumentStore.getState().selectEdge("b->c"));
    expect(text(FLOW)).toBe("b -.-> c");

    act(() => useDocumentStore.getState().selectEdge("a->b#1"));
    expect(link.locate!.from).toBe(FLOW.lastIndexOf("a --> b"));
  });

  it("still shows the line of a node clicked on the canvas", () => {
    open("flow.mmd", FLOW);
    mount();

    act(() => useDocumentStore.getState().select(["b"], false));
    expect(text(FLOW)).toBe("b[End]");
  });

  it.each([
    ["flow.mmd", 'flowchart TD\n  subgraph one["first\nsecond"]\n    a\n  end', "one", 'subgraph one["first\nsecond"]'],
    ["flow.mmd", 'flowchart TD\n  subgraph "first\nsecond"\n    a\n  end', "subGraph0", 'subgraph "first\nsecond"'],
    ["flow.mmd", 'flowchart TD\n  a["first\nsecond"] --> b', "a", 'a["first\nsecond"]'],
    ["shop.mmd", "classDiagram\n  namespace Shop {\n    class A\n  }", "Shop", "namespace Shop"],
  ] as const)("shows all the lines of a name in %s", (name, source, id, range) => {
    open(name, source);
    mount();

    act(() => useDocumentStore.getState().select([id], false));
    expect(text(source)).toBe(range);
  });

  it("shows the line of a sequence message clicked on the canvas", () => {
    open("seq.mmd", SEQUENCE);
    mount();

    act(() => useDocumentStore.getState().selectEdge("A->B#1"));
    expect(text(SEQUENCE)).toBe("A->>B: again");
  });

  it.each([
    ["g.dot", "graphviz", 'digraph {\n  a -> b [label="x"];\n}', 'a -> b [label="x"]'],
    ["g.d2", "d2", "a -> b: x\nb -> c", "a -> b: x"],
    ["g.puml", "plantuml", "@startuml\nA --> B : x\nB --> C\n@enduml", "A --> B : x"],
  ] as const)("works for edges in %s too", (name, engine, source, line) => {
    open(name, source, engine);
    mount();

    const first = engine === "plantuml" ? "A->B" : "a->b";
    act(() => useDocumentStore.getState().selectEdge(first));
    expect(text(source)).toBe(line);
  });

  it("finds nodes and edges of a diagram block inside a Markdown file", () => {
    open("notes.md", MARKDOWN);
    mount();

    act(() => useDocumentStore.getState().selectEdge("x->y"));
    expect(text(MARKDOWN)).toBe("x --> y");

    act(() => useDocumentStore.getState().select(["y"], false));
    expect(text(MARKDOWN)).toBe("y");
  });

  it("selects the edge on the canvas when the cursor sits on its arrow, without moving the editor", () => {
    open("flow.mmd", FLOW);
    mount();

    act(() => link.onCursor(FLOW.indexOf("-.->")));

    const state = useDocumentStore.getState();
    expect(state.selectedEdge).toBe("b->c");
    expect(state.selection.size).toBe(0);
    expect(link.locate).toBeNull();
  });

  it("switches from an edge to a node when the cursor moves onto the node", () => {
    open("flow.mmd", FLOW);
    mount();

    act(() => link.onCursor(FLOW.indexOf("-->")));
    expect(useDocumentStore.getState().selectedEdge).toBe("a->b");

    act(() => link.onCursor(FLOW.indexOf("a[Start]") + 1));
    const state = useDocumentStore.getState();
    expect([...state.selection]).toEqual(["a"]);
    expect(state.selectedEdge).toBeNull();
    expect(link.locate).toBeNull();
  });
});
