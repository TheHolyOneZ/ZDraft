import { describe, expect, it } from "vitest";

import { trimTrailingSpaces } from "./eol";

describe("trimTrailingSpaces", () => {
  it("drops spaces and tabs at the end of every line", () => {
    expect(trimTrailingSpaces("flowchart LR \n  a --> b\t \n  b --> c  ")).toBe(
      "flowchart LR\n  a --> b\n  b --> c",
    );
  });

  it("keeps indentation, blank lines and spaces inside a line", () => {
    const source = "flowchart LR\n\n  a -->|two words| b\n    c\n";
    expect(trimTrailingSpaces(source)).toBe(source);
  });

  it("empties a line made only of spaces without removing it", () => {
    expect(trimTrailingSpaces("a\n   \nb")).toBe("a\n\nb");
  });
});
