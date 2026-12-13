import { describe, expect, it } from "vitest";

import { detectMermaidType, familyForMermaidType, locateMermaid, parseMermaid } from "./mermaid";

const text = (source: string, range?: { from: number; to: number }) =>
  range ? source.slice(range.from, range.to) : "";

describe("detectMermaidType", () => {
  it("reads the leading keyword", () => {
    expect(detectMermaidType("flowchart LR\n a-->b")).toBe("flowchart");
    expect(detectMermaidType("graph TD\n a-->b")).toBe("flowchart");
    expect(detectMermaidType("stateDiagram-v2\n [*] --> A")).toBe("state");
    expect(detectMermaidType("classDiagram\n class A")).toBe("class");
    expect(detectMermaidType("erDiagram\n A ||--o{ B : x")).toBe("er");
    expect(detectMermaidType("sequenceDiagram\n A->>B: hi")).toBe("sequence");
    expect(detectMermaidType("pie title X")).toBe("pie");
  });

  it("skips comments and blank lines", () => {
    expect(detectMermaidType("\n%% a note\n\nflowchart LR\n a-->b")).toBe("flowchart");
  });

  it("skips YAML front matter", () => {
    expect(detectMermaidType("---\ntitle: X\n---\nflowchart LR\n a-->b")).toBe("flowchart");
  });
});

describe("familyForMermaidType", () => {
  it("puts class and ER in the graph family, not renderers of their own", () => {
    expect(familyForMermaidType("flowchart")).toBe("graph");
    expect(familyForMermaidType("state")).toBe("graph");
    expect(familyForMermaidType("class")).toBe("graph");
    expect(familyForMermaidType("er")).toBe("graph");
    expect(familyForMermaidType("C4Container")).toBe("graph");
  });

  it("routes sequence to its own family", () => {
    expect(familyForMermaidType("sequence")).toBe("sequence");
  });

  it("lets anything unmodelled fall through to passthrough rather than erroring", () => {
    expect(familyForMermaidType("gantt")).toBe("passthrough");
    expect(familyForMermaidType("pie")).toBe("passthrough");
    expect(familyForMermaidType("mindmap")).toBe("passthrough");
    expect(familyForMermaidType("something-new-in-mermaid-12")).toBe("passthrough");
  });
});

describe("parseMermaid — nodes", () => {
  it("reads every bracket shape", () => {
    const model = parseMermaid(`flowchart LR
  a[Rect]
  b(Round)
  c([Stadium])
  d[[Subroutine]]
  e[(Cylinder)]
  f((Circle))
  g{Diamond}
  h{{Hexagon}}
  i[/Parallelogram/]
  j[/Trapezoid\\]
  k>Note]`);

    const shape = (id: string) => model.nodes.get(id)!.shape;
    expect(shape("a")).toBe("rect");
    expect(shape("b")).toBe("round");
    expect(shape("c")).toBe("stadium");
    expect(shape("d")).toBe("subroutine");
    expect(shape("e")).toBe("cylinder");
    expect(shape("f")).toBe("circle");
    expect(shape("g")).toBe("diamond");
    expect(shape("h")).toBe("hexagon");
    expect(shape("i")).toBe("parallelogram");
    expect(shape("j")).toBe("trapezoid");
    expect(shape("k")).toBe("note");
  });

  it("prefers the longer bracket form", () => {
    const model = parseMermaid("flowchart LR\n  db[(Postgres)]");
    expect(model.nodes.get("db")).toMatchObject({ shape: "cylinder", label: "Postgres" });
  });

  it("falls back to the id when a node has no label", () => {
    const model = parseMermaid("flowchart LR\n  alpha --> beta");
    expect(model.nodes.get("alpha")!.label).toBe("alpha");
    expect(model.nodes.get("beta")!.shape).toBe("rect");
  });

  it("strips quotes and converts <br> to a line break", () => {
    const model = parseMermaid('flowchart LR\n  a["Two<br/>lines"]');
    expect(model.nodes.get("a")!.label).toBe("Two\nlines");
  });

  it("keeps the labelled declaration when a bare reference comes first", () => {
    const model = parseMermaid("flowchart LR\n  a --> b\n  a[Alpha]");
    expect(model.nodes.get("a")!.label).toBe("Alpha");
  });

  it("points at the declaration, brackets included", () => {
    const source = "flowchart LR\n  gateway{{API Gateway}}\n  gateway --> api";
    const index = locateMermaid(source);
    expect(text(source, index.nodes.get("gateway"))).toBe("gateway{{API Gateway}}");
  });
});

