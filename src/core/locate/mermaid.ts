import type { ArrowKind, Compartment, Family, NodeShape, SourceRange } from "../model/scene";
import { edgeId } from "../model/scene";
import type { LocateIndex } from "./types";

export function detectMermaidType(source: string): string {
  for (const raw of blankUnread(source).split("\n")) {
    const line = raw.trim();
    if (line === "" || line.startsWith("%%")) continue;

    const word = /^(\w[\w-]*)/.exec(line)?.[1] ?? "";
    switch (word) {
      case "graph":
      case "flowchart":
        return "flowchart";
      case "flowchart-v2":
        return "flowchart";
      case "stateDiagram":
      case "stateDiagram-v2":
        return "state";
      case "classDiagram":
      case "classDiagram-v2":
        return "class";
      case "erDiagram":
        return "er";
      case "sequenceDiagram":
        return "sequence";
      case "gantt":
      case "pie":
      case "journey":
      case "mindmap":
      case "timeline":
      case "gitGraph":
      case "quadrantChart":
      case "sankey-beta":
      case "xychart-beta":
      case "block-beta":
      case "requirementDiagram":
      case "C4Context":
      case "C4Container":
      case "C4Component":
      case "C4Dynamic":
      case "C4Deployment":
        return word;
      default:
        return word || "unknown";
    }
  }

  return "unknown";
}

export function familyForMermaidType(type: string): Family {
  switch (type) {
    case "flowchart":
    case "state":
    case "class":
    case "er":
    case "requirementDiagram":
    case "C4Context":
    case "C4Container":
    case "C4Component":
    case "C4Dynamic":
    case "C4Deployment":
      return "graph";
    case "sequence":
      return "sequence";
    default:

      return "passthrough";
  }
}

export interface NodeForm {
  open: string;
  close: string;
  shape: NodeShape;
}

export interface FlowParts {
  id: SourceRange;

  body?: SourceRange;
  form?: NodeForm;

  label?: SourceRange;

  data?: SourceRange;
  dataLabel?: SourceRange;
  dataShape?: SourceRange;
}

export interface ParsedNode {
  id: string;
  label: string;
  shape: NodeShape;
  range: SourceRange;

  parts?: FlowParts;

  sections?: Compartment[];

  stereotype?: string;
}

export interface ParsedEdge {
  from: string;
  to: string;
  label?: string;

  dashed: boolean;
  thick: boolean;
  arrowEnd: boolean;
  arrowStart: boolean;
  startHead?: ArrowKind;
  endHead?: ArrowKind;
  range: SourceRange;
}

export interface ParsedSubgraph {
  id: string;
  title?: string;
  range: SourceRange;

  members: string[];

  parent?: string;
}

export const NODE_FORMS: readonly NodeForm[] = [
  { open: "[[", close: "]]", shape: "subroutine" },
  { open: "[(", close: ")]", shape: "cylinder" },
  { open: "[/", close: "\\]", shape: "trapezoid" },
  { open: "[\\", close: "/]", shape: "trapezoid" },
  { open: "[/", close: "/]", shape: "parallelogram" },
  { open: "[\\", close: "\\]", shape: "parallelogram" },
  { open: "(((", close: ")))", shape: "circle" },
  { open: "((", close: "))", shape: "circle" },
  { open: "([", close: "])", shape: "stadium" },
  { open: "{{", close: "}}", shape: "hexagon" },
  { open: "[", close: "]", shape: "rect" },
  { open: "(", close: ")", shape: "round" },
  { open: "{", close: "}", shape: "diamond" },
  { open: ">", close: "]", shape: "note" },
];

const DATA_SHAPES: Readonly<Record<string, NodeShape>> = {
  rect: "rect", rectangle: "rect", proc: "rect", process: "rect",
  rounded: "round", event: "round",
  stadium: "stadium", pill: "stadium", terminal: "stadium",
  subroutine: "subroutine", subprocess: "subroutine", subproc: "subroutine",
  "fr-rect": "subroutine", "framed-rectangle": "subroutine",
  cyl: "cylinder", cylinder: "cylinder", database: "cylinder", db: "cylinder",
  circle: "circle", circ: "circle", "dbl-circ": "circle", "double-circle": "circle",
  diam: "diamond", diamond: "diamond", decision: "diamond", question: "diamond",
  hex: "hexagon", hexagon: "hexagon", prepare: "hexagon",
  "lean-r": "parallelogram", "lean-right": "parallelogram", "in-out": "parallelogram",
  "lean-l": "parallelogram", "lean-left": "parallelogram", "out-in": "parallelogram",
  "trap-b": "trapezoid", "trapezoid-bottom": "trapezoid", trapezoid: "trapezoid", priority: "trapezoid",
  "trap-t": "trapezoid", "trapezoid-top": "trapezoid", "inv-trapezoid": "trapezoid", manual: "trapezoid",
  doc: "doc", document: "doc",
  cloud: "cloud",
  tri: "triangle", triangle: "triangle", extract: "triangle",
  text: "text",
};

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  quot: '"',
  amp: "&",
  lt: "<",
  gt: ">",
  apos: "'",
  nbsp: " ",
};

