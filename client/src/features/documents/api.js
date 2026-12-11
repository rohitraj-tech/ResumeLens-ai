const base = import.meta.env.VITE_API_URL || '/api/v1';
export async function documentRequest(path, { method = 'GET', body, signal } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    credentials: 'same-origin',
    signal,
    headers: {
      Accept: 'application/json',
      ...(method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-CSRF-Protection': '1' })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const error = new Error(data?.error?.message || 'Request failed. Please try again.');
    error.code = data?.error?.code;
    error.details = data?.error?.details;
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}
export function uploadResume(file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${base}/resumes/extract`);
    xhr.setRequestHeader('X-CSRF-Protection', '1');
    xhr.responseType = 'json';
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve(xhr.response)
        : reject(new Error(xhr.response?.error?.message || 'Upload failed. Please try again.'));
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and retry.'));
    const form = new FormData();
    form.append('file', file);
    xhr.send(form);
  });
}
