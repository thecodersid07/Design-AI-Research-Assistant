// fetch resolves on HTTP errors too, so inspect response.ok explicitly.
export async function api(url, options = {}) {
  const response = await fetch(url, { ...options, signal: options.signal || AbortSignal.timeout(60000) });
  let body;
  try { body = await response.json(); }
  catch { throw new Error('The API returned an unreadable response. Check that the server is running.'); }
  if (!response.ok) throw new Error(body.error || 'The workspace could not be reached.');
  return body;
}