function decodeEntities(text: string): string {
  return text.replace(/#(\w+);/g, (whole, name: string) => {
    if (/^\d+$/.test(name)) {
      const code = Number(name);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[name] ?? whole;
  });
}

function unquote(raw: string): string {
  const text = raw.trim();
  return text.length >= 2 && text.startsWith('"') && text.endsWith('"') ? text.slice(1, -1) : text;
}

function tidyRows(rows: string[]): string {
  return rows
    .map((row) => row.trim().replace(/\s+/g, " "))
    .join("\n")
    .trim();
}

function cleanLabel(raw: string): string {
  return decodeEntities(tidyRows(unquote(raw).split(/\r?\n|<br\s*\/?>/i)));
}

const GAP = "\v";

function ungap(text: string): string {
  return text.split(GAP).join("");
}

function flowLabel(raw: string): string {
  const text = unquote(ungap(raw));

  const markdown = /^\s*`([\s\S]*)`\s*$/.exec(text);
  if (!markdown) return decodeEntities(tidyRows(text.split(/\\n|\n|<br\s*\/?>/i)));

  const plain = markdown[1]!
    .replace(/(\*\*|\*)(?=\S)([\s\S]*?\S)\1/g, "$2")
    .replace(/(^|\W)(__|_)(?=\S)([\s\S]*?\S)\2(?!\w)/g, "$1$3");
  return decodeEntities(tidyRows(plain.split(/(?:\n|<br\s*\/?>)+/i)));
}

const ID_RE = /[A-Za-z0-9_À-￿](?:[\w.À-￿]|-(?=[^>\-.]))*/y;

export interface MermaidModel {
  type: string;
  family: Family;
  direction: "TB" | "BT" | "LR" | "RL";
  nodes: Map<string, ParsedNode>;
  edges: ParsedEdge[];
  subgraphs: ParsedSubgraph[];

  wording: SourceRange[];
}

export function parseMermaid(source: string): MermaidModel {
  const type = detectMermaidType(source);
  const model: MermaidModel = {
    type,
    family: familyForMermaidType(type),
    direction: "TB",
    nodes: new Map(),
    edges: [],
    subgraphs: [],
    wording: [],
  };

  if (model.family !== "graph") return model;

  if (type === "class") return parseClassDiagram(source, model);
  if (type === "er") return parseErDiagram(source, model);
  if (type === "state") return parseStateDiagram(source, model);
  return parseFlowchart(source, model);
}

function splitLines(source: string, opensName?: RegExp): Array<{ text: string; offset: number }> {
  const out: Array<{ text: string; offset: number }> = [];
  let offset = 0;

  for (const text of source.split("\n")) {
    const last = out[out.length - 1];
    if (last && opensName?.test(last.text)) last.text += `\n${text}`;
    else out.push({ text, offset });
    offset += text.length + 1;
  }
  return out;
}

function stripComment(line: string): string {
  let quote: string | null = null;

  for (let i = 0; i < line.length - 1; i++) {
    const ch = line[i]!;
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "%" && line[i + 1] === "%") return line.slice(0, i);
  }

  return line;
}

function blankUnread(source: string): string {
  const gaps = (text: string) => GAP.repeat(text.length);

  return source
    .replace(/^\s*---[^\S\n]*\n[\s\S]*?\n[^\S\n]*---[^\S\n]*(?=\n|$)/, gaps)
    .replace(/%%\{[\s\S]*?\}%%/g, gaps)
    .replace(/^[^\S\n]*%%(?!\{)[^\n]*\n?/gm, gaps)
    .replace(/\r/g, GAP);
}

function matchAt(re: RegExp, text: string, at: number): RegExpExecArray | null {
  re.lastIndex = at;
  return re.exec(text);
}

function skipSpace(text: string, at: number): number {
  let i = at;
  while (i < text.length && /\s/.test(text[i]!)) i++;
  return i;
}

const HEADER = /(?:flowchart|graph)\b[^\S\n]*(TB|TD|BT|LR|RL)?/y;
const DIRECTION = /direction[^\S\n]+(TB|TD|BT|LR|RL)\b[^\n]*/y;
const ACCESSIBILITY = /accTitle\s*:[^\n]*|accDescr\s*:[^\n]*|accDescr\s*\{[^}]*\}?/y;
const STYLING = /(?:classDef|class|style|linkStyle|click)(?=\s)/y;
const SUBGRAPH = /subgraph\b[^\S\n]*/y;
const END = /end(?![\w-])/y;

function directionOf(word: string): MermaidModel["direction"] {
  return word === "TD" ? "TB" : (word as MermaidModel["direction"]);
}

