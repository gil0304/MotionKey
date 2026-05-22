// Resolve "what is this RP called?" so the iPhone app can show a meaningful
// label. Resolution order:
//
//   1. APP_NAME env var
//   2. <meta name="application-name"> at baseURL
//   3. <title> at baseURL
//   4. hostFallback (last-resort)
//
// Cached per baseURL for 5 minutes.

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

export const getServiceName = async (
  override: string | undefined,
  baseURL: string,
  hostFallback?: string,
): Promise<string> => {
  if (override?.trim()) return cleanup(override);
  const url = baseURL.replace(/\/$/, "");
  if (!url) return hostFallback || "motion-key";

  const cached = cache.get(url);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.name;

  const fromHTML = await fetchFromHTML(url);
  if (fromHTML) {
    cache.set(url, { name: fromHTML, fetchedAt: Date.now() });
    return fromHTML;
  }
  const fallback = hostFallback || new URL(url).host || "motion-key";
  cache.set(url, { name: fallback, fetchedAt: Date.now() });
  return fallback;
};

export const _clearServiceNameCache = () => cache.clear();
