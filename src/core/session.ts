import { ToolError } from './errors';

export type Artifact =
  Readonly<{ kind: 'text'; value: string }> | Readonly<{ kind: 'file'; value: File }>;
export function textArtifact(value: string): Artifact & { kind: 'text' } {
  return Object.freeze({ kind: 'text', value });
}
export function fileArtifact(value: File): Artifact & { kind: 'file' } {
  return Object.freeze({ kind: 'file', value });
}

// Each workspace owns its original, a bounded undo stack and at most one running operation.
// Invalidate the ticket before aborting so a late response cannot revive cleared state.
export class Session<T extends Artifact> {
  #original: T | undefined;
  #history: T[] = [];
  #job: AbortController | null = null;
  get original() {
    return this.#original;
  }
  get current() {
    return this.#history.at(-1) ?? this.original;
  }
  get canUndo() {
    return this.#history.length > 0;
  }
  get busy() {
    return this.#job !== null;
  }
  start(input: T) {
    this.reset();
    this.#original = input;
  }
  cancel() {
    const job = this.#job;
    this.#job = null;
    job?.abort();
  }
  reset() {
    this.cancel();
    this.#history = [];
    this.#original = undefined;
  }
  undo() {
    this.cancel();
    this.#history.pop();
    return this.current;
  }
  async run<R>(execute: (input: T, signal: AbortSignal) => Promise<R>, commit?: (result: R) => T) {
    const input = this.current;
    if (!input) throw new ToolError('invalid');
    this.cancel();
    const job = new AbortController();
    this.#job = job;
    try {
      const result = await execute(input, job.signal);
      if (this.#job !== job) throw new ToolError('cancelled');
      if (commit) {
        const next = commit(result);
        if (next.kind !== input.kind) throw new ToolError('incompatible');
        if (next.value !== input.value) {
          this.#history.push(next);
          if (this.#history.length > 8) this.#history.shift();
        }
      }
      return result;
    } catch (error) {
      if (this.#job !== job) throw new ToolError('cancelled');
      throw error instanceof ToolError ? error : new ToolError('failed');
    } finally {
      if (this.#job === job) this.#job = null;
    }
  }
}
