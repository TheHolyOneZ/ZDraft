import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { parseMermaid } from "../locate/mermaid";
import type { GraphEdge } from "../model/scene";
import { buildGraphScene, withXlink } from "./mermaid";
import { readMermaidGeometry, type ReadGeometry } from "./mermaidReadback";

const FIXTURES = resolve(__dirname, "../../../tests/fixtures/mermaid");

function sceneOf(name: string) {
  const source = readFileSync(resolve(FIXTURES, `${name}.mmd`), "utf8");
  const text = readFileSync(resolve(FIXTURES, `${name}.svg`), "utf8");
  const svg = new DOMParser().parseFromString(withXlink(text), "image/svg+xml").documentElement;
  const geo = readMermaidGeometry(svg, svg.getAttribute("id") ?? "");
  return { scene: buildGraphScene(parseMermaid(source), geo, source), geo };
}

describe("edges that start or end on a subgraph", () => {
  const { scene, geo } = sceneOf("subgraph-edge");
  const edge = (id: string): GraphEdge => scene.edges.find((e) => e.id === id)!;

  it("reads the subgraph from Mermaid's edge id", () => {
    expect(geo.edges.map((e) => `${e.from}->${e.to}`).sort()).toEqual([
      "a1->a2",
      "b->one",
      "c->a1",
      "one->b",
      "one->two",
    ]);
  });

  it("keeps every edge, with the subgraph as its end", () => {
    expect(scene.edges.map((e) => e.id).sort()).toEqual([
      "a1->a2",
      "b->one",
      "c->a1",
      "one->b",
      "one->two",
    ]);
  });

  it("keeps the line style written in the source", () => {
    expect(edge("b->one").style).toMatchObject({ dashed: true });
    expect(edge("one->two").style).toMatchObject({ strokeWidth: 3 });
    expect(edge("one->b").style).toBeUndefined();
  });

  it("starts the line on the subgraph's box", () => {
    const one = scene.clusters.find((c) => c.id === "one")!.rect;
    const start = edge("one->b").route.points[0]!;
    const onSide =
      Math.abs(start.x - one.x) < 2 ||
      Math.abs(start.x - (one.x + one.w)) < 2 ||
      Math.abs(start.y - one.y) < 2 ||
      Math.abs(start.y - (one.y + one.h)) < 2;
    expect(onSide).toBe(true);
  });
});

describe("edge style on the canvas follows the source", () => {
  const geo: ReadGeometry = {
    nodes: [
      { id: "a", rect: { x: 0, y: 0, w: 40, h: 30 }, text: "a" },
      { id: "b", rect: { x: 120, y: 0, w: 40, h: 30 }, text: "b" },
    ],
    clusters: [],
    edges: [
      {
        from: "a",
        to: "b",
        points: [
          { x: 40, y: 15 },
          { x: 120, y: 15 },
        ],
        index: 0,
        labelText: "c",
      },
    ],
    bounds: { x: 0, y: 0, w: 160, h: 30 },
  };

  const drawn = (line: string) => {
    const source = `flowchart LR\n  ${line}`;
    const edge = buildGraphScene(parseMermaid(source), geo, source).edges[0]!;
    return {
      dashed: edge.style?.dashed ?? false,
      thick: edge.style?.strokeWidth === 3,
      start: edge.startArrow,
      end: edge.endArrow,
    };
  };

  it("draws the lines from the report the way Mermaid does", () => {
    const cases: Array<[string, ReturnType<typeof drawn>]> = [
      ['a-.->b', { dashed: true, thick: false, start: "none", end: "arrow" }],
      ['a -.-> |"c"| b', { dashed: true, thick: false, start: "none", end: "arrow" }],
      ['a-.->|"c"|b', { dashed: true, thick: false, start: "none", end: "arrow" }],
      ['a <-.-> |"c"| b', { dashed: true, thick: false, start: "arrow", end: "arrow" }],
      ['a ==> |"c"| b', { dashed: false, thick: true, start: "none", end: "arrow" }],
      ['a <==> |"c"| b', { dashed: false, thick: true, start: "arrow", end: "arrow" }],
      ["a-.-b", { dashed: true, thick: false, start: "none", end: "none" }],
      ['a -.- |"c"| b', { dashed: true, thick: false, start: "none", end: "none" }],
      ["a -- c --> b", { dashed: false, thick: false, start: "none", end: "arrow" }],
      ["a == c ==> b", { dashed: false, thick: true, start: "none", end: "arrow" }],
      ["a --x b", { dashed: false, thick: false, start: "none", end: "cross" }],
    ];

    for (const [line, expected] of cases) expect([line, drawn(line)]).toEqual([line, expected]);
  });
});

describe("subgraphs with a direction of their own", () => {
  const { scene } = sceneOf("subgraph-direction");
  const box = (id: string) => scene.clusters.find((c) => c.id === id)!;
  const node = (id: string) => scene.nodes.find((n) => n.id === id)!;

  it("draws a diagram that links out", () => {
    expect(withXlink('<svg id="x"><a xlink:href="y"/></svg>')).toContain("xmlns:xlink=");
    expect(withXlink("<svg/>")).toBe("<svg/>");
    expect(scene.nodes.map((n) => n.id).sort()).toEqual(["a", "b", "c", "x", "y"]);
  });

  it("puts every node inside its own box", () => {
    for (const [id, parent] of [["a", "one"], ["b", "one"], ["x", "subGraph1"], ["y", "subGraph1"]] as const) {
      const outer = box(parent).rect;
      const inner = node(id).rect;

      expect(node(id).parent).toBe(parent);
      expect(inner.x).toBeGreaterThanOrEqual(outer.x);
      expect(inner.y).toBeGreaterThanOrEqual(outer.y);
      expect(inner.x + inner.w).toBeLessThanOrEqual(outer.x + outer.w);
      expect(inner.y + inner.h).toBeLessThanOrEqual(outer.y + outer.h);
    }
  });

  it("does not stack one box on the other", () => {
    const [one, two] = [box("one").rect, box("subGraph1").rect];
    expect(one.x + one.w <= two.x || two.x + two.w <= one.x).toBe(true);
  });

  it("keeps both lines of every name, and knows where they are written", () => {
    expect(box("one").label).toBe("Payment\nservice");
    expect(box("subGraph1").label).toBe("Front side");
    expect(node("a").body).toEqual({ kind: "label", text: "first\nsecond" });
    expect(scene.edges.find((e) => e.id === "x->y")!.label!.text).toBe("top\nbottom");
    for (const item of [...scene.clusters, ...scene.nodes, ...scene.edges]) {
      expect(item.sourceRange, item.id).toBeDefined();
    }
  });
});

describe("composite states", () => {
  const { scene } = sceneOf("state-composite");

  it("draws the box around the states inside it", () => {
    expect(scene.clusters.map((c) => [c.id, c.label, c.parent])).toEqual([
      ["Outer", "The\nouter", undefined],
      ["Inner", "Inner", "Outer"],
    ]);
    expect(scene.nodes.find((n) => n.id === "c")!.parent).toBe("Inner");
    expect(scene.nodes.find((n) => n.id === "a")!.parent).toBe("Outer");
  });

  it("ends a transition on the box it names", () => {
    expect(scene.edges.map((e) => e.id).sort()).toEqual([
      "Outer->s2",
      "a->b",
      "b->Inner",
      "c->d",
      "root_start->Outer",
    ]);
  });

  it("shows a state's description rather than its id", () => {
    expect(scene.nodes.find((n) => n.id === "s2")!.body).toEqual({ kind: "label", text: "all\ndone" });
  });
});
