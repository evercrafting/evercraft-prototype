// Browser-only resolver for an ID already granted by EverCraft's private RPC.
// Not a publisher, authority check, or cache. Never call from the Worker.
const allowRating = new Set(['g', 'pg']);
const idPattern = /^[A-Za-z0-9]{4,32}$/;

function renditionUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || !/^media[0-9]*\.giphy\.com$/.test(u.hostname) ||
        u.username || u.password || u.port || u.hash ||
        !/^\/media\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(gif|webp|jpg|png)$/.test(u.pathname)) return null;
    return value; // Do not alter provider query parameters.
  } catch { return null; }
}

export async function resolveGrantedAvatar(grant, { browserKey, signal, catalogFetch = globalThis.fetch } = {}) {
  if (grant?.kind !== 'giphy' || typeof grant.asset_ref !== 'string' ||
      !idPattern.test(grant.asset_ref) || typeof browserKey !== 'string' || !browserKey ||
      signal?.aborted) return null;
  const id = grant.asset_ref;
  const url = new URL('https://api.giphy.com/v1/gifs/' + id);
  url.searchParams.set('api_key', browserKey);
  url.searchParams.set('rating', 'pg');
  try {
    const response = await catalogFetch(url, {
      signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    });
    if (!response.ok || signal?.aborted) return null;
    const { data } = await response.json();
    if (signal?.aborted || data?.type !== 'gif' || data.id !== id || !allowRating.has(data.rating)) return null;
    const animated = renditionUrl(data.images?.fixed_width_small?.url);
    const still = renditionUrl(data.images?.fixed_width_small_still?.url);
    return animated && still && animated !== still ? { animated, still } : null;
  } catch { return null; }
}
