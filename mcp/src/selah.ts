// A small client for Selah's API, signed in with a key made in Selah under
// Settings → AI tools. Every key can read and add drawings; a full-access key
// can also change and delete.

export class SelahError extends Error {}

export interface Selah {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body: unknown): Promise<T>;
  put<T>(path: string, body: unknown): Promise<T>;
  delete(path: string): Promise<void>;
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
    if (res.ok) {
      const text = await res.text();
      return (text ? JSON.parse(text) : undefined) as T;
    }
    const text = (await res.text()).slice(0, 500);
    if (res.status === 401) throw new SelahError('Selah did not accept the key: it may be wrong, expired or removed. Make a new one in Selah under Settings → AI tools.');
    if (res.status === 403)
      throw new SelahError(
        'This Selah key can only read and draw new maps. To let the AI write, change and delete, make a key with "Full access" in Selah under Settings → AI tools.',
      );
    if (res.status === 429) throw new SelahError('Too many requests at once. Wait a minute and try again.');
    throw new SelahError(`Selah answered ${res.status}${text ? `: ${text}` : ''}`);
  };
  return {
    get: (path) => call('GET', path),
    post: (path, body) => call('POST', path, body),
    put: (path, body) => call('PUT', path, body),
    delete: (path) => call('DELETE', path),
  };
}
