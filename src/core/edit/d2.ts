import { scanD2, type D2Key } from "../locate/d2";
import type { NodeShape, SourceRange } from "../model/scene";
import { spliceAll, type LayoutKnob, type LayoutTuner, type SemanticEditor } from "./types";

const SHAPE_WORDS: Partial<Record<NodeShape, string>> = {
  rect: "rectangle",
  round: "rectangle",
  stadium: "oval",
  circle: "circle",
  ellipse: "oval",
  diamond: "diamond",
  hexagon: "hexagon",
  parallelogram: "parallelogram",
  cylinder: "cylinder",
  queue: "queue",
  package: "package",
  step: "step",
  callout: "callout",
  stored: "stored_data",
  person: "person",
  doc: "document",
  page: "page",
  cloud: "cloud",
  text: "text",
};

const SHAPES = Object.keys(SHAPE_WORDS) as NodeShape[];

const RESERVED = new Set([
  "shape",
  "label",
  "icon",
  "style",
  "near",
  "direction",
  "constraint",
  "width",
  "height",
  "top",
  "left",
  "link",
  "tooltip",
  "class",
  "classes",
  "layers",
  "scenarios",
  "steps",
  "vars",
  "grid-rows",
  "grid-columns",
]);

function segmentsFor(source: string, id: string): SourceRange[] {
  const wanted = id.split(".");
  const out: SourceRange[] = [];

  for (const key of scanD2(source)) {
    const resolved = key.path.split(".");
    const written = key.text.split(".");

    const offset = resolved.length - written.length;
    if (offset < 0) continue;

    const at = wanted.length - 1;
    if (at < offset) continue;

    if (resolved.slice(0, wanted.length).join(".") !== id) continue;

    const local = at - offset;
    if (local >= written.length) continue;

    let from = key.range.from;
    for (let i = 0; i < local; i += 1) from += written[i]!.length + 1;

    out.push({ from, to: from + written[local]!.length });
  }

  return out;
}

function declarationOf(source: string, id: string): D2Key | null {
  for (const key of scanD2(source)) {
    if (key.path === id && !key.isEdgeEnd) return key;
  }
  return null;
}

function settingOf(
  source: string,
  path: string,
  name: string,
): { value: SourceRange; whole: SourceRange } | null {
  const wanted = path ? `${path}.${name}` : name;

  for (const key of scanD2(source)) {
    if (key.path !== wanted || key.value === null) continue;
    return { value: key.value, whole: { from: key.range.from, to: key.value.to } };
  }
  return null;
}

function indentAt(source: string, at: number): string {
  const lineStart = source.lastIndexOf("\n", Math.max(0, at - 1)) + 1;
  return /^[ \t]*/.exec(source.slice(lineStart))?.[0] ?? "";
}

function endOfLine(source: string, at: number): number {
  const nl = source.indexOf("\n", at);
  return nl === -1 ? source.length : nl;
}

