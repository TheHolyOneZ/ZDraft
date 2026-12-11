import { describe, expect, it } from "vitest";

import { locateMermaid } from "./mermaid";
import { EMPTY_INDEX, edgeAt, idAt, shiftIndex } from "./types";

describe("shiftIndex", () => {
  it("moves every node and edge range by the offset of the block it was read from", () => {
    const before = "# Notes\n\n```mermaid\n";
    const block = "flowchart LR\n  a --> b\n";
    const whole = `${before}${block}\`\`\`\n`;

    const index = shiftIndex(locateMermaid(block), before.length);

    expect(whole.slice(index.nodes.get("a")!.from, index.nodes.get("a")!.to)).toBe("a");
    expect(whole.slice(index.edges.get("a->b")!.from, index.edges.get("a->b")!.to)).toBe("a --> b");
    expect(edgeAt(index, whole.indexOf("-->"))).toBe("a->b");
    expect(idAt(index, whole.indexOf("b\n"))).toBe("b");
  });

  it("returns the same index when there is nothing to shift", () => {
    const index = locateMermaid("flowchart LR\n  a --> b\n");
    expect(shiftIndex(index, 0)).toBe(index);
    expect(shiftIndex(EMPTY_INDEX, 5).nodes.size).toBe(0);
  });
});
