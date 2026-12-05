import { describe, expect, it } from "vitest";

import { changesBetween, type TextChange } from "./changes";

function apply(text: string, changes: readonly TextChange[]): string {
  let out = "";
  let at = 0;
  for (const c of changes) {
    out += text.slice(at, c.from) + c.insert;
    at = c.to;
  }
  return out + text.slice(at);
}

describe("changesBetween", () => {
  it("has nothing to do for the same text", () => {
    expect(changesBetween("a\nb", "a\nb")).toEqual([]);
  });

  it("touches only the ends of lines when trailing spaces go", () => {
    const before = "flowchart LR  \n  a --> b \n  b --> c\n";
    const after = "flowchart LR\n  a --> b\n  b --> c\n";
    const changes = changesBetween(before, after);

    expect(changes).toEqual([
      { from: 12, to: 14, insert: "" },
      { from: 24, to: 25, insert: "" },
    ]);
    expect(apply(before, changes)).toBe(after);
  });

  it("replaces one word in place, so a cursor elsewhere stays put", () => {
    const before = "flowchart LR\n  api --> db\n  db --> api\n";
    const after = "flowchart LR\n  store --> db\n  db --> store\n";
    const changes = changesBetween(before, after);

    expect(changes.every((c) => c.to - c.from <= 3)).toBe(true);
    expect(apply(before, changes)).toBe(after);
  });

  it("falls back to one span when lines were added or removed", () => {
    const before = "a\nb\nc";
    const after = "a\nx\ny\nc";
    const changes = changesBetween(before, after);

    expect(changes).toHaveLength(1);
    expect(changes[0]).toEqual({ from: 2, to: 3, insert: "x\ny" });
    expect(apply(before, changes)).toBe(after);
  });

  it("handles repeated characters at the seam", () => {
    for (const [a, b] of [
      ["aaa", "aa"],
      ["aa", "aaaa"],
      ["abab", "ab"],
      ["", "x"],
      ["x", ""],
    ]) {
      expect(apply(a!, changesBetween(a!, b!))).toBe(b);
    }
  });
});
