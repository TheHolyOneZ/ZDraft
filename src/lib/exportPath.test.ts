import { describe, expect, it } from "vitest";

import { exportDefaultPath } from "./exportPath";

describe("exportDefaultPath", () => {
  it("suggests the diagram's own folder", () => {
    expect(
      exportDefaultPath({ path: "/home/z/docs/flow.mmd", name: "flow.mmd" }, "/home/z", "svg"),
    ).toBe("/home/z/docs/flow.svg");
  });

  it("keeps Windows separators", () => {
    expect(
      exportDefaultPath({ path: "C:\\work\\arch\\net.dot", name: "net.dot" }, null, "png"),
    ).toBe("C:\\work\\arch\\net.png");
  });

  it("works for a file at the root of a drive", () => {
    expect(exportDefaultPath({ path: "D:\\net.d2", name: "net.d2" }, null, "pdf")).toBe("D:\\net.pdf");
  });

  it("falls back to the open folder for a diagram that was never saved", () => {
    expect(exportDefaultPath({ path: null, name: "untitled" }, "/home/z/docs", "svg")).toBe(
      "/home/z/docs/untitled.svg",
    );
  });

  it("offers just the name when there is no folder at all", () => {
    expect(exportDefaultPath({ path: null, name: "untitled" }, null, "png")).toBe("untitled.png");
  });

  it("names it diagram when the name is only an ending", () => {
    expect(exportDefaultPath({ path: "/d/.mmd", name: ".mmd" }, null, "svg")).toBe("/d/diagram.svg");
  });

  it("does not mistake a dot in a folder name for an ending", () => {
    expect(exportDefaultPath({ path: "/d/v1.2/flow.mmd", name: "flow.mmd" }, null, "pdf")).toBe(
      "/d/v1.2/flow.pdf",
    );
  });
});