function asLabel(text: string): string {
  const trimmed = text.replace(/\n/g, "\\n");
  return /[{}:;#|<>&"'\n]|->|--/.test(trimmed) || trimmed !== trimmed.trim()
    ? `"${trimmed.replace(/"/g, '\\"')}"`
    : trimmed;
}

const BLOCK_TEXT = /^([^\S\n]*:[^\S\n]*)(\|+)([^\n|]*)\n[\s\S]*?\2/;

function blockTextOf(source: string, at: number): { range: SourceRange; write(text: string): string } | null {
  const match = BLOCK_TEXT.exec(source.slice(at));
  if (!match) return null;

  const from = at + match[1]!.length;
  const indent = indentAt(source, at);
  return {
    range: { from, to: at + match[0].length },
    write(text) {
      const rows = text.split("\n").map((row) => (row.trim() === "" ? "" : `${indent}  ${row}`));
      return [`${match[2]}${match[3]}`, ...rows, `${indent}${match[2]}`].join("\n");
    },
  };
}

const D2_KNOBS: readonly LayoutKnob[] = [
  {
    id: "direction",
    label: "Direction",
    note: "Which way the diagram flows. The single biggest change to how it reads.",
    kind: "choice",
    fallback: "down",
    choices: [
      { value: "down", label: "Top down" },
      { value: "right", label: "Left to right" },
      { value: "up", label: "Bottom to top" },
      { value: "left", label: "Right to left" },
    ],
  },
];

export const d2Tuner: LayoutTuner = {
  knobs: D2_KNOBS,

  read(source) {
    const out: Record<string, string> = {};
    for (const knob of D2_KNOBS) {
      const found = settingOf(source, "", knob.id);
      if (found) out[knob.id] = source.slice(found.value.from, found.value.to).trim();
    }
    return out;
  },

  set(source, knob, value) {
    const spec = D2_KNOBS.find((k) => k.id === knob);
    if (!spec) return null;

    const existing = settingOf(source, "", knob);

    if (value === spec.fallback) {
      if (!existing) return { source, changed: [], label: `Set ${knob}` };

      const to = Math.min(endOfLine(source, existing.whole.to) + 1, source.length);
      const from = source.lastIndexOf("\n", existing.whole.from - 1) + 1;

      const { source: out, changed } = spliceAll(source, [{ range: { from, to }, text: "" }]);
      return { source: out, changed, label: `Reset ${knob}` };
    }

    if (existing) {
      const { source: out, changed } = spliceAll(source, [{ range: existing.value, text: value }]);
      return { source: out, changed, label: `Set ${knob} to ${value}` };
    }

    const { source: out, changed } = spliceAll(source, [
      { range: { from: 0, to: 0 }, text: `${knob}: ${value}\n` },
    ]);
    return { source: out, changed, label: `Set ${knob} to ${value}` };
  },
};

export const d2Editor: SemanticEditor = {
  shapes: SHAPES,
  tuning: d2Tuner,

  idProblem(name) {
    const trimmed = name.trim();
    if (trimmed === "") return "A name is needed.";
    if (/->|--|<-/.test(trimmed)) return "That looks like a connection, not a name.";

    for (const segment of trimmed.split(".")) {
      if (segment === "") return "A name cannot have an empty part between dots.";
      if (RESERVED.has(segment)) return `“${segment}” configures a shape in D2.`;
      if (/[{}:;#|<>]/.test(segment)) return "A D2 id cannot contain { } : ; # | < or >.";
    }
    return null;
  },

  rename(source, id, next) {
    const problem = d2Editor.idProblem(next);
    if (problem) return null;

    const parent = id.slice(0, id.lastIndexOf(".") + 1);
    if (!next.startsWith(parent) || next.slice(parent.length).includes(".")) return null;

    const ranges = segmentsFor(source, id);
    if (ranges.length === 0) return null;

    const local = next.slice(parent.length);
    const { source: out, changed } = spliceAll(
      source,
      ranges.map((range) => ({ range, text: local })),
    );
    return { source: out, changed, label: `Rename ${id} to ${next}` };
  },

  setLabel(source, id, next) {
    const declaration = declarationOf(source, id);
    if (!declaration) return null;

    const text = asLabel(next);

    const explicit = settingOf(source, id, "label");
    if (explicit) {
      const { source: out, changed } = spliceAll(source, [{ range: explicit.value, text }]);
      return { source: out, changed, label: `Relabel ${id}` };
    }

    if (declaration.value) {
      const { source: out, changed } = spliceAll(source, [
        { range: declaration.value, text },
      ]);
      return { source: out, changed, label: `Relabel ${id}` };
    }

    const at = declaration.range.to;
    const block = blockTextOf(source, at);
    if (block) {
      const { source: out, changed } = spliceAll(source, [
        { range: block.range, text: block.write(next) },
      ]);
      return { source: out, changed, label: `Relabel ${id}` };
    }

    const { source: out, changed } = spliceAll(source, [
      { range: { from: at, to: at }, text: `: ${text}` },
    ]);
    return { source: out, changed, label: `Relabel ${id}` };
  },

  setShape(source, id, next) {
    const word = SHAPE_WORDS[next];
    if (!word) return null;

    const declaration = declarationOf(source, id);
    if (!declaration) return null;

    const existing = settingOf(source, id, "shape");
    if (existing) {
      const { source: out, changed } = spliceAll(source, [{ range: existing.value, text: word }]);
      return { source: out, changed, label: `Reshape ${id}` };
    }

    const line = endOfLine(source, declaration.range.to);
    const indent = indentAt(source, declaration.range.from);
    const local = id.slice(id.lastIndexOf(".") + 1);

    const { source: out, changed } = spliceAll(source, [
      { range: { from: line, to: line }, text: `\n${indent}${local}.shape: ${word}` },
    ]);
    return { source: out, changed, label: `Reshape ${id}` };
  },
};