describe("parseMermaid — edges", () => {
  it("reads a chain as separate edges", () => {
    const model = parseMermaid("flowchart LR\n  a --> b --> c");
    expect(model.edges.map((e) => `${e.from}->${e.to}`)).toEqual(["a->b", "b->c"]);
  });

  it("reads a pipe label", () => {
    const model = parseMermaid("flowchart LR\n  a -->|miss| b");
    expect(model.edges[0]).toMatchObject({ from: "a", to: "b", label: "miss" });
  });

  it("reads an inline label", () => {
    const model = parseMermaid("flowchart LR\n  a -- retry --> b");
    expect(model.edges[0]).toMatchObject({ from: "a", to: "b", label: "retry" });
  });

  it("converts <br> in a pipe label to a line break", () => {
    const model = parseMermaid("flowchart LR\n  a -->|first<br/>second| b");
    expect(model.edges[0]).toMatchObject({ from: "a", to: "b", label: "first\nsecond" });
  });

  it("reads an inline label that contains <br>", () => {
    const model = parseMermaid("flowchart LR\n  a -- one<br>two<BR />three --> b");
    expect(model.edges).toHaveLength(1);
    expect(model.edges[0]).toMatchObject({ from: "a", to: "b", label: "one\ntwo\nthree" });
    expect([...model.nodes.keys()]).toEqual(["a", "b"]);
  });

  it("distinguishes dotted, thick and plain links", () => {
    const model = parseMermaid(`flowchart LR
  a -.-> b
  c ==> d
  e --- f`);

    expect(model.edges[0]).toMatchObject({ dashed: true, arrowEnd: true });
    expect(model.edges[1]).toMatchObject({ thick: true, arrowEnd: true });
    expect(model.edges[2]).toMatchObject({ dashed: false, thick: false, arrowEnd: false });
  });

  it("fans out an ampersand list", () => {
    const model = parseMermaid("flowchart LR\n  a & b --> c");
    expect(model.edges.map((e) => `${e.from}->${e.to}`).sort()).toEqual(["a->c", "b->c"]);
  });

  it("does not invent an edge from a bare declaration", () => {
    const model = parseMermaid("flowchart LR\n  a[Alpha]\n  b[Beta]");
    expect(model.edges).toEqual([]);
  });

  it("covers the whole statement for locate", () => {
    const source = "flowchart LR\n  cdn -->|miss| gateway";
    const index = locateMermaid(source);
    expect(text(source, index.edges.get("cdn->gateway"))).toBe("cdn -->|miss| gateway");
  });

  it("numbers parallel edges", () => {
    const source = "flowchart LR\n  a -->|one| b\n  a -->|two| b";
    const index = locateMermaid(source);
    expect(text(source, index.edges.get("a->b"))).toContain("one");
    expect(text(source, index.edges.get("a->b#1"))).toContain("two");
  });
});