function statementEnd(text: string, at: number): number {
  let i = at;

  while (i < text.length) {
    const ch = text[i]!;
    if (ch === "\n") return i;
    if (ch === ";" && !/#\w+$/.test(text.slice(Math.max(at, i - 16), i))) return i;

    const close = ch === '"' ? text.indexOf('"', i + 1) : -1;
    i = close < 0 ? i + 1 : close + 1;
  }

  return i;
}

interface OpenSubgraph {
  sub: ParsedSubgraph;
  unnamed: boolean;
}

interface FlowContext {
  text: string;
  model: MermaidModel;
  open: OpenSubgraph[];
  edgeIds: Set<string>;
}

function parseFlowchart(source: string, model: MermaidModel): MermaidModel {
  const text = blankUnread(source);
  const ctx: FlowContext = { text, model, open: [], edgeIds: new Set() };
  const parents = new Map<ParsedSubgraph, ParsedSubgraph>();

  let headed = false;
  let closed = 0;
  let i = 0;

  while (i < text.length) {
    if (/[\s;]/.test(text[i]!)) {
      i++;
      continue;
    }
    if (text.startsWith("%%", i)) {
      while (i < text.length && text[i] !== "\n") i++;
      continue;
    }

    const header = headed ? null : matchAt(HEADER, text, i);
    if (header) {
      headed = true;
      if (header[1]) model.direction = directionOf(header[1]);
      i = statementEnd(text, i);
      continue;
    }

    const direction = matchAt(DIRECTION, text, i);
    if (direction) {
      if (ctx.open.length === 0) model.direction = directionOf(direction[1]!);
      i += direction[0].length;
      continue;
    }

    const accessibility = matchAt(ACCESSIBILITY, text, i);
    if (accessibility) {
      i += accessibility[0].length;
      continue;
    }

    if (matchAt(STYLING, text, i)) {
      i = statementEnd(text, i);
      continue;
    }

    if (matchAt(SUBGRAPH, text, i)) {
      const header = readSubgraph(text, i, model);
      const outer = ctx.open[ctx.open.length - 1];
      if (outer) parents.set(header.sub, outer.sub);
      model.subgraphs.push(header.sub);
      ctx.open.push(header);
      i = header.next;
      continue;
    }

    if (matchAt(END, text, i)) {
      const done = ctx.open.pop();
      if (done) {
        if (done.unnamed) done.sub.id = `subGraph${closed}`;
        closed += 1;
      }
      i += 3;
      continue;
    }

    i = Math.max(parseStatement(ctx, i), i + 1);
  }

  for (const [sub, parent] of parents) sub.parent = parent.id;
  for (const sub of model.subgraphs) {
    if (sub.parent !== undefined) continue;
    const holder = model.subgraphs.find((s) => s.members.includes(sub.id) && !sitsIn(model, s, sub));
    if (holder) sub.parent = holder.id;
  }
  return model;
}

function sitsIn(model: MermaidModel, sub: ParsedSubgraph, outer: ParsedSubgraph): boolean {
  const seen = new Set<ParsedSubgraph>();
  let at: ParsedSubgraph | undefined = sub;

  while (at && !seen.has(at)) {
    if (at === outer) return true;
    seen.add(at);
    const parent: string | undefined = at.parent;
    at = parent === undefined ? undefined : model.subgraphs.find((s) => s.id === parent);
  }

  return false;
}

function readSubgraph(
  text: string,
  at: number,
  model: MermaidModel,
): OpenSubgraph & { next: number } {
  const nameFrom = at + matchAt(SUBGRAPH, text, at)![0].length;
  let i = nameFrom;

  const close = text[i] === '"' ? text.indexOf('"', i + 1) : -1;
  if (close >= 0) i = close + 1;
  else while (i < text.length && !/[[\n;]/.test(text[i]!)) i++;

  const nameRange = { from: nameFrom, to: i };
  const raw = ungap(text.slice(nameFrom, i));
  const name = close >= 0 ? raw.slice(1, -1).replace(/^`([\s\S]*)`$/, "$1") : raw;

  const bracket = skipSpace(text, i);
  const end = text[bracket] === "[" ? findClose(text, bracket + 1, "]") : -1;

  if (end >= 0) {
    const titleRange = { from: bracket + 1, to: end };
    model.wording.push(titleRange);
    return {
      sub: {
        id: name.trim(),
        title: flowLabel(text.slice(titleRange.from, titleRange.to)),
        range: { from: at, to: end + 1 },
        members: [],
      },
      unnamed: false,
      next: end + 1,
    };
  }

  const unnamed = /\s/.test(name);
  if (unnamed) model.wording.push(nameRange);
  const title = flowLabel(raw);

  return {
    sub: {
      id: unnamed ? title : name,
      title,
      range: { from: at, to: at + text.slice(at, i).trimEnd().length },
      members: [],
    },
    unnamed,
    next: i,
  };
}

interface LinkToken {
  dashed: boolean;
  thick: boolean;
  startHead: ArrowKind;
  endHead: ArrowKind;
  label?: string;
}

const EDGE_ID = /([^\s"@]+)@(?=[^{"])/y;

function parseStatement(ctx: FlowContext, at: number): number {
  const { text, model, open, edgeIds } = ctx;
  const made: ParsedEdge[] = [];

  let i = at;
  let end = at;

  let sources: string[] = [];
  let group: string[] = [];
  let joining = false;
  let link: LinkToken | null = null;

  while (i < text.length) {
    const ch = text[i]!;

    if (ch === ";" || text.startsWith("%%", i)) break;

    if (ch === "\n") {
      const next = skipSpace(text, i);
      const waiting = link !== null && group.length === 0;
      if (!waiting && !matchLink(text, next)) break;
      i = next;
      continue;
    }

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === "&") {
      joining = true;
      i++;
      end = i;
      continue;
    }

    if (text.startsWith(":::", i)) {
      const cls = matchAt(ID_RE, text, i + 3);
      i += 3 + (cls ? cls[0].length : 0);
      end = i;
      continue;
    }

    const linkMatch = matchLink(text, i);
    if (linkMatch) {
      sources = group;
      group = [];
      joining = false;
      link = linkMatch.link;
      if (linkMatch.label) model.wording.push(linkMatch.label);
      i = linkMatch.next;
      end = i;
      continue;
    }

    const edgeName = group.length > 0 ? matchAt(EDGE_ID, text, i) : null;
    if (edgeName) {
      edgeIds.add(edgeName[1]!);
      i += edgeName[0].length;
      end = i;
      continue;
    }

    const node = matchNode(text, i);
    if (!node) {
      i++;
      end = i;
      continue;
    }

    i = node.next;
    end = i;
    const id = node.parsed.id;
    if (edgeIds.has(id)) continue;

    declareNode(model, node.parsed);

    for (const { sub } of open) {
      if (!sub.members.includes(id)) sub.members.push(id);
    }

    if (group.length > 0 && !joining) {
      sources = [];
      link = null;
      group = [];
    }
    group.push(id);
    joining = false;

    if (!link) continue;

    for (const from of sources) {
      const edge: ParsedEdge = {
        from,
        to: id,
        label: link.label,
        dashed: link.dashed,
        thick: link.thick,
        arrowEnd: link.endHead !== "none",
        arrowStart: link.startHead !== "none",
        startHead: link.startHead,
        endHead: link.endHead,
        range: { from: at, to: at },
      };
      made.push(edge);
      model.edges.push(edge);
    }
  }

  for (const edge of made) edge.range = { from: at, to: end };
  return i;
}

function declareNode(model: MermaidModel, next: ParsedNode): void {
  const { label, data, dataLabel, dataShape, body } = next.parts!;
  if (label && !dataLabel) model.wording.push(label);
  if (data) model.wording.push(data);

  const existing = model.nodes.get(next.id);
  if (!existing) {
    model.nodes.set(next.id, next);
    return;
  }
  if (!body && !data) return;

  const before = existing.parts!;
  const labelled = Boolean(body ?? dataLabel);
  const keepsLabel = !labelled && Boolean(before.label);

  model.nodes.set(next.id, {
    id: next.id,
    label: labelled ? next.label : existing.label,
    shape: body || dataShape ? next.shape : existing.shape,
    range: keepsLabel ? existing.range : next.range,
    parts: {
      id: keepsLabel ? before.id : next.parts!.id,
      body: body ?? before.body,
      form: next.parts!.form ?? before.form,
      label: label ?? before.label,
      data: data ?? before.data,
      dataLabel: dataLabel ?? (body ? undefined : before.dataLabel),
      dataShape: dataShape ?? (body ? undefined : before.dataShape),
    },
  });
}

const HEADS: Readonly<Record<string, ArrowKind>> = { "<": "arrow", ">": "arrow", x: "cross", o: "dot" };

function headOf(mark: string | undefined): ArrowKind {
  return (mark && HEADS[mark]) || "none";
}

const LINKS: ReadonlyArray<{ re: RegExp; dashed: boolean; thick: boolean }> = [
  { re: /([xo<]?)--+([-xo>])/y, dashed: false, thick: false },
  { re: /([xo<]?)==+([=xo>])/y, dashed: false, thick: true },
  { re: /([xo<]?)-?\.+-([xo>]?)/y, dashed: true, thick: false },
  { re: /()~~~+()/y, dashed: false, thick: false },
];

const OPENERS: ReadonlyArray<{ re: RegExp; close: RegExp; dashed: boolean; thick: boolean }> = [
  { re: /([xo<]?)--/y, close: /--+([-xo>])/g, dashed: false, thick: false },
  { re: /([xo<]?)==/y, close: /==+([=xo>])/g, dashed: false, thick: true },
  { re: /([xo<]?)-\./y, close: /-?\.+-([xo>]?)/g, dashed: true, thick: false },
];

function afterQuoted(text: string, at: number): number {
  const open = skipSpace(text, at);
  const close = text[open] === '"' ? text.indexOf('"', open + 1) : -1;
  return close < 0 ? at : close + 1;
}

function matchLink(
  text: string,
  i: number,
): { link: LinkToken; label?: SourceRange; next: number } | null {
  for (const form of LINKS) {
    const m = matchAt(form.re, text, i);
    if (!m) continue;

    let next = i + m[0].length;
    let label: SourceRange | undefined;

    const bar = skipSpace(text, next);
    if (text[bar] === "|") {
      const close = text.indexOf("|", afterQuoted(text, bar + 1));
      if (close > 0) {
        label = { from: bar + 1, to: close };
        next = close + 1;
      }
    }

    return {
      link: {
        dashed: form.dashed,
        thick: form.thick,
        startHead: headOf(m[1]),
        endHead: headOf(m[2]),
        label: label && flowLabel(text.slice(label.from, label.to)),
      },
      label,
      next,
    };
  }

  for (const form of OPENERS) {
    const open = matchAt(form.re, text, i);
    if (!open) continue;

    const from = i + open[0].length;
    const close = matchAt(form.close, text, afterQuoted(text, from));
    if (!close) continue;

    const label = { from, to: close.index };
    return {
      link: {
        dashed: form.dashed,
        thick: form.thick,
        startHead: headOf(open[1]),
        endHead: headOf(close[1]),
        label: flowLabel(text.slice(label.from, label.to)) || undefined,
      },
      label,
      next: close.index + close[0].length,
    };
  }

  return null;
}

function matchNode(text: string, at: number): { parsed: ParsedNode; next: number } | null {
  const idMatch = matchAt(ID_RE, text, at);
  if (!idMatch) return null;

  const id = idMatch[0];
  let next = at + id.length;
  const parts: FlowParts = { id: { from: at, to: next } };
  let label = id;
  let shape: NodeShape = "rect";

  for (const form of NODE_FORMS) {
    if (!text.startsWith(form.open, next)) continue;

    const from = next + form.open.length;
    const close = findClose(text, from, form.close);
    if (close < 0) continue;

    next = close + form.close.length;
    label = flowLabel(text.slice(from, close)) || id;
    shape = form.shape;
    parts.form = form;
    parts.body = { from: at, to: next };
    parts.label = { from, to: close };
    break;
  }

  if (text.startsWith("@{", next)) {
    const close = dataClose(text, next + 2);
    if (close >= 0) {
      parts.data = { from: next + 2, to: close };
      parts.dataLabel = dataValue(text, parts.data, "label");
      parts.dataShape = dataValue(text, parts.data, "shape");
      next = close + 1;

      if (parts.dataLabel) {
        parts.label = parts.dataLabel;
        label = flowLabel(text.slice(parts.dataLabel.from, parts.dataLabel.to)) || id;
      }
      if (parts.dataShape) {
        const word = unquote(ungap(text.slice(parts.dataShape.from, parts.dataShape.to)));
        shape = DATA_SHAPES[word] ?? "rect";
      }
    }
  }

  return { parsed: { id, label, shape, range: { from: at, to: next }, parts }, next };
}

function dataClose(text: string, at: number): number {
  let i = at;
  while (i < text.length) {
    if (text[i] === "}") return i;
    const close = text[i] === '"' ? text.indexOf('"', i + 1) : -1;
    i = close < 0 ? i + 1 : close + 1;
  }
  return -1;
}

function dataValue(text: string, data: SourceRange, key: string): SourceRange | undefined {
  const body = text.slice(data.from, data.to);
  const masked = body.replace(/"[^"]*"/g, (quoted) => `"${"_".repeat(quoted.length - 2)}"`);
  const found = new RegExp(`(?:^|[\\s,])${key}\\s*:[^\\S\\n]*("[^"]*"|[^,\\n]+)`).exec(masked);
  if (!found) return undefined;

  const value = found[1]!.trimEnd();
  if (/^[|>]/.test(value)) return undefined;

  const from = data.from + found.index + found[0].length - found[1]!.length;
  return { from, to: from + value.length };
}

function findClose(text: string, start: number, close: string): number {
  let i = start;

  while (i < text.length) {
    if (text.startsWith(close, i)) return i;

    const ch = text[i]!;
    if (ch === '"') {
      const end = text.indexOf('"', i + 1);
      if (end < 0) return -1;
      i = end + 1;
      continue;
    }
    if (/[[\](){}]/.test(ch)) return -1;
    i++;
  }

  return -1;
}

export function locateMermaid(source: string): LocateIndex {
  const model = parseMermaid(source);
  const nodes = new Map<string, SourceRange>();
  const edges = new Map<string, SourceRange>();

  for (const [id, node] of model.nodes) nodes.set(id, node.range);
  for (const sub of model.subgraphs) nodes.set(sub.id, sub.range);

  const pairSeen = new Map<string, number>();
  for (const edge of model.edges) {
    const key = `${edge.from}->${edge.to}`;
    const ordinal = pairSeen.get(key) ?? 0;
    pairSeen.set(key, ordinal + 1);
    edges.set(edgeId(edge.from, edge.to, ordinal), edge.range);
  }

  return { nodes, edges };
}

const CLASS_RELATIONS = [
  "<|--|>", "<|..|>", "*--", "o--", "<|--", "--|>", "<|..", "..|>",
  "<--", "-->", "<..", "..>", "--", "..",
] as const;

const CARDINALITY = /^\s*"[^"]*"\s*/;

