// Generation history: revert, duplicate, compare and branch without touching
// the editor's normal undo stack.
export class GenerationHistory {
  constructor(limit = 40, initial = []) {
    this.limit = Math.max(2, limit);
    this.entries = initial.map((entry) => structuredClone(entry));
    this.cursor = this.entries.length - 1;
  }

  push(operation) {
    const entry = {
      id: operation.id || `gen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      generator: operation.generator || "unknown",
      generatorVersion: operation.generatorVersion || 1,
      parameters: structuredClone(operation.parameters || {}),
      seed: operation.seed ?? 1,
      source: operation.source || null,
      dependencies: structuredClone(operation.dependencies || []),
      timestamp: operation.timestamp || Date.now(),
      outputRef: operation.outputRef || null,
      branch: operation.branch || "main",
      parentId: operation.parentId || null,
    };
    this.entries = this.entries.slice(0, this.cursor + 1);
    this.entries.push(entry);
    if (this.entries.length > this.limit) this.entries.shift();
    this.cursor = this.entries.length - 1;
    return entry;
  }

  current() {
    return this.entries[this.cursor] || null;
  }

  list() {
    return this.entries.map((entry, index) => ({ ...entry, active: index === this.cursor }));
  }

  undo() {
    if (this.cursor <= 0) return null;
    this.cursor--;
    return this.entries[this.cursor];
  }

  redo() {
    if (this.cursor >= this.entries.length - 1) return null;
    this.cursor++;
    return this.entries[this.cursor];
  }

  revertTo(id) {
    const index = this.entries.findIndex((entry) => entry.id === id);
    if (index < 0) return null;
    this.cursor = index;
    return this.entries[index];
  }

  duplicate(id, overrides = {}) {
    const source = this.entries.find((entry) => entry.id === id);
    if (!source) return null;
    const copy = {
      ...structuredClone(source),
      id: undefined,
      timestamp: Date.now(),
      parentId: source.id,
      branch: overrides.branch || source.branch,
      ...overrides,
    };
    return this.push(copy);
  }

  branchFrom(id, branchName = "branch") {
    const source = this.revertTo(id);
    if (!source) return null;
    return this.duplicate(id, { branch: branchName });
  }

  compare(a, b) {
    const left = this.entries.find((entry) => entry.id === a);
    const right = this.entries.find((entry) => entry.id === b);
    if (!left || !right) return null;
    const differences = [];
    for (const key of new Set([
      ...Object.keys(left.parameters),
      ...Object.keys(right.parameters),
    ]))
      if (JSON.stringify(left.parameters[key]) !== JSON.stringify(right.parameters[key]))
        differences.push({
          key,
          a: left.parameters[key],
          b: right.parameters[key],
        });
    return {
      a: left,
      b: right,
      differences,
      sameSeed: left.seed === right.seed,
    };
  }

  toJSON() {
    return { version: 1, entries: this.entries, cursor: this.cursor, limit: this.limit };
  }

  static fromJSON(value) {
    const data = value && typeof value === "object" ? value : {};
    const history = new GenerationHistory(data.limit, Array.isArray(data.entries) ? data.entries : []);
    history.cursor = Math.max(0, Math.min(history.entries.length - 1, Number(data.cursor) || 0));
    return history;
  }
}

export function generationOperationFromResult(result, { source = null, outputRef = null, dependencies = [] } = {}) {
  return {
    generator: result.template || result.kind,
    generatorVersion: result.engineVersion || 1,
    parameters: result.config?.params || result.values || {},
    seed: result.seed,
    source,
    dependencies,
    outputRef,
  };
}