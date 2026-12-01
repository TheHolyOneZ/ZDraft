import { dirName, joinPath } from "./path";

export function exportDefaultPath(
  diagram: { path: string | null; name: string },
  root: string | null,
  ext: string,
): string {
  const file = `${diagram.name.replace(/\.[^.]+$/, "") || "diagram"}.${ext}`;
  const folder = diagram.path ? dirName(diagram.path) : (root ?? "");
  return folder ? joinPath(folder, file) : file;
}