describe("parseMermaid — every link form, spaced or not", () => {
  const shape = (line: string) => {
    const model = parseMermaid(`flowchart LR\n  ${line}`);
    const edge = model.edges[0];
    return {
      nodes: [...model.nodes.keys()],
      edges: model.edges.length,
      edge: edge && {
        from: edge.from,
        to: edge.to,
        dashed: edge.dashed,
        thick: edge.thick,
        start: edge.startHead,
        end: edge.endHead,
        label: edge.label,
      },
    };
  };

  const forms: Array<[string, { dashed: boolean; thick: boolean; start: string; end: string }]> = [
    ["-->", { dashed: false, thick: false, start: "none", end: "arrow" }],
    ["<-->", { dashed: false, thick: false, start: "arrow", end: "arrow" }],
    ["-.->", { dashed: true, thick: false, start: "none", end: "arrow" }],
    ["<-.->", { dashed: true, thick: false, start: "arrow", end: "arrow" }],
    ["==>", { dashed: false, thick: true, start: "none", end: "arrow" }],
    ["<==>", { dashed: false, thick: true, start: "arrow", end: "arrow" }],
    ["---", { dashed: false, thick: false, start: "none", end: "none" }],
    ["===", { dashed: false, thick: true, start: "none", end: "none" }],
    ["-.-", { dashed: true, thick: false, start: "none", end: "none" }],
  ];

  for (const [op, style] of forms) {
    it(`reads ${op} the same with and without spaces and a pipe label`, () => {
      for (const line of [`a ${op} b`, `a${op}b`]) {
        expect(shape(line)).toEqual({
          nodes: ["a", "b"],
          edges: 1,
          edge: { from: "a", to: "b", ...style, label: undefined },
        });
      }
      for (const line of [`a ${op} |"c"| b`, `a${op}|"c"|b`, `a ${op}|"c"| b`, `a${op} |c| b`]) {
        expect(shape(line)).toEqual({
          nodes: ["a", "b"],
          edges: 1,
          edge: { from: "a", to: "b", ...style, label: "c" },
        });
      }
    });
  }

  it("takes the arrowhead of an inline label from the closing half", () => {
    expect(shape("a -- yes --> b").edge).toMatchObject({ dashed: false, end: "arrow", label: "yes" });
    expect(shape("a == yes ==> b").edge).toMatchObject({ thick: true, end: "arrow", label: "yes" });
    expect(shape("a -. yes .-> b").edge).toMatchObject({ dashed: true, end: "arrow", label: "yes" });
    expect(shape("a -.yes.-> b").edge).toMatchObject({ dashed: true, end: "arrow", label: "yes" });
    expect(shape("a -- yes --- b").edge).toMatchObject({ end: "none", label: "yes" });
  });

  it("keeps a dash inside an id but not the one that starts a link", () => {
    expect(shape("my-node-->b").edge).toMatchObject({ from: "my-node", to: "b" });
    expect(shape("a-b-.->c").edge).toMatchObject({ from: "a-b", to: "c", dashed: true });
    expect(shape("a.b-->c").edge).toMatchObject({ from: "a.b", to: "c" });
  });

  it("reads cross and circle arrowheads instead of inventing nodes x and o", () => {
    expect(shape("a --x b")).toMatchObject({ nodes: ["a", "b"], edge: { end: "cross" } });
    expect(shape("a --o b")).toMatchObject({ nodes: ["a", "b"], edge: { end: "dot" } });
    expect(shape("a x--x b")).toMatchObject({ nodes: ["a", "b"], edge: { start: "cross", end: "cross" } });
    expect(shape("a---ob")).toMatchObject({ nodes: ["a", "b"], edge: { end: "dot" } });
    expect(shape("a --> odd")).toMatchObject({ nodes: ["a", "odd"], edge: { end: "arrow" } });
  });

  it("fans out an ampersand list on the target side too", () => {
    const model = parseMermaid("flowchart LR\n  a -.->|x| b & c --> d");
    expect(model.edges.map((e) => `${e.from}->${e.to}${e.dashed ? " dotted" : ""}`)).toEqual([
      "a->b dotted",
      "a->c dotted",
      "b->d",
      "c->d",
    ]);
  });

  it("skips a :::class marker rather than reading the class as a node", () => {
    const model = parseMermaid("flowchart LR\n  a:::hot -.-> b");
    expect([...model.nodes.keys()]).toEqual(["a", "b"]);
    expect(model.edges.map((e) => `${e.from}->${e.to}`)).toEqual(["a->b"]);
  });

  it("draws no edge for a link Mermaid does not have", () => {
    expect(shape("a =.=> b").edges).toBe(0);
  });
});

