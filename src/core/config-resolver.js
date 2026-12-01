/**
 * Resolve layered UI configuration.
 * Ordinary layers are ordered low -> high. Mandatory constraints are applied last.
 * Arrays and scalar values replace; plain objects merge recursively.
 */
const UNSAFE_KEYS = new Set(["__proto__", "prototype", "constructor"]);

const isPlainObject = (value) =>
  value !== null &&
  typeof value === "object" &&
  (Object.getPrototypeOf(value) === Object.prototype ||
    Object.getPrototypeOf(value) === null);

function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (isPlainObject(value)) {
    const output = {};
    for (const [key, child] of Object.entries(value)) {
      if (UNSAFE_KEYS.has(key)) throw new TypeError(`Unsafe configuration key: ${key}`);
      Object.defineProperty(output, key, {
        value: clone(child), enumerable: true, configurable: true, writable: true,
      });
    }
    return output;
  }
  return value;
}

function mergeWithSources(target, incoming, sourceName, sources, prefix = "") {
  if (!isPlainObject(incoming)) return clone(incoming);
  const output = isPlainObject(target) ? clone(target) : {};

  for (const [key, value] of Object.entries(incoming)) {
    if (UNSAFE_KEYS.has(key)) throw new TypeError(`Unsafe configuration key: ${key}`);
    const path = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(value)) {
      output[key] = mergeWithSources(output[key], value, sourceName, sources, path);
    } else {
      output[key] = clone(value);
      sources[path] = sourceName;
    }
  }
  return output;
}

/**
 * @param {Array<{name: string, values: object}>} layers Ordered low to high.
 * @param {Array<{name: string, values: object}>} constraints Mandatory overrides.
 * @returns {{value: object, sources: Record<string, string>}}
 */
export function resolveConfig(layers = [], constraints = []) {
  const sources = {};
  let value = {};

  for (const layer of layers) {
    if (!layer || typeof layer.name !== "string" || !isPlainObject(layer.values)) {
      throw new TypeError("Each configuration layer needs a name and a plain-object values field.");
    }
    value = mergeWithSources(value, layer.values, layer.name, sources);
  }

  for (const constraint of constraints) {
    if (!constraint || typeof constraint.name !== "string" || !isPlainObject(constraint.values)) {
      throw new TypeError("Each constraint needs a name and a plain-object values field.");
    }
    value = mergeWithSources(value, constraint.values, constraint.name, sources);
  }

  return { value, sources };
}