const OPEN_CLASS_NAME = /^\s*class\s+[\w.~$-]+\s*\[\s*"[^"]*$/;
const CLASS_NAME = /^class\s+([\w.~$-]+)(?:\s*\[\s*"([^"]*)"\s*\])?/;
const NAMESPACE = /^namespace\s+([\w.-]+)(?:\s*\[\s*"([^"]*)"\s*\])?\s*\{/;

function wordRange(line: string, word: string, offset: number, last = false): SourceRange {
  const at = last ? line.lastIndexOf(word) : line.indexOf(word);
  return { from: offset + at, to: offset + at + word.length };
}

function namespaceFor(model: MermaidModel, id: string, range: SourceRange): ParsedSubgraph {
  const existing = model.subgraphs.find((s) => s.id === id);
  if (existing) return existing;

  const dot = id.lastIndexOf(".");
  const parent = dot > 0 ? namespaceFor(model, id.slice(0, dot), range) : undefined;
  const sub: ParsedSubgraph = { id, title: id.slice(dot + 1), range, members: [], parent: parent?.id };
  model.subgraphs.push(sub);
  return sub;
}

function parseClassDiagram(source: string, model: MermaidModel): MermaidModel {
  const lines = splitLines(source, OPEN_CLASS_NAME);
  const pairSeen = new Map<string, number>();
  const declaredAt = new Set<string>();

  let openClass: { node: ParsedNode; attributes: string[]; methods: string[] } | null = null;
  let namespace: ParsedSubgraph | null = null;

  const ensure = (id: string, from: number, to: number): ParsedNode => {
    const existing = model.nodes.get(id);
    if (existing) return existing;

    const node: ParsedNode = { id, label: id, shape: "rect", range: { from, to } };
    model.nodes.set(id, node);
    return node;
  };

  const addMember = (target: NonNullable<typeof openClass>, raw: string) => {
    const member = raw.trim();
    if (member === "") return;

    if (/^<<.*>>$/.test(member)) {
      target.node.stereotype = member.slice(2, -2).trim();
      return;
    }
    if (member.includes("(")) target.methods.push(member);
    else target.attributes.push(member);
  };

  const closeClass = () => {
    if (!openClass) return;
    const sections: Compartment[] = [];
    if (openClass.attributes.length) sections.push({ items: openClass.attributes });
    if (openClass.methods.length) sections.push({ items: openClass.methods });
    if (sections.length) openClass.node.sections = sections;
    openClass = null;
  };

  for (const { text, offset } of lines) {
    const line = blankClassMarks(stripComment(text));
    const trimmed = line.trim();
    if (trimmed === "" || /^classDiagram(?:-v2)?\b/.test(trimmed)) continue;

    if (openClass) {
      if (trimmed === "}") {
        closeClass();
        continue;
      }
      addMember(openClass, trimmed);
      continue;
    }

    if (trimmed === "}") {
      namespace = null;
      continue;
    }

    const opened = NAMESPACE.exec(trimmed);
    if (opened) {
      const from = offset + line.indexOf(trimmed);
      const range = { from, to: from + opened[0].slice(0, -1).trimEnd().length };
      namespace = namespaceFor(model, opened[1]!, range);
      namespace.range = range;
      if (opened[2]) namespace.title = cleanLabel(opened[2]);
      continue;
    }

    if (/^(?:direction|namespace|style|classDef|cssClass|click|note|link|callback)\b/.test(trimmed)) {
      const dir = /^direction\s+(TB|TD|BT|LR|RL)\b/.exec(trimmed);
      if (dir) model.direction = dir[1] === "TD" ? "TB" : (dir[1] as MermaidModel["direction"]);
      continue;
    }

    const declared = CLASS_NAME.exec(trimmed);
    if (declared) {
      const id = declared[1]!;
      const lead = line.indexOf(trimmed);
      const at = offset + lead + trimmed.indexOf(id, 5);
      const range = { from: at, to: offset + lead + declared[0].length };
      const node = ensure(id, range.from, range.to);
      if (!declaredAt.has(id)) node.range = range;
      declaredAt.add(id);
      if (declared[2]) node.label = cleanLabel(declared[2]);
      if (namespace && !namespace.members.includes(id)) namespace.members.push(id);

      const body = /^\s*\{([^}]*)(\})?/.exec(trimmed.slice(declared[0].length));
      if (body) {
        openClass = { node, attributes: [], methods: [] };
        addMember(openClass, body[1]!);
        if (body[2]) closeClass();
      }
      continue;
    }

    const relation = matchClassRelation(trimmed);
    if (relation) {
      const from = wordRange(line, relation.from, offset);
      const to = wordRange(relationHead(line), relation.to, offset, true);
      ensure(relation.from, from.from, from.to);
      ensure(relation.to, to.from, to.to);

      const key = `${relation.from}->${relation.to}`;
      const ordinal = pairSeen.get(key) ?? 0;
      pairSeen.set(key, ordinal + 1);

      model.edges.push({
        from: relation.from,
        to: relation.to,
        label: relation.label,
        dashed: relation.dashed,
        thick: false,
        arrowEnd: relation.arrowEnd,
        arrowStart: relation.arrowStart,
        range: { from: offset + line.indexOf(trimmed), to: offset + line.trimEnd().length },
      });
      continue;
    }

    const member = /^([\w.~$-]+)\s*:\s*(.+)$/.exec(trimmed);
    if (member) {
      const id = member[1]!;
      const at = offset + line.indexOf(id);
      const node = ensure(id, at, at + id.length);
      const holder = { node, attributes: [], methods: [] };
      addMember(holder, member[2]!);

      const sections = node.sections ?? [];
      const items = [...holder.attributes, ...holder.methods];
      if (items.length) {
        if (sections.length === 0) sections.push({ items: [] });
        sections[0]!.items.push(...items);
        node.sections = sections;
      }
    }
  }

  closeClass();
  return model;
}

