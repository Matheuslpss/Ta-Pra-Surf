// Shared fetch helpers for the Open-Meteo APIs.

export async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  // no-store so the browser never hands us an old response
  const res = await fetch(url, { signal, cache: 'no-store' });
  if (!res.ok) throw new Error(`Open-Meteo responded ${res.status}`);
  return (await res.json()) as T;
}

/** Open-Meteo returns an object for one location and an array for several. */
export const asArray = <T>(json: T | T[]): T[] => (Array.isArray(json) ? json : [json]);
