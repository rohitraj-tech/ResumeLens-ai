const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

export async function getJson(path) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { Accept: 'application/json' }
  });
  const body = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(body?.error?.message || `Request failed with status ${response.status}.`);
  }

  return body;
}
