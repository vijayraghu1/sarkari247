import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { optimize } from 'svgo';
import { groups, plannedCount } from '../src/content/launch';

describe('private launch outline', () => {
  it('lists each planned tool once under a nonempty category', () => {
    const names = groups.flatMap((group) => [...group.tools]);
    expect(new Set(groups.map((group) => group.name)).size).toBe(7);
    expect(groups.every((group) => group.tools.length > 0)).toBe(true);
    expect(plannedCount).toBe(27);
    expect(new Set(names).size).toBe(plannedCount);
  });
  it('matches every tool in the approved acceptance matrix', () => {
    const plan = readFileSync('planning/08-performance-quality.md', 'utf8');
    const entries = Array.from(plan.matchAll(/^\| T\d\d \| ([^|]+) \|/gm), (match) => match[1]);
    expect(groups.flatMap((group) => [...group.tools]).sort()).toEqual(entries.sort());
  });
});

it('applies SVG selectors with the patched parser used by the Astro optimizer', () => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg"><style>path.blue{fill:blue}</style><path class="blue" d="M0 0h10v10z"/></svg>';
  const result = optimize(svg).data;
  expect(result).toMatch(/<path\b[^>]*\bfill(?:="|:)(?:blue|#00f)"/);
  expect(result).not.toContain('<style');
});
