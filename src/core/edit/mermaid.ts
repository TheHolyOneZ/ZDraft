import {
  detectMermaidType,
  parseMermaid,
  type FlowParts,
  type NodeForm,
} from "../locate/mermaid";
import type { NodeShape, SourceRange } from "../model/scene";
import {
  spliceAll,
  type LayoutKnob,
  type LayoutTuner,
  type SemanticEditor,
  type SourceEdit,
} from "./types";

const FORMS: readonly NodeForm[] = [
  { open: "[[", close: "]]", shape: "subroutine" },
  { open: "[(", close: ")]", shape: "cylinder" },
  { open: "[/", close: "/]", shape: "parallelogram" },
  { open: "[/", close: "\\]", shape: "trapezoid" },
  { open: "((", close: "))", shape: "circle" },
  { open: "([", close: "])", shape: "stadium" },
  { open: "{{", close: "}}", shape: "hexagon" },
  { open: "[", close: "]", shape: "rect" },
  { open: "(", close: ")", shape: "round" },
  { open: "{", close: "}", shape: "diamond" },
];

const SHAPES = FORMS.map((f) => f.shape);

const DATA_WORDS: Partial<Record<NodeShape, string>> = {
  subroutine: "fr-rect",
  cylinder: "cyl",
  parallelogram: "lean-r",
  trapezoid: "trap-b",
  circle: "circle",
  stadium: "stadium",
  hexagon: "hex",
  rect: "rect",
  round: "rounded",
  diamond: "diam",
};

const KEYWORDS = new Set([
  "flowchart",
  "graph",
  "subgraph",
  "end",
  "direction",
  "classDef",
  "class",
  "style",
  "linkStyle",
  "click",
  "state",
  "note",
  "participant",
  "actor",
]);

function masked(source: string): string {
  const out = source.split("");
  let i = 0;

  while (i < source.length) {
    if (source.startsWith("%%", i)) {
      while (i < source.length && source[i] !== "\n") out[i++] = " ";
      continue;
    }
    if (source[i] === '"') {
      out[i++] = " ";
      while (i < source.length && source[i] !== '"') out[i++] = " ";
      if (i < source.length) out[i++] = " ";
      continue;
    }
    i += 1;
  }

  return out.join("");
}

export function idOccurrences(source: string, id: string): SourceRange[] {
  if (id === "") return [];

  const text = masked(source);
  const out: SourceRange[] = [];

  const type = detectMermaidType(source);
  const wording = type === "flowchart" ? parseMermaid(source).wording : null;
  const worded = (at: number) =>
    wording
      ? wording.some((range) => at >= range.from && at < range.to)
      : insideLabel(text, at) || (COLON_TEXT.has(type) && afterColon(text, at));

  const pattern = new RegExp(
    `(^|[^\\w.-]|--|[-.]\\.-)(${escaped(id)})(?![\\w.]|-(?=[^>\\-.]))`,
    "g",
  );

  for (const match of text.matchAll(pattern)) {
    const from = match.index + match[1]!.length;

    if (worded(from)) continue;
    out.push({ from, to: from + id.length });
  }

  return out;
}

const COLON_TEXT = new Set(["state", "class", "er"]);

function escaped(id: string): string {
  return id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function afterColon(text: string, at: number): boolean {
  const lineStart = text.lastIndexOf("\n", at - 1) + 1;
  return /(?:^|[^:]):(?!:)/.test(text.slice(lineStart, at));
}

function insideLabel(text: string, at: number): boolean {
  const lineStart = text.lastIndexOf("\n", at - 1) + 1;
  const line = text.slice(lineStart, at);

  let depth = 0;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === "[" || ch === "(" || ch === "{") depth += 1;
    else if (ch === "]" || ch === ")" || ch === "}") depth = Math.max(0, depth - 1);
  }
  return depth > 0;
}

const BREAK = /<br\s*\/?>|\\n|\r?\n[^\S\n]*/i;

function rowsOf(text: string, was = ""): string {
  const joiner = BREAK.exec(was)?.[0] ?? "<br>";
  return text
    .split("\n")
    .map((row) => row.trim())
    .join(joiner);
}

function quotedLabel(text: string, was = ""): string {
  return `"${rowsOf(text.replace(/"/g, "#quot;"), was)}"`;
}

