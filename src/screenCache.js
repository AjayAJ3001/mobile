/**
 * Last data each list screen showed, kept in memory only.
 * Lets Load entry and Truck details open instantly with the previous list,
 * then refresh from the server. Cleared on logout so another login never sees it.
 */
const cache = new Map();

export function cached(key) {
  return cache.get(key);
}

export function remember(key, value) {
  cache.set(key, value);
}

export function clearScreenCache() {
  cache.clear();
}
