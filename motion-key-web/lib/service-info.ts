// Resolve "what is this RP called?" so the iPhone app can show a meaningful
// label instead of "motion-key" or a raw hostname.
//
// Resolution order:
//   1. APP_NAME env var          (RP operator's explicit override)
//   2. <meta name="application-name" content="..."> at APP_BASE_URL
//   3. <title>...</title>        at APP_BASE_URL
//   4. host header                (last-resort fallback)
//
// The fetched value is cached per (baseURL) for 5 minutes so we don't hit
// our own server on every enrollment / pending request. Setting APP_NAME
// is the recommended path for library consumers — auto-fetch is just a
// "works out of the box" convenience.

type CacheEntry = { name: string; fetchedAt: number };
const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 5 * 60 * 1000;

const TITLE_RE = /<title[^>]*>([\s\S]*?)<\/title>/i;
const APP_NAME_META_RE =
  /<meta[^>]+name=["']application-name["'][^>]+content=["']([^"']+)["']/i;

const decodeEntities = (s: string): string =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");

const cleanup = (s: string): string =>
  decodeEntities(s).replace(/\s+/g, " ").trim().slice(0, 80);

const fetchFromHTML = async (baseURL: string): Promise<string | null> => {
  try {
    const res = await fetch(baseURL, {
      redirect: "follow",
      headers: { "user-agent": "MotionKey/1.0 (+service-info)" },
      // Don't wait forever if our own server is sluggish.
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const meta = html.match(APP_NAME_META_RE)?.[1];
    if (meta) return cleanup(meta);
    const title = html.match(TITLE_RE)?.[1];
    if (title) return cleanup(title);
    return null;
  } catch {
    return null;
  }
};

/**
 * Resolve the user-facing service name for this RP.
 *
 * @param baseURL - the public base URL of the RP, typically APP_BASE_URL.
 * @param hostFallback - request `host` header to use if nothing else works.
 */
export const getServiceName = async (
  baseURL?: string,
  hostFallback?: string,
): Promise<string> => {
  // 1. Explicit override.
  const override = process.env.APP_NAME?.trim();
  if (override) return cleanup(override);

  const url = (baseURL ?? process.env.APP_BASE_URL ?? "").replace(/\/$/, "");
  if (!url) return hostFallback || "motion-key";

  // 2. Cache hit?
  const cached = cache.get(url);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.name;
  }

  // 3. Fetch live.
  const fromHTML = await fetchFromHTML(url);
  if (fromHTML) {
    cache.set(url, { name: fromHTML, fetchedAt: Date.now() });
    return fromHTML;
  }

  // 4. Fallback (also cache so we don't keep hammering).
  const fallback = hostFallback || new URL(url).host || "motion-key";
  cache.set(url, { name: fallback, fetchedAt: Date.now() });
  return fallback;
};

/** For tests / dev tooling. */
export const _clearServiceNameCache = () => cache.clear();