function asLabel(text: string, was = ""): string {
  return /[[\](){}|"<>\n]|^[/\\]|[/\\]$/.test(text) ? quotedLabel(text, was) : text;
}

function applied(
  source: string,
  edits: ReadonlyArray<{ range: SourceRange; text: string }>,
  label: string,
): SourceEdit {
  const { source: out, changed } = spliceAll(source, edits);
  return { source: out, changed, label };
}

function at(offset: number): SourceRange {
  return { from: offset, to: offset };
}

function flowParts(source: string, id: string): FlowParts | null {
  return parseMermaid(source).nodes.get(id)?.parts ?? null;
}

function dataEntry(source: string, data: SourceRange, entry: string) {
  const row = /\n([^\S\n]*)\S/.exec(source.slice(data.from, data.to));
  return row
    ? { range: at(data.from + row.index), text: `\n${row[1]}${entry}` }
    : { range: at(data.from), text: ` ${entry},` };
}

function labelFlowNode(source: string, id: string, next: string): SourceEdit | null {
  const parts = flowParts(source, id);
  if (!parts) return null;

  const done = `Relabel ${id}`;
  if (parts.label) {
    const was = source.slice(parts.label.from, parts.label.to);
    const text = parts.dataLabel ? quotedLabel(next, was) : asLabel(next, was);
    return applied(source, [{ range: parts.label, text }], done);
  }
  if (parts.data) {
    return applied(source, [dataEntry(source, parts.data, `label: ${quotedLabel(next)}`)], done);
  }
  return applied(source, [{ range: at(parts.id.to), text: `[${asLabel(next)}]` }], done);
}

function shapeFlowNode(source: string, id: string, next: NodeShape): SourceEdit | null {
  const form = FORMS.find((f) => f.shape === next);
  const parts = form && flowParts(source, id);
  if (!form || !parts) return null;

  const done = `Reshape ${id}`;
  const word = DATA_WORDS[next];
  if (word && parts.dataShape) {
    return applied(source, [{ range: parts.dataShape, text: word }], done);
  }
  if (word && parts.data && !parts.body) {
    return applied(source, [dataEntry(source, parts.data, `shape: ${word}`)], done);
  }

  if (!parts.body || !parts.form) {
    return applied(source, [{ range: at(parts.id.to), text: `${form.open}${id}${form.close}` }], done);
  }

  const inner = source.slice(
    parts.body.from + id.length + parts.form.open.length,
    parts.body.to - parts.form.close.length,
  );
  return applied(source, [{ range: parts.body, text: `${id}${form.open}${inner}${form.close}` }], done);
}

function declareAbove(source: string, id: string, statement: string): SourceEdit | null {
  const first = parseMermaid(source).nodes.get(id)?.range.from;
  if (first === undefined) return null;

  const lineStart = source.lastIndexOf("\n", first - 1) + 1;
  const indent = /^[ \t]*/.exec(source.slice(lineStart))![0];
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  return applied(
    source,
    [{ range: at(lineStart), text: `${indent}${statement}${eol}` }],
    `Relabel ${id}`,
  );
}

function labelState(source: string, id: string, next: string): SourceEdit | null {
  const name = escaped(id);
  const rows: Array<{ text: SourceRange; line: SourceRange }> = [];
  const pattern = new RegExp(
    `^(?:([^\\S\\n]*state\\s+")([^"]*)"\\s+as\\s+${name}(?![\\w.-])` +
      `|([^\\S\\n]*${name}[^\\S\\n]*:(?!:)[^\\S\\n]*)([^\\r\\n]*))[^\\n]*\\n?`,
    "gm",
  );

  for (const match of source.matchAll(pattern)) {
    const from = match.index + (match[1] ?? match[3])!.length;
    const to = from + (match[2] ?? match[4])!.length;
    rows.push({ text: { from, to }, line: { from: match.index, to: match.index + match[0].length } });
  }

  const [first, ...rest] = rows;
  if (!first) return declareAbove(source, id, `state ${quotedLabel(next)} as ${id}`);

  const was = source.slice(first.text.from, first.text.to);
  const joiner = /\n/.test(was) ? was : "";
  return applied(
    source,
    [
      { range: first.text, text: quotedLabel(next, joiner).slice(1, -1) },
      ...rest.map((row) => ({ range: row.line, text: "" })),
    ],
    `Relabel ${id}`,
  );
}

function labelDeclared(
  source: string,
  id: string,
  next: string,
  declared: RegExp,
  statement: (text: string) => string,
): SourceEdit | null {
  const match = declared.exec(source);
  if (!match) return declareAbove(source, id, statement(quotedLabel(next)));

  const nameEnd = match.index + match[1]!.length;
  if (match[3] === undefined) {
    return applied(source, [{ range: at(nameEnd), text: `[${quotedLabel(next)}]` }], `Relabel ${id}`);
  }

  const from = nameEnd + match[2]!.length;
  const was = /\n/.test(match[3]) ? match[3] : "";
  return applied(
    source,
    [{ range: { from, to: from + match[3].length }, text: quotedLabel(next, was) }],
    `Relabel ${id}`,
  );
}

function labelClass(source: string, id: string, next: string): SourceEdit | null {
  const declared = new RegExp(
    `^([^\\S\\n]*class\\s+${escaped(id)})(?![\\w.~$-])(?:(\\s*\\[\\s*)("[^"]*")\\s*\\])?`,
    "m",
  );
  return labelDeclared(source, id, next, declared, (text) => `class ${id}[${text}]`);
}

function labelEntity(source: string, id: string, next: string): SourceEdit | null {
  const name = escaped(id);
  const declared = new RegExp(
    `^([^\\S\\n]*(?:"${name}"|${name}))(?:([^\\S\\n]*\\[\\s*)("[^"]*"|[^\\]"\\n]*)\\]|(?=[^\\S\\n]*(?:\\{|\\r?$)))`,
    "m",
  );
  const written = /^[\w.-]+$/.test(id) ? id : `"${id}"`;
  return labelDeclared(source, id, next, declared, (text) => `${written}[${text}]`);
}

function freeSubgraphName(source: string, title: string): string {
  const base = title.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_|_$/g, "") || "group";
  if (idOccurrences(source, base).length === 0) return base;

  for (let n = 2; ; n += 1) {
    const candidate = `${base}_${n}`;
    if (idOccurrences(source, candidate).length === 0) return candidate;
  }
}

