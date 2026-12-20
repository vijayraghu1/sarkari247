import { expect, it } from 'vitest';
import { choices, paths, routeFor } from '../src/content/choices';
import { walkthroughs } from '../src/content/workflow-guides';
import { guides, schema, base } from '../src/content/search';

it('covers every tool with an input, a result and a two-way link to a worked example', () => {
  const ids = guides.map((g) => g.id).sort();
  expect(Object.keys(choices).sort()).toEqual(ids);
  expect(paths.flatMap((r) => r.ids).sort()).toEqual(ids);
  for (const { page, lesson } of walkthroughs) {
    const references = lesson.steps.flatMap(([, , ...tools]) => tools);
    references.forEach((id) => expect(ids).toContain(id));
    const related = guides.filter((g) => routeFor(g.id).path === page.path);
    for (const guide of related) {
      expect(references).toContain(guide.id);
      const data = schema(guide);
      expect(data).toMatchObject({
        url: base + guide.path,
        isAccessibleForFree: true,
        hasPart: { step: guide.steps.map((text, index) => ({ text, position: index + 1 })) },
      });
      expect(choices[guide.id]!.every((s) => s.trim().length > 4)).toBe(true);
    }
  }
});