describe("parseMermaid — structure", () => {
  it("reads direction from the header and from a `direction` line", () => {
    expect(parseMermaid("flowchart LR\n a-->b").direction).toBe("LR");
    expect(parseMermaid("graph TD\n a-->b").direction).toBe("TB");
    expect(parseMermaid("flowchart\n direction RL\n a-->b").direction).toBe("RL");
  });

  it("reads subgraphs and their members", () => {
    const model = parseMermaid(`flowchart LR
  subgraph edge["the edge"]
    cdn[CDN]
    gateway[GW]
  end
  db[(DB)]
  gateway --> db`);

    expect(model.subgraphs).toHaveLength(1);
    expect(model.subgraphs[0]!.id).toBe("edge");
    expect(model.subgraphs[0]!.title).toBe("the edge");
    expect(model.subgraphs[0]!.members.sort()).toEqual(["cdn", "gateway"]);
    expect(model.nodes.has("db")).toBe(true);
  });

  it("ignores comments, including a `-->` inside one", () => {
    const model = parseMermaid("flowchart LR\n  %% a --> b\n  c --> d");
    expect(model.edges.map((e) => `${e.from}->${e.to}`)).toEqual(["c->d"]);
  });

  it("does not treat a `%%` inside a quoted label as a comment", () => {
    const model = parseMermaid('flowchart LR\n  a["100%% done"] --> b');
    expect(model.nodes.get("a")!.label).toContain("100");
    expect(model.edges).toHaveLength(1);
  });

  it("ignores styling statements", () => {
    const model = parseMermaid(`flowchart LR
  a --> b
  classDef big fill:#f00
  class a big
  style b stroke:#0f0
  linkStyle 0 stroke:#00f
  click a "https://example.com"`);

    expect([...model.nodes.keys()].sort()).toEqual(["a", "b"]);
    expect(model.edges).toHaveLength(1);
  });

  it("returns an empty model for a family it does not parse", () => {
    const model = parseMermaid("sequenceDiagram\n  A->>B: hi");
    expect(model.family).toBe("sequence");
    expect(model.nodes.size).toBe(0);
  });

  it("survives a half-typed line without throwing", () => {
    for (const partial of ["flowchart LR\n  a[", "flowchart LR\n  a -->", "flowchart LR\n  a[(x"]) {
      expect(() => parseMermaid(partial)).not.toThrow();
    }
  });
});

describe("parseMermaid — class diagrams", () => {
  const source = `classDiagram
  class Order {
    <<entity>>
    +int id
    +Money total
    +place() bool
    +cancel() void
  }
  class Customer {
    +string name
  }
  Customer "1" --> "*" Order : places
  Order "1" *-- "*" LineItem`;

  const model = parseMermaid(source);

  it("does not read members as node declarations", () => {
    expect([...model.nodes.keys()].sort()).toEqual(["Customer", "LineItem", "Order"]);
  });

  it("splits members into attribute and method compartments", () => {
    expect(model.nodes.get("Order")!.sections).toEqual([
      { items: ["+int id", "+Money total"] },
      { items: ["+place() bool", "+cancel() void"] },
    ]);
  });

  it("reads a stereotype", () => {
    expect(model.nodes.get("Order")!.stereotype).toBe("entity");
  });

  it("reads relations, dropping cardinalities", () => {
    expect(model.edges.map((e) => `${e.from}->${e.to}`)).toEqual([
      "Customer->Order",
      "Order->LineItem",
    ]);
    expect(model.edges[0]!.label).toBe("places");
  });

  it("gives composition no arrowhead, since the engine draws the diamond", () => {
    expect(model.edges[1]!.arrowEnd).toBe(false);
    expect(model.edges[0]!.arrowEnd).toBe(true);
  });

  it("supports the one-line member form", () => {
    const one = parseMermaid("classDiagram\n  Order : +int id\n  Order : +place() bool");
    expect(one.nodes.get("Order")!.sections![0]!.items).toEqual(["+int id", "+place() bool"]);
  });
});

