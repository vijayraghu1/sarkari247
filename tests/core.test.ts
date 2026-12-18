import { describe, expect, it } from 'vitest';
import { contracts, registry, tools, recipeFor, type Contract } from '../src/core/registry';
import { Session, textArtifact, fileArtifact } from '../src/core/session';
import { clean, counts, processText, validResult } from '../src/core/text';
import { messages, problem } from '../src/core/errors';
import { workflows } from '../src/content/launch';

describe('tool boundaries', () => {
  it('validates all declared paths before exposing a pilot', () => {
    for (const [, , path] of workflows) {
      const start = tools.lookup(path[0]);
      expect(
        tools
          .validate(start.accepts[0]!, start.minimum, recipeFor(path), false)
          .map((item) => item.id),
      ).toEqual(path);
    }
    expect(tools.validate('image', 1, recipeFor(['T02', 'T01']))).toHaveLength(2);
    expect(tools.validate('image', 1, recipeFor(['T03', 'T02', 'T04', 'T01']))).toHaveLength(4);
    expect(tools.validate('image', 2, recipeFor(['T07']))[0]?.output).toBe('pdf');
    expect(() => tools.validate('pdf', 1, recipeFor(['T06']))).toThrow(messages.unavailable);
  });
  it('rejects duplicate IDs, invalid port types, cardinalities and incompatible handoffs', () => {
    const base = contracts[0]!;
    expect(() => registry([base, base])).toThrow(messages.duplicate);
    expect(() => registry([{ ...base, accepts: ['bogus'] } as unknown as Contract])).toThrow(
      messages.invalid,
    );
    expect(() => tools.validate('pdf', 1, recipeFor(['T05']), false)).toThrow(
      messages.incompatible,
    );
    expect(() => tools.validate('pdf', 2, recipeFor(['T05', 'T02']), false)).toThrow(
      messages.incompatible,
    );
    expect(() => tools.validate('text', 1, recipeFor(['T09', 'T10']))).toThrow(
      messages.incompatible,
    );
  });
  it('rejects unknown versions, extra properties, malformed settings and repeated operations', () => {
    const base = recipeFor(['T10'])[0]!;
    for (const recipe of [
      null,
      [],
      [base, base],
      [{ ...base, id: 'T99' }],
      [{ ...base, version: 2 }],
      [{ ...base, url: 'https://example.invalid' }],
      [{ ...base, settings: { script: 'bad' } }],
      [{ ...base, settings: [] }],
    ]) {
      expect(() => tools.validate('text', 1, recipe)).toThrow(messages.invalid);
    }
  });
});
describe('session isolation', () => {
  it('undo, reset, failure and late results are isolated for two customers', async () => {
    const a = new Session<ReturnType<typeof textArtifact>>();
    const b = new Session<ReturnType<typeof textArtifact>>();
    for (const [session, id] of [
      [a, 'A'],
      [b, 'B'],
    ] as const) {
      session.start(textArtifact(id + '   test'));
      expect(Object.isFrozen(session.original)).toBe(true);
      await session.run(async (source) => clean(source.value), textArtifact);
      expect(session.current?.value).toBe(id + ' test');
      expect(session.undo()?.value).toBe(id + '   test');
      const pending = Promise.withResolvers<string>();
      let signal: AbortSignal | undefined;
      const old = session.run((_, s) => {
        signal = s;
        return pending.promise;
      }, textArtifact);
      session.cancel();
      expect(signal?.aborted).toBe(true);
      await session.run(async (source) => clean(source.value), textArtifact);
      pending.resolve('stale');
      await expect(old).rejects.toMatchObject({ code: 'cancelled' });
      await expect(
        session.run(async () => {
          throw new Error('sensitive marker');
        }),
      ).rejects.toMatchObject({ code: 'failed', message: messages.failed });
      expect(session.current?.value).toBe(id + ' test');
    }
    const job = a.run(async () => 'late', textArtifact);
    a.reset();
    await expect(job).rejects.toMatchObject({ code: 'cancelled' });
    expect(a.original).toBeUndefined();
    expect(a.current).toBeUndefined();
    expect(a.canUndo).toBe(false);
    expect(b.current?.value).toBe('B test');
    b.reset();
    expect(b.current).toBeUndefined();
    expect(problem(new Error('sensitive marker'))).toBe(messages.failed);
  });
  it('replacing a file aborts its pending operation', async () => {
    const session = new Session<ReturnType<typeof fileArtifact>>();
    const a = new File(['x'], 'one.txt'),
      b = new File(['y'], 'two.txt');
    session.start(fileArtifact(a));
    const old = session.run(async (item) => item.value.text());
    session.start(fileArtifact(b));
    await expect(old).rejects.toMatchObject({ code: 'cancelled' });
    expect(session.current?.value).toBe(b);
    session.reset();
  });
});
describe('text workflow', () => {
  it('keeps meaningful Unicode sequences, normalizes whitespace and is idempotent', () => {
    const text = '  नमस्ते\t दुनिया  👩‍💻 \r\n \n\r\n e\u0301  ';
    const result = processText(text, recipeFor(['T10', 'T09']));
    expect(result.text).toBe('नमस्ते दुनिया 👩‍💻\n\ne\u0301');
    expect(clean(result.text)).toBe(result.text);
    expect(result.before).toEqual(counts(text));
    expect(result.after.words).toBe(3);
    expect(counts('e\u0301 👩‍💻')).toEqual({ words: 1, characters: 3, points: 6 });
    expect(validResult(result, text, true)).toBe(true);
    expect(validResult({ ...result, text: 'wrong' }, text, true)).toBe(false);
    expect(validResult({ ...result, after: { words: -1 } }, text, true)).toBe(false);
  });
  it('rejects binary data, oversized sources and wrong pipelines', () => {
    const path = recipeFor(['T09']);
    expect(() => processText('a\0b', path)).toThrow(messages.unreadable);
    expect(() => processText('a'.repeat(100001), path)).toThrow(messages.oversized);
    expect(() => processText('abc', recipeFor(['T10']))).toThrow(messages.incompatible);
    expect(processText(' \t ', recipeFor(['T10', 'T09'])).after.characters).toBe(0);
  });
});
