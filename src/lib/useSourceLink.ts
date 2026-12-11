import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { isMarkdown } from "../core/markdown";
import { EMPTY_INDEX, edgeAt, idAt, shiftIndex, type LocateIndex } from "../core/locate/types";
import type { SourceRange } from "../core/model/scene";
import { adapterFor, useDocumentStore } from "../store/useDocumentStore";

export interface SourceLink {
  locate: SourceRange | null;
  goTo(range: SourceRange): void;
  onCursor(offset: number): void;
}

export function useSourceLink(): SourceLink {
  const source = useDocumentStore((s) => s.source);
  const engine = useDocumentStore((s) => s.engine);
  const name = useDocumentStore((s) => s.name);
  const block = useDocumentStore((s) => s.blocks.find((b) => b.id === s.activeBlock) ?? null);
  const selection = useDocumentStore((s) => s.selection);
  const selectedEdge = useDocumentStore((s) => s.selectedEdge);

  const [locate, setLocate] = useState<SourceRange | null>(null);

  const index = useMemo((): LocateIndex => {
    const adapter = adapterFor(engine);
    if (block) return shiftIndex(adapter.locate(block.source), block.body.from);
    return isMarkdown(name) ? EMPTY_INDEX : adapter.locate(source);
  }, [engine, source, name, block]);

  const indexRef = useRef(index);
  indexRef.current = index;

  const fromEditor = useRef<"node" | "edge" | null>(null);

  useEffect(() => {
    if (fromEditor.current === "node") {
      fromEditor.current = null;
      return;
    }
    if (selection.size !== 1) return;

    const range = indexRef.current.nodes.get([...selection][0]!);
    if (range) setLocate({ ...range });
  }, [selection]);

  useEffect(() => {
    if (fromEditor.current === "edge") {
      fromEditor.current = null;
      return;
    }
    if (!selectedEdge) return;

    const range = indexRef.current.edges.get(selectedEdge);
    if (range) setLocate({ ...range });
  }, [selectedEdge]);

  const onCursor = useCallback((offset: number) => {
    const current = indexRef.current;
    const store = useDocumentStore.getState();

    const node = idAt(current, offset);
    if (node) {
      if (store.selection.size === 1 && store.selection.has(node)) return;
      fromEditor.current = "node";
      store.select([node], false);
      return;
    }

    const edge = edgeAt(current, offset);
    if (!edge || store.selectedEdge === edge) return;
    fromEditor.current = "edge";
    store.selectEdge(edge);
  }, []);

  const goTo = useCallback((range: SourceRange) => setLocate({ ...range }), []);

  return { locate, goTo, onCursor };
}
