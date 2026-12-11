const base = import.meta.env.VITE_API_URL || '/api/v1';
export async function authRequest(path, data) {
  const response = await fetch(`${base}/auth/${path}`, {
    method: data === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    headers:
      data === undefined
        ? { Accept: 'application/json' }
        : {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-CSRF-Protection': '1'
          },
    ...(data === undefined ? {} : { body: JSON.stringify(data) })
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = new Error(body?.error?.message || 'Unable to connect. Please try again.');
    error.status = response.status;
    error.fieldErrors = body?.error?.details?.fieldErrors;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}