function relationHead(line: string): string {
  const colon = line.replace(/"[^"]*"/g, (quoted) => "_".repeat(quoted.length)).indexOf(":");
  return colon < 0 ? line : line.slice(0, colon);
}

function blankClassMarks(line: string): string {
  return line.replace(/:::[\w-]+/g, (mark) => " ".repeat(mark.length));
}

interface ClassRelation {
  from: string;
  to: string;
  label?: string;
  dashed: boolean;
  arrowEnd: boolean;
  arrowStart: boolean;
}

function matchClassRelation(line: string): ClassRelation | null {
  for (const op of CLASS_RELATIONS) {
    const at = line.indexOf(op);
    if (at <= 0) continue;

    let left = line.slice(0, at).trim();
    let rightWhole = line.slice(at + op.length);

    left = left.replace(/\s*"[^"]*"\s*$/, "").trim();
    rightWhole = rightWhole.replace(CARDINALITY, "");

    const colon = rightWhole.indexOf(":");
    const label = colon >= 0 ? cleanLabel(rightWhole.slice(colon + 1)) : undefined;
    const right = (colon >= 0 ? rightWhole.slice(0, colon) : rightWhole).trim();

    if (!/^[\w.~$-]+$/.test(left) || !/^[\w.~$-]+$/.test(right)) continue;

    return {
      from: left,
      to: right,
      label: label || undefined,
      dashed: op.includes("."),

      arrowEnd: op.includes(">"),
      arrowStart: op.startsWith("<"),
    };
  }

  return null;
}