const MERMAID_KNOBS: readonly LayoutKnob[] = [
  {
    id: "direction",
    label: "Direction",
    note: "Which way the flow runs. The single biggest change to how a diagram reads.",
    kind: "choice",
    fallback: "TD",
    choices: [
      { value: "TD", label: "Top down" },
      { value: "LR", label: "Left to right" },
      { value: "BT", label: "Bottom to top" },
      { value: "RL", label: "Right to left" },
    ],
  },
  {
    id: "nodeSpacing",
    label: "Node gap",
    note: "Pixels between nodes on the same rank.",
    kind: "number",
    fallback: "50",
    min: 10,
    max: 200,
    step: 5,
  },
  {
    id: "rankSpacing",
    label: "Rank gap",
    note: "Pixels between one rank and the next.",
    kind: "number",
    fallback: "50",
    min: 10,
    max: 300,
    step: 5,
  },
  {
    id: "curve",
    label: "Edges",
    note: "How edges bend. Linear suits architecture; basis suits a busy graph.",
    kind: "choice",
    fallback: "basis",
    choices: [
      { value: "basis", label: "Basis" },
      { value: "linear", label: "Straight" },
      { value: "step", label: "Orthogonal" },
      { value: "cardinal", label: "Cardinal" },
      { value: "monotoneX", label: "Monotone" },
    ],
  },
];

const IN_INIT = new Set(["nodeSpacing", "rankSpacing", "curve"]);

const HEADER = /^([ \t]*)(flowchart|graph)([ \t]+)(TB|TD|BT|RL|LR)?/m;

const INIT = /^[ \t]*%%\{\s*init\s*:\s*(\{[\s\S]*?\})\s*\}%%[ \t]*\n?/m;

function readInit(source: string): { flowchart: Record<string, unknown>; whole: Record<string, unknown> } | null {
  const match = INIT.exec(source);
  if (!match) return null;

  try {
    const normalised = match[1]!
      .replace(/'/g, '"')
      .replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g, '$1"$2"$3');

    const parsed = JSON.parse(normalised) as Record<string, unknown>;
    const flowchart = (parsed.flowchart ?? {}) as Record<string, unknown>;
    return { flowchart, whole: parsed };
  } catch {
    return null;
  }
}

