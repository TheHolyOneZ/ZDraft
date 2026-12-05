import { EditorView } from "@codemirror/view";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

const { Editor } = await import("./Editor");

const SPACED = "flowchart LR  \n  a -.-> b \n  b --> c\n  c --> d\n";
const CLEAN = "flowchart LR\n  a -.-> b\n  b --> c\n  c --> d\n";

describe("Editor, when the text changes from outside", () => {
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

  const render = (value: string) =>
    act(() => root.render(<Editor value={value} engine="mermaid" onChange={() => {}} />));

  const view = () => EditorView.findFromDOM(host.querySelector<HTMLElement>(".cm-editor")!)!;

  it("keeps the cursor on its line and column when trailing spaces are trimmed", () => {
    render(SPACED);
    const line = view().state.doc.line(4);
    act(() => view().dispatch({ selection: { anchor: line.from + 4 } }));

    render(CLEAN);

    expect(view().state.doc.toString()).toBe(CLEAN);
    const head = view().state.selection.main.head;
    const at = view().state.doc.lineAt(head);
    expect(at.number).toBe(4);
    expect(head - at.from).toBe(4);
  });
});