const ER_RELATION =
  /^("[^"]+"|[\w.-]+)\s+([|}{o][|}{o]?(?:--|\.\.)[|}{o][|}{o]?)\s+("[^"]+"|[\w.-]+)\s*:\s*(.+)$/;
const ER_ENTITY = /^("[^"]+"|[\w.-]+)(?:\s*\[\s*("[^"]*"|[^\]"]*)\s*\])?\s*(?:(\{)\s*(\})?)?$/;

function parseErDiagram(source: string, model: MermaidModel): MermaidModel {
  const lines = splitLines(source);
  const pairSeen = new Map<string, number>();
  const declaredAt = new Set<string>();
  let openEntity: ParsedNode | null = null;
  let attributes: string[] = [];

  const ensure = (raw: string, from: number, to: number): ParsedNode => {
    const id = raw.replace(/^"|"$/g, "");
    const existing = model.nodes.get(id);
    if (existing) return existing;

    const node: ParsedNode = { id, label: id, shape: "rect", range: { from, to } };
    model.nodes.set(id, node);
    return node;
  };

  for (const { text, offset } of lines) {
    const line = stripComment(text);
    const trimmed = line.trim();
    if (trimmed === "" || /^erDiagram\b/.test(trimmed)) continue;

    if (openEntity) {
      if (trimmed === "}") {
        if (attributes.length) openEntity.sections = [{ items: attributes }];
        openEntity = null;
        attributes = [];
        continue;
      }

      attributes.push(trimmed.replace(/\s*"[^"]*"\s*$/, "").trim());
      continue;
    }

    const entity = ER_ENTITY.exec(trimmed);
    if (entity) {
      const from = offset + line.indexOf(trimmed);
      const range = { from, to: from + trimmed.replace(/\s*\{\s*\}?$/, "").length };
      const node = ensure(entity[1]!, range.from, range.to);
      if (!declaredAt.has(node.id)) node.range = range;
      declaredAt.add(node.id);
      if (entity[2]) node.label = cleanLabel(entity[2]) || node.id;
      if (entity[3] && !entity[4]) {
        openEntity = node;
        attributes = [];
      }
      continue;
    }

    const relation = ER_RELATION.exec(trimmed);
    if (relation) {
      const left = wordRange(line, relation[1]!, offset);
      const right = wordRange(relationHead(line), relation[3]!, offset, true);
      const from = ensure(relation[1]!, left.from, left.to).id;
      const to = ensure(relation[3]!, right.from, right.to).id;

      const key = `${from}->${to}`;
      const ordinal = pairSeen.get(key) ?? 0;
      pairSeen.set(key, ordinal + 1);

      model.edges.push({
        from,
        to,
        label: cleanLabel(relation[4]!),
        dashed: relation[2]!.includes(".."),
        thick: false,

        arrowEnd: false,
        arrowStart: false,
        range: { from: offset + line.indexOf(trimmed), to: offset + line.trimEnd().length },
      });
    }
  }

  if (openEntity && attributes.length) openEntity.sections = [{ items: attributes }];
  return model;
}

const STATE_TERMINAL = "[*]";

const OPEN_STATE_NAME = /^\s*state\s+"[^"]*$/;
const STATE_NAME = /^state\s+"([^"]*)"\s+as\s+([\w.-]+)/;

