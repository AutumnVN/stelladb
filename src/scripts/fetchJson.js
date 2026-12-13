export async function fetchJson(url, options = {}) {
    const response = await fetch(url, { cf: { cacheTtl: 300, cacheEverything: true }, ...options });
    if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText} for ${url}`);
    }
    return response.json();
}

export async function fetchJsonCached(url, caches, origin, maxAge = 300) {
    const key = new Request(`${origin}/_cached-json/${encodeURIComponent(url)}`);
    const hit = await caches.default.match(key);
    if (hit) return hit.json();

    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText} for ${url}`);
    }

    const body = await response.text();
    await caches.default.put(key, new Response(body, { headers: { 'Cache-Control': `public, max-age=${maxAge}` } }));

    return JSON.parse(body);
}