export const mermaidTuner: LayoutTuner = {
  knobs: MERMAID_KNOBS,

  read(source) {
    const out: Record<string, string> = {};

    const header = HEADER.exec(source);
    if (header?.[4]) out.direction = header[4] === "TB" ? "TD" : header[4];

    const init = readInit(source);
    for (const knob of MERMAID_KNOBS) {
      if (!IN_INIT.has(knob.id)) continue;
      const value = init?.flowchart[knob.id];
      if (value !== undefined) out[knob.id] = String(value);
    }

    return out;
  },

  set(source, knob, value) {
    const spec = MERMAID_KNOBS.find((k) => k.id === knob);
    if (!spec) return null;

    if (knob === "direction") {
      const header = HEADER.exec(source);
      if (!header || header.index === undefined) return null;

      const from = header.index + header[1]!.length + header[2]!.length + header[3]!.length;
      const to = from + (header[4]?.length ?? 0);

      const { source: out, changed } = spliceAll(source, [{ range: { from, to }, text: value }]);
      return { source: out, changed, label: `Set direction to ${value}` };
    }

    if (!IN_INIT.has(knob)) return null;

    const existing = readInit(source);
    const match = INIT.exec(source);

    if (match && !existing) return null;

    const config = { ...(existing?.whole ?? {}) };
    const flowchart = { ...(existing?.flowchart ?? {}) };

    if (value === spec.fallback) delete flowchart[knob];
    else flowchart[knob] = spec.kind === "number" ? Number(value) : value;

    if (Object.keys(flowchart).length === 0) delete config.flowchart;
    else config.flowchart = flowchart;

    const label = value === spec.fallback ? `Reset ${knob}` : `Set ${knob} to ${value}`;

    if (Object.keys(config).length === 0) {
      if (!match) return { source, changed: [], label };

      const { source: out, changed } = spliceAll(source, [
        { range: { from: match.index, to: match.index + match[0].length }, text: "" },
      ]);
      return { source: out, changed, label };
    }

    const directive = `%%{init: ${JSON.stringify(config)}}%%\n`;

    if (match) {
      const { source: out, changed } = spliceAll(source, [
        { range: { from: match.index, to: match.index + match[0].length }, text: directive },
      ]);
      return { source: out, changed, label };
    }

    const header = HEADER.exec(source);
    const at = header?.index ?? 0;

    const { source: out, changed } = spliceAll(source, [
      { range: { from: at, to: at }, text: directive },
    ]);
    return { source: out, changed, label };
  },
};

export const mermaidEditor: SemanticEditor = {
  tuning: mermaidTuner,
  shapes: SHAPES,

  idProblem(name) {
    const trimmed = name.trim();
    if (trimmed === "") return "A name is needed.";
    if (KEYWORDS.has(trimmed)) return `“${trimmed}” is a Mermaid keyword.`;
    if (/[\s]/.test(trimmed)) return "A Mermaid id cannot contain a space.";
    if (/[[\](){}|"<>&;#]/.test(trimmed)) return "A Mermaid id cannot contain brackets or punctuation.";
    if (/^-/.test(trimmed)) return "A Mermaid id cannot start with a dash.";
    return null;
  },

  rename(source, id, next) {
    const trimmed = next.trim();
    if (trimmed === "" || trimmed === id) return null;

    const occurrences = idOccurrences(source, id);
    if (occurrences.length === 0) return null;

    const { source: out, changed } = spliceAll(
      source,
      occurrences.map((range) => ({ range, text: trimmed })),
    );

    return { source: out, changed, label: `Rename ${id} to ${trimmed}` };
  },

  setLabel(source, id, next) {
    if (next.trim() === "") return null;

    switch (detectMermaidType(source)) {
      case "flowchart":
        return labelFlowNode(source, id, next);
      case "state":
        return labelState(source, id, next);
      case "class":
        return labelClass(source, id, next);
      case "er":
        return labelEntity(source, id, next);
      default:
        return null;
    }
  },

  group(source, ids, title) {
    if (ids.length === 0 || detectMermaidType(source) !== "flowchart") return null;

    const name = freeSubgraphName(source, title);
    const lead = source.endsWith("\n") ? "" : "\n";
    const body = ids.map((id) => `    ${id}`).join("\n");
    const block = `${lead}  subgraph ${name}[${asLabel(title)}]\n${body}\n  end\n`;

    const { source: out, changed } = spliceAll(source, [
      { range: { from: source.length, to: source.length }, text: block },
    ]);

    return { source: out, changed, label: `Group ${ids.length} nodes` };
  },

  setShape(source, id, next) {
    return detectMermaidType(source) === "flowchart" ? shapeFlowNode(source, id, next) : null;
  },

  handles(diagramType) {
    return diagramType === "flowchart" ? ["shape", "group"] : [];
  },
};
