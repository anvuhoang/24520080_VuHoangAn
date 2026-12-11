async function readJson(response) {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? `Request failed (${response.status})`);
  return body;
}

export async function fetchReels({ signal } = {}) {
  const body = await readJson(await fetch('/api/v2/reels', { signal }));
  if (!Array.isArray(body)) throw new Error('The server sent an unexpected answer.');
  return body;
}

export async function fetchCase({ signal } = {}) {
  const body = await readJson(await fetch('/api/v2/case', { signal }));
  if (!Array.isArray(body?.timeline)) throw new Error('The server sent an unexpected answer.');
  return body;
}

// 201: counted now. 409: this voter had already signed; that is an answer, not a failure.
export async function signReel(reelId) {
  const response = await fetch(`/api/v2/reels/${encodeURIComponent(reelId)}/signatures`, { method: 'POST' });
  if (response.status === 409) {
    const body = await response.json();
    return { endorsements: body.endorsements, duplicate: true };
  }
  const body = await readJson(response);
  return { endorsements: body.endorsements, duplicate: false };
}
