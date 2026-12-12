// A small client for Selah's API, signed in with a key made in Selah under
// Settings → AI tools. The key can read and add drawings, nothing more.

export class SelahError extends Error {}

export interface Selah {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body: unknown): Promise<T>;
}

export function selah(baseUrl: string, key: string, fetchFn: typeof fetch = fetch): Selah {
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const res = await fetchFn(new URL(path, baseUrl), {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.ok) return (await res.json()) as T;
    const text = (await res.text()).slice(0, 500);
    if (res.status === 401) throw new SelahError('Selah did not accept the key: it may be wrong, expired or removed. Make a new one in Selah under Settings → AI tools.');
    if (res.status === 403) throw new SelahError('A Selah key can only read and draw new maps; this is not allowed.');
    if (res.status === 429) throw new SelahError('Too many drawings at once. Wait a minute and try again.');
    throw new SelahError(`Selah answered ${res.status}${text ? `: ${text}` : ''}`);
  };
  return {
    get: (path) => call('GET', path),
    post: (path, body) => call('POST', path, body),
  };
}

export interface CanvasElement {
  id: string;
  type: string;
  data: { text?: string; from?: string; to?: string };
}

// The canvas in a form an AI can read: what is written in each shape, and
// which shapes the arrows join. Pen strokes and styling are left out.
export function describeCanvas(elements: CanvasElement[]) {
  const text = new Map(elements.map((e) => [e.id, e.data.text?.trim() ?? '']));
  const shapes = elements
    .filter((e) => e.type !== 'arrow' && e.type !== 'draw')
    .map((e) => ({ id: e.id, type: e.type, text: text.get(e.id) ?? '' }));
  const arrows = elements
    .filter((e) => e.type === 'arrow')
    .map((e) => ({
      from: e.data.from ? (text.get(e.data.from) ?? e.data.from) : null,
      to: e.data.to ? (text.get(e.data.to) ?? e.data.to) : null,
      label: e.data.text?.trim() ?? '',
    }));
  return { shapes, arrows, penStrokes: elements.filter((e) => e.type === 'draw').length };
}