describe("parseMermaid — ER diagrams", () => {
  const model = parseMermaid(`erDiagram
  CUSTOMER ||--o{ ORDER : places
  ORDER ||--|{ LINE_ITEM : contains
  CUSTOMER {
    string name
    string email PK "the login"
  }`);

  it("reads entities and their attributes", () => {
    expect([...model.nodes.keys()].sort()).toEqual(["CUSTOMER", "LINE_ITEM", "ORDER"]);
    expect(model.nodes.get("CUSTOMER")!.sections).toEqual([
      { items: ["string name", "string email PK"] },
    ]);
  });

  it("reads crow's-foot relations and their labels", () => {
    expect(model.edges.map((e) => `${e.from}->${e.to}`)).toEqual([
      "CUSTOMER->ORDER",
      "ORDER->LINE_ITEM",
    ]);
    expect(model.edges[0]!.label).toBe("places");
  });

  it("draws no arrowhead, because the crow's foot is the notation", () => {
    expect(model.edges.every((e) => !e.arrowEnd)).toBe(true);
  });
});

describe("parseMermaid — state diagrams", () => {
  const source = `stateDiagram-v2
  [*] --> Idle
  Idle --> Running: start
  Running --> Done: finish
  Done --> [*]
  state "Long name" as Idle`;

  const model = parseMermaid(source);

  it("does not turn a transition label into a node", () => {
    expect([...model.nodes.keys()].sort()).toEqual(["Done", "Idle", "Running"]);
  });

  it("reads colon-form transition labels", () => {
    expect(model.edges.find((e) => e.to === "Running")!.label).toBe("start");
  });

  it("skips the [*] terminal, which the source never names", () => {
    expect(model.nodes.has("[*]")).toBe(false);
    expect(model.edges.every((e) => e.from !== "[*]" && e.to !== "[*]")).toBe(true);
  });

  it("applies a `state \"…\" as id` rename", () => {
    expect(model.nodes.get("Idle")!.label).toBe("Long name");
  });

  it("reads a composite state as a subgraph", () => {
    const composite = parseMermaid("stateDiagram-v2\n  state Outer {\n    A --> B\n  }");
    expect(composite.subgraphs.map((s) => s.id)).toEqual(["Outer"]);
    expect(composite.subgraphs[0]!.members.sort()).toEqual(["A", "B"]);
  });
});

describe("nested subgraphs", () => {
  const nested = `flowchart TB
  subgraph outer[Outer]
    subgraph inner[Inner]
      a --> b
    end
    c
  end
  d`;

  it("records which subgraph a nested one sits in", () => {
    const model = parseMermaid(nested);
    const inner = model.subgraphs.find((s) => s.id === "inner")!;
    const outer = model.subgraphs.find((s) => s.id === "outer")!;

    expect(inner.parent).toBe("outer");
    expect(outer.parent).toBeUndefined();
  });

  it("lists nested members on the enclosing subgraph too", () => {
    const model = parseMermaid(nested);
    const outer = model.subgraphs.find((s) => s.id === "outer")!;

    expect(outer.members).toContain("a");
    expect(outer.members).toContain("c");
  });

  it("records nesting for a composite state as well", () => {
    const model = parseMermaid(`stateDiagram-v2
  state Outer {
    state Inner {
      A --> B
    }
  }`);

    expect(model.subgraphs.find((s) => s.id === "Inner")?.parent).toBe("Outer");
  });
});

