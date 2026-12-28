let inMemoryJwtToken: string | null = null;

export function setInMemoryToken(token: string | null): void {
  inMemoryJwtToken = token;
}

export function getInMemoryToken(): string | null {
  return inMemoryJwtToken;
}

export async function apiFetch<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'PharmaFind-SPA');

  if (inMemoryJwtToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryJwtToken}`);
  }

  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    let errorMsg = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody && typeof errBody.error === 'string') {
        errorMsg = errBody.error;
      }
    } catch {
      // ignore non-JSON error
    }
    throw new Error(errorMsg);
  }

  return (await res.json()) as T;
}

export async function apiFetchBlob(path: string): Promise<{ blob: Blob; contentType: string }> {
  const headers = new Headers();
  headers.set('X-Requested-With', 'PharmaFind-SPA');
  if (inMemoryJwtToken) {
    headers.set('Authorization', `Bearer ${inMemoryJwtToken}`);
  }
  const res = await fetch(path, { headers, credentials: 'include' });
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try {
      const j = await res.json();
      if (j?.error) msg = j.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  return { blob, contentType: res.headers.get('Content-Type') || blob.type };
}