function parseStateDiagram(source: string, model: MermaidModel): MermaidModel {
  const lines = splitLines(source, OPEN_STATE_NAME);
  const pairSeen = new Map<string, number>();
  const openComposites: ParsedSubgraph[] = [];
  const described = new Map<string, string[]>();
  let inNote = false;

  const describe = (id: string, text: string) => {
    const rows = described.get(id) ?? [];
    rows.push(cleanLabel(text));
    described.set(id, rows);
  };

  const ensure = (id: string, from: number, to: number): ParsedNode | null => {
    if (id === STATE_TERMINAL) return null;

    const existing = model.nodes.get(id);
    if (existing) return existing;

    const node: ParsedNode = { id, label: id, shape: "round", range: { from, to } };
    model.nodes.set(id, node);
    for (const composite of openComposites) {
      if (!composite.members.includes(id)) composite.members.push(id);
    }
    return node;
  };

  for (const { text, offset } of lines) {
    const line = blankClassMarks(stripComment(text));
    const trimmed = line.trim();
    if (trimmed === "" || /^stateDiagram(?:-v2)?\b/.test(trimmed)) continue;

    const dir = /^direction\s+(TB|TD|BT|LR|RL)\b/.exec(trimmed);
    if (dir) {
      model.direction = dir[1] === "TD" ? "TB" : (dir[1] as MermaidModel["direction"]);
      continue;
    }

    if (trimmed === "}") {
      openComposites.pop();
      continue;
    }
    if (inNote) {
      if (/^end note\b/.test(trimmed)) inNote = false;
      continue;
    }
    if (/^note\b/.test(trimmed)) {
      inNote = /^note\s+(?:left|right)\s+of\s+[\w.-]+$/.test(trimmed);
      continue;
    }
    if (/^(?:class|classDef|style)\b/.test(trimmed)) continue;

    const lead = offset + line.indexOf(trimmed);
    const renamed = STATE_NAME.exec(trimmed);
    const plain = renamed ? null : /^state\s+([\w.-]+)(?=\s*\{)/.exec(trimmed);
    const named = renamed ?? plain;
    const range = named && { from: lead, to: lead + named[0].length };

    if (named && range && /^\s*\{/.test(trimmed.slice(named[0].length))) {
      const id = renamed ? renamed[2]! : plain![1]!;
      const at = plain ? lead + trimmed.indexOf(id, 5) : range.from;
      const sub: ParsedSubgraph = {
        id,
        title: id,
        range: { from: at, to: range.to },
        members: [],
        parent: openComposites[openComposites.length - 1]?.id,
      };
      if (renamed) describe(id, renamed[1]!);
      model.subgraphs.push(sub);
      openComposites.push(sub);
      continue;
    }

    if (renamed && range) {
      const node = ensure(renamed[2]!, range.from, range.to);
      if (node) node.range = range;
      describe(renamed[2]!, renamed[1]!);
      continue;
    }

    const transition = /^(\[\*\]|[\w.-]+)\s*-->\s*(\[\*\]|[\w.-]+)\s*(?::\s*(.*))?$/.exec(trimmed);
    if (transition) {
      const fromId = transition[1]!;
      const toId = transition[2]!;
      ensure(fromId, offset + line.indexOf(fromId), offset + line.indexOf(fromId) + fromId.length);
      ensure(toId, offset + line.lastIndexOf(toId), offset + line.lastIndexOf(toId) + toId.length);

      if (fromId !== STATE_TERMINAL && toId !== STATE_TERMINAL) {
        const key = `${fromId}->${toId}`;
        const ordinal = pairSeen.get(key) ?? 0;
        pairSeen.set(key, ordinal + 1);

        model.edges.push({
          from: fromId,
          to: toId,
          label: transition[3] ? cleanLabel(transition[3]) : undefined,
          dashed: false,
          thick: false,
          arrowEnd: true,
          arrowStart: false,
          range: { from: offset + line.indexOf(trimmed), to: offset + line.trimEnd().length },
        });
      }
      continue;
    }

    const description = /^([\w.-]+)\s*:(?!:)\s*(.+)$/.exec(trimmed);
    if (description) {
      ensure(description[1]!, lead, lead + trimmed.length);
      describe(description[1]!, description[2]!);
      continue;
    }

    const bare = /^((?!-+$)[\w.-]+)$/.exec(trimmed);
    if (bare) {
      const at = offset + line.indexOf(bare[1]!);
      ensure(bare[1]!, at, at + bare[1]!.length);
    }
  }

  for (const [id, rows] of described) {
    const sub = model.subgraphs.find((s) => s.id === id);
    const label = rows.join("\n");
    if (sub) sub.title = label;
    const node = model.nodes.get(id);
    if (node) node.label = label;
  }

  return model;
}