describe("parseMermaid — names that run over several lines", () => {
  const located = (source: string, id: string) => text(source, locateMermaid(source).nodes.get(id));

  it("reads a node label with a line break in it, quoted or not", () => {
    for (const label of ['"first\nsecond"', "first\n    second", '"first\r\nsecond"', '"first<br>second"', '"first\\nsecond"']) {
      const source = `flowchart TD\n  a[${label}] --> b`;
      const model = parseMermaid(source);

      expect([...model.nodes.keys()], label).toEqual(["a", "b"]);
      expect(model.nodes.get("a")!.label).toBe("first\nsecond");
      expect(located(source, "a")).toBe(`a[${label}]`);
      expect(text(source, locateMermaid(source).edges.get("a->b"))).toBe(`a[${label}] --> b`);
    }
  });

  it("reads them in every bracket shape", () => {
    const model = parseMermaid('flowchart TD\n  a("x\ny") --> b{"x\ny"}\n  c[("x\ny")]\n  d[/"x\ny"/] --> e[/"x\ny"\\]');
    expect([...model.nodes.values()].map((n) => n.label)).toEqual(Array(5).fill("x\ny"));
    expect([...model.nodes.values()].map((n) => n.shape)).toEqual([
      "round",
      "diamond",
      "cylinder",
      "parallelogram",
      "trapezoid",
    ]);
  });

  it("finds a subgraph whose title has a line break", () => {
    for (const title of ['["first\nsecond"]', "[first\nsecond]", ' ["first\nsecond"]']) {
      const source = `flowchart TD\n  subgraph one${title}\n    a\n  end\n  one --> b`;
      const model = parseMermaid(source);

      expect(model.subgraphs.map((s) => [s.id, s.title, s.members])).toEqual([["one", "first\nsecond", ["a"]]]);
      expect(located(source, "one")).toBe(`subgraph one${title}`);
    }
  });

  it("reads an edge label with a line break", () => {
    for (const line of ["a -->|first\nsecond| b", 'a -->|"first\nsecond"| b', 'a -- "first\nsecond" --> b']) {
      const source = `flowchart TD\n  ${line}\n  b --> c`;
      const model = parseMermaid(source);

      expect(model.edges.map((e) => [e.from, e.to, e.label])).toEqual([
        ["a", "b", "first\nsecond"],
        ["b", "c", undefined],
      ]);
      expect(text(source, locateMermaid(source).edges.get("a->b"))).toBe(line);
    }
  });

  it("drops a comment line inside a label, as Mermaid does", () => {
    const model = parseMermaid('flowchart TD\n  a["first\n%% hidden\nsecond"]');
    expect(model.nodes.get("a")!.label).toBe("first\nsecond");
  });

  it("reads a Markdown label without its markers", () => {
    const model = parseMermaid('flowchart TD\n  a["`first\n  **second** _one_ snake_case_name`"]');
    expect(model.nodes.get("a")!.label).toBe("first\nsecond one snake_case_name");
  });

  it("follows a link onto the next line", () => {
    const edges = (source: string) =>
      parseMermaid(`flowchart TD\n${source}`).edges.map((e) => `${e.from}->${e.to}`);

    expect(edges("  a -->\n  b\n  b --> c")).toEqual(["a->b", "b->c"]);
    expect(edges("  a\n  --> b")).toEqual(["a->b"]);
    expect(edges("  a -->\n%% note\n  b")).toEqual(["a->b"]);
    expect(edges("  a\n  b")).toEqual([]);
  });

  it("reads a state, a class and an entity with a two-line name", () => {
    const state = 'stateDiagram-v2\n  state "first\nsecond" as s1\n  s1 --> s2';
    expect(parseMermaid(state).nodes.get("s1")!.label).toBe("first\nsecond");
    expect(located(state, "s1")).toBe('state "first\nsecond" as s1');

    const cls = 'classDiagram\n  class A["first\nsecond"]\n  A --> B';
    expect(parseMermaid(cls).nodes.get("A")!.label).toBe("first\nsecond");
    expect(located(cls, "A")).toBe('A["first\nsecond"]');

    const er = 'erDiagram\n  p["first<br>second"] {\n    string x\n  }\n  p ||--o{ q : has';
    expect(parseMermaid(er).nodes.get("p")).toMatchObject({
      label: "first\nsecond",
      sections: [{ items: ["string x"] }],
    });
  });
});

