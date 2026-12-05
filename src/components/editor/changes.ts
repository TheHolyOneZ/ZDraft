export interface TextChange {
  from: number;
  to: number;
  insert: string;
}

export function changesBetween(before: string, after: string): TextChange[] {
  if (before === after) return [];

  const was = before.split("\n");
  const now = after.split("\n");
  if (was.length !== now.length) return [spanChange(before, after, 0)];

  const out: TextChange[] = [];
  let offset = 0;
  for (let i = 0; i < was.length; i++) {
    const a = was[i]!;
    const b = now[i]!;
    if (a !== b) out.push(spanChange(a, b, offset));
    offset += a.length + 1;
  }
  return out;
}

function spanChange(a: string, b: string, offset: number): TextChange {
  const shorter = Math.min(a.length, b.length);

  let start = 0;
  while (start < shorter && a[start] === b[start]) start++;

  let end = 0;
  while (end < shorter - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;

  return { from: offset + start, to: offset + a.length - end, insert: b.slice(start, b.length - end) };
}