describe("parseMermaid — subgraph ids", () => {
  const ids = (source: string) =>
    parseMermaid(`flowchart TD\n${source}`).subgraphs.map((s) => [s.id, s.title, s.parent]);

  it("numbers a title with spaces the way Mermaid does, by the order they close", () => {
    expect(
      ids(
        "subgraph Outer Box\nsubgraph Inner One\na\nend\nsubgraph three\nc\nend\nsubgraph Inner Two\nb\nend\nend",
      ),
    ).toEqual([
      ["subGraph3", "Outer Box", undefined],
      ["subGraph0", "Inner One", "subGraph3"],
      ["three", "three", "subGraph3"],
      ["subGraph2", "Inner Two", "subGraph3"],
    ]);
  });

  it("takes the id out of the quotes, and keeps one written with a space before its title", () => {
    expect(ids('subgraph "Title"\na\nend')).toEqual([["Title", "Title", undefined]]);
    expect(ids('subgraph "My\nTitle"\na\nend')).toEqual([["subGraph0", "My\nTitle", undefined]]);
    expect(ids("subgraph my id [My Title]\na\nend")).toEqual([["my id", "My Title", undefined]]);
  });

  it("counts a trailing space as part of the title, because Mermaid does", () => {
    expect(ids("subgraph one  \na\nend")).toEqual([["subGraph0", "one", undefined]]);
    expect(ids("subgraph one\r\na\r\nend\r\n")).toEqual([["one", "one", undefined]]);
  });

  it("closes a subgraph written with semicolons", () => {
    const model = parseMermaid("flowchart TD; subgraph one [My Title]; a; end; a --> b;");
    expect(model.subgraphs.map((s) => [s.id, s.members])).toEqual([["one", ["a"]]]);
    expect(model.edges.map((e) => `${e.from}->${e.to}`)).toEqual(["a->b"]);
  });

  it("nests a subgraph that another one names, but not two that share an edge", () => {
    expect(ids("subgraph inner\na\nend\nsubgraph outer\ninner\nc\nend")).toEqual([
      ["inner", "inner", "outer"],
      ["outer", "outer", undefined],
    ]);
    expect(ids("subgraph A\nx\nend\nsubgraph B\ny\nend\nA --> B").map(([, , parent]) => parent)).toEqual([
      undefined,
      undefined,
    ]);
    expect(ids("subgraph A\nB\nend\nsubgraph B\nA\nend")[0]![2]).toBe("B");
    expect(ids("subgraph A\nB\nend\nsubgraph B\nA\nend")[1]![2]).toBeUndefined();
  });

  it("keeps a direction inside a subgraph to that subgraph", () => {
    expect(parseMermaid("flowchart LR\nsubgraph one\ndirection TB\na\nend").direction).toBe("LR");
  });
});

describe("parseMermaid — flowchart text that is not a node", () => {
  const ids = (source: string) => [...parseMermaid(source).nodes.keys()];

  it("reads an apostrophe as an apostrophe", () => {
    const model = parseMermaid("flowchart TD\n  a[don't] --> b\n  c[it's] --> d");
    expect(model.nodes.get("a")!.label).toBe("don't");
    expect(model.nodes.get("c")!.label).toBe("it's");
    expect(model.edges).toHaveLength(2);
  });

  it("skips front matter, directives and the accessible description", () => {
    expect(ids("---\ntitle: Hello World\n---\nflowchart TD\n  a --> b")).toEqual(["a", "b"]);
    expect(ids("flowchart TD\n  accDescr {\n    one --> two\n  }\n  a --> b")).toEqual(["a", "b"]);

    const directive = '%%{\n  init: { "flowchart": {} }\n}%%\nflowchart TD\n  a --> b';
    expect(detectMermaidType(directive)).toBe("flowchart");
    expect(ids(directive)).toEqual(["a", "b"]);
  });

  it("reads the label and shape out of @{ }", () => {
    const model = parseMermaid(
      'flowchart TD\n  a@{ shape: cyl, label: "first\nsecond" } --> b@{\n    shape: diam\n    label: hello there\n  }\n  c[X]@{ shape: hex }',
    );
    expect([...model.nodes.values()].map((n) => [n.id, n.label, n.shape])).toEqual([
      ["a", "first\nsecond", "cylinder"],
      ["b", "hello there", "diamond"],
      ["c", "X", "hexagon"],
    ]);
  });

  it("reads an edge id as part of the edge", () => {
    const model = parseMermaid("flowchart TD\n  a e1@--> b\n  e1@{ animate: true }");
    expect([...model.nodes.keys()]).toEqual(["a", "b"]);
    expect(model.edges.map((e) => `${e.from}->${e.to}`)).toEqual(["a->b"]);
  });

  it("points an edge at its own statement when a line holds two", () => {
    const source = "flowchart TD\n  a --> b; c --> d";
    const index = locateMermaid(source);
    expect(text(source, index.edges.get("a->b"))).toBe("a --> b");
    expect(text(source, index.edges.get("c->d"))).toBe("c --> d");
  });

  it("turns character codes into characters", () => {
    expect(parseMermaid('flowchart TD\n  a["#9829; #amp; #35;1"]').nodes.get("a")!.label).toBe("♥ & #1");
  });
});

describe("parseMermaid — containers in class and state diagrams", () => {
  it("reads a namespace with its classes", () => {
    const source = 'classDiagram\n  namespace Shop.Cart {\n    class A {}\n    class B\n  }\n  A --> C';
    const model = parseMermaid(source);

    expect(model.subgraphs.map((s) => [s.id, s.title, s.parent, s.members])).toEqual([
      ["Shop", "Shop", undefined, []],
      ["Shop.Cart", "Cart", "Shop", ["A", "B"]],
    ]);
    expect(text(source, locateMermaid(source).nodes.get("Shop.Cart"))).toBe("namespace Shop.Cart");
    expect([...model.nodes.keys()]).toEqual(["A", "B", "C"]);
  });

  it("points a class at where it is declared, not at an earlier relation", () => {
    const source = "classDiagram\n  A --> B\n  class B {\n    +int x\n  }";
    const index = locateMermaid(source);
    expect(index.nodes.get("B")!.from).toBe(source.lastIndexOf("B {"));
    expect(text(source, index.nodes.get("A"))).toBe("A");
  });

  it("reads descriptions, titled composites and notes", () => {
    const model = parseMermaid(`stateDiagram-v2
  state "Big one" as Outer {
    a --> b
    --
    c --> d
  }
  s1 : first
  s1 : second
  Outer --> s1:::hot
  note right of s1
    Important
  end note`);

    expect(model.subgraphs.map((s) => [s.id, s.title, s.members])).toEqual([
      ["Outer", "Big one", ["a", "b", "c", "d"]],
    ]);
    expect(model.nodes.get("s1")!.label).toBe("first\nsecond");
    expect([...model.nodes.keys()].sort()).toEqual(["Outer", "a", "b", "c", "d", "s1"]);
    expect(model.edges.map((e) => `${e.from}->${e.to}`)).toEqual(["a->b", "c->d", "Outer->s1"]);
  });
});
