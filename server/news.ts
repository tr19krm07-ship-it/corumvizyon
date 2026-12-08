import { createHash } from "node:crypto";

type FeedConfig = {
  id: string;
  sourceId: string;
  sourceName: string;
  feedName: string;
  url: string;
};

export type NewsArticle = {
  id: string;
  feedId: string;
  title: string;
  summary: string;
  url: string;
  sourceId: string;
  sourceName: string;
  category: string;
  publishedAt: string | null;
};

export type ArticleDetail = {
  paragraphs: string[];
  images: string[];
};

export type FeedStatus = {
  id: string;
  sourceId: string;
  sourceName: string;
  feedName: string;
  ok: boolean;
  stale: boolean;
  message: string;
  checkedAt: string;
  itemCount: number;
};

export type NewsResponse = {
  items: NewsArticle[];
  sources: FeedStatus[];
  updatedAt: string | null;
  refreshIntervalMs: number;
};

const REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const MANUAL_REFRESH_GUARD_MS = 30 * 1000;
const FEED_TIMEOUT_MS = 9 * 1000;
const ARTICLE_TIMEOUT_MS = 8 * 1000;
const MAX_FEED_BYTES = 2_000_000;
const MAX_ARTICLE_BYTES = 2_500_000;
const MAX_ITEMS_PER_FEED = 100;
const MAX_ARTICLE_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const FEEDS: FeedConfig[] = [
  { id: "trt-headlines", sourceId: "trt", sourceName: "TRT Haber", feedName: "Manşet", url: "https://www.trthaber.com/manset_articles.rss" },
  { id: "trt-breaking", sourceId: "trt", sourceName: "TRT Haber", feedName: "Son Dakika", url: "https://www.trthaber.com/sondakika_articles.rss" },
  { id: "ntv-turkey", sourceId: "ntv", sourceName: "NTV", feedName: "Türkiye", url: "https://www.ntv.com.tr/turkiye.rss" },
  { id: "sozcu", sourceId: "sozcu", sourceName: "Sözcü", feedName: "Haberler", url: "https://www.sozcu.com.tr/feeds-haberler" },
  { id: "cnn-turk", sourceId: "cnn-turk", sourceName: "CNN TÜRK", feedName: "Haberler", url: "https://www.cnnturk.com/feed/rss/all/news" },
  { id: "a-news", sourceId: "a-news", sourceName: "A News", feedName: "Turkey", url: "https://www.anews.com.tr/rss/turkey.xml" },
  { id: "hurriyet", sourceId: "hurriyet", sourceName: "Hürriyet", feedName: "Ana Sayfa", url: "https://www.hurriyet.com.tr/rss/anasayfa" },
  { id: "milliyet", sourceId: "milliyet", sourceName: "Milliyet", feedName: "Gündem", url: "https://www.milliyet.com.tr/rss/rssNew/gundemRss.xml" },
  { id: "cumhuriyet", sourceId: "cumhuriyet", sourceName: "Cumhuriyet", feedName: "Ana Sayfa", url: "https://www.cumhuriyet.com.tr/rss" },
  { id: "haberturk", sourceId: "haberturk", sourceName: "Habertürk", feedName: "Haberler", url: "https://www.haberturk.com/rss" },
  { id: "yenisafak", sourceId: "yenisafak", sourceName: "Yeni Şafak", feedName: "Gündem", url: "https://www.yenisafak.com/rss?cat=gundem" },
  { id: "indyturk", sourceId: "indyturk", sourceName: "Independent Türkçe", feedName: "Haberler", url: "https://www.indyturk.com/rss.xml" },
  { id: "gzt", sourceId: "gzt", sourceName: "GZT", feedName: "Haberler", url: "https://www.gzt.com/rss" },
  { id: "ensonhaber", sourceId: "ensonhaber", sourceName: "Ensonhaber", feedName: "Ana Sayfa", url: "https://www.ensonhaber.com/rss/ensonhaber.xml" },
  { id: "corum-haber", sourceId: "corum-haber", sourceName: "Çorum Haber Gazetesi", feedName: "Tüm İçerik", url: "https://corumhaber.net/rss" },
  { id: "corum-hakimiyet", sourceId: "corum-hakimiyet", sourceName: "Çorum Hakimiyet", feedName: "Genel RSS", url: "https://corumhakimiyet.net/rss" },
  { id: "yayla-haber", sourceId: "yayla-haber", sourceName: "Yayla Haber", feedName: "Tüm İçerik", url: "https://www.yaylahaber.com.tr/rss" },
  { id: "habercim19", sourceId: "habercim19", sourceName: "Habercim19", feedName: "Haberler", url: "https://www.habercim19.com/rss" },
  { id: "corumtime", sourceId: "corumtime", sourceName: "ÇorumTime", feedName: "Haberler", url: "https://www.corumtime.com/rss" },
];

const CORUM_TERMS = [
  "corum", "osmancik", "sungurlu", "alaca", "iskilip", "kargi", "bayat",
  "bogazkale", "dodurga", "oguzlar", "ortakoy", "ugurludag", "mecitozu", "lacin",
];
const DISTRICT_TERMS = CORUM_TERMS.slice(1);

let cache: NewsResponse = {
  items: [],
  sources: [],
  updatedAt: null,
  refreshIntervalMs: REFRESH_INTERVAL_MS,
};
let lastAttemptAt = 0;
let inFlight: Promise<NewsResponse> | null = null;
let cacheReady = false;

function normalize(value: string): string {
  return value
    .toLocaleLowerCase("tr-TR")
    .replace(/[ıİ]/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ğ/g, "g")
    .replace(/ş/g, "s")
    .replace(/ç/g, "c")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u");
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
    rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—",
    hellip: "…", trade: "™", copy: "©", reg: "®",
    Ccedil: "Ç", ccedil: "ç",
    Uuml: "Ü", uuml: "ü",
    Ouml: "Ö", ouml: "ö",
    Iuml: "Ï", iuml: "ï",
    Auml: "Ä", auml: "ä",
    Euml: "Ë", euml: "ë",
    Gbreve: "Ğ", gbreve: "ğ",
    Scedil: "Ş", scedil: "ş",
    Idot: "İ", inodot: "ı",
  };

  let current = value;
  for (let i = 0; i < 3; i++) {
    const next = current.replace(/&(#x[\da-fA-F]+|#\d+|[a-zA-Z]+);/g, (entity, code: string) => {
      if (code[0] === "#") {
        const hex = code[1]?.toLowerCase() === "x";
        const point = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
        return Number.isFinite(point) && point > 0 && point <= 0x10ffff
          ? String.fromCodePoint(point)
          : entity;
      }
      return named[code] ?? named[code.toLowerCase()] ?? entity;
    });
    if (next === current) break;
    current = next;
  }
  return current;
}

function textFromMarkup(value: string): string {
  const withoutCdata = value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  const withoutUnsafeBlocks = withoutCdata.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  const plain = withoutUnsafeBlocks.replace(/<[^>]*>/g, " ");
  return decodeEntities(plain).replace(/\s+/g, " ").trim();
}

function getTag(block: string, names: string[]): string {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = block.match(new RegExp(`<(${escaped})\\b[^>]*>([\\s\\S]*?)<\\/\\1\\s*>`, "i"));
    if (match?.[2]) return match[2];
  }
  return "";
}

function parseLink(block: string): string {
  const rssLink = textFromMarkup(getTag(block, ["link", "guid"]));
  if (/^https?:\/\//i.test(rssLink)) return rssLink;
  const atomLink = block.match(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?\s*>/i);
  const href = atomLink?.[1] ? textFromMarkup(atomLink[1]) : "";
  return /^https?:\/\//i.test(href) ? href : "";
}

function parseDate(block: string): string | null {
  const raw = textFromMarkup(getTag(block, ["pubDate", "published", "updated", "date", "dc:date"]));
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function getCategory(value: string): string {
  const text = normalize(value);
  if (/ekonomi|piyasa|sanayi|ticaret|ihracat|yatirim|istihdam/.test(text)) return "Ekonomi";
  if (/spor|futbol|voleybol|basketbol|takim|mac|stadyum/.test(text)) return "Spor";
  if (/egitim|universite|okul|ogrenci|ogretmen/.test(text)) return "Eğitim";
  if (/saglik|hastane|doktor|hasta|ilac|ambulans/.test(text)) return "Sağlık";
  if (/kultur|sanat|muzik|tiyatro|festival|arkeoloji|muzesi/.test(text)) return "Kültür";
  if (/polis|jandarma|kaza|yangin|asayis|mahkeme|gozalti/.test(text)) return "Asayiş";
  if (/cevre|hava|iklim|orman|su kesintisi|tarim|uretic/.test(text)) return "Çevre";
  return "Gündem";
}

function isCorumStory(title: string, summary: string): boolean {
  const searchable = normalize(`${title} ${summary}`);
  const cityName = /(?:^|[^a-z])corum(?:$|[^a-z])/.test(searchable)
    || /(?:^|[^a-z])corum(?:belediye|belediyespor|spor|fk|valilig|merkezli)/.test(searchable);
  if (cityName) return true;

  const locationSuffix = /(?:['’]?(?:da|de|dan|den|ta|te|tan|ten|ya|ye|yi|yu|yu|nin|nın|nun|nün))(?=$|[^a-z])/;
  const placeContext = /(?:ilce|belediye|kaymakam|muhtar|merkez|koy|mahalle|caddesi|yolu|meydan|baraji|pirinci|kampus|hastane|universite|okul|kooperatif|osb)/;
  return DISTRICT_TERMS.some(term => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const termPattern = `(?:^|[^a-z])${escaped}`;
    const withSuffix = new RegExp(`${termPattern}${locationSuffix.source}`);
    if (withSuffix.test(searchable)) return true;

    const beforeContext = new RegExp(`${termPattern}[^a-z]{0,2}.{0,32}${placeContext.source}`);
    const afterContext = new RegExp(`${placeContext.source}.{0,32}(?:^|[^a-z])${escaped}(?=$|[^a-z])`);
    return beforeContext.test(searchable) || afterContext.test(searchable);
  });
}

function safeArticleUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function extractBalancedDiv(html: string, pattern: RegExp): string | null {
  const startMatch = html.match(pattern);
  if (!startMatch || startMatch.index === undefined) return null;

  const startIndex = startMatch.index;
  const tagRegex = /<\/?div\b[^>]*>/gi;
  tagRegex.lastIndex = startIndex;

  let depth = 0;
  let contentStart = -1;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(html)) !== null) {
    const token = match[0].toLowerCase();
    if (token.startsWith("</div")) {
      depth -= 1;
      if (depth === 0) {
        return html.slice(contentStart, match.index);
      }
    } else {
      depth += 1;
      if (contentStart === -1) {
        contentStart = match.index + match[0].length;
      }
    }
  }

  return null;
}

function isUnwantedParagraph(text: string): boolean {
  const normalizedText = normalize(text);
  return (
    normalizedText.includes("bu baglanti sizi") ||
    normalizedText.includes("disindaki bir siteye yonlendiriyor") ||
    normalizedText.includes("corumhaber.net disindaki bir siteye")
  );
}

function parseFeed(xml: string, feed: FeedConfig): NewsArticle[] {
  if (!/<(?:rss|feed|rdf:RDF)\b/i.test(xml)) {
    throw new Error("Kaynak RSS/Atom biçiminde yanıt vermedi");
  }
  const itemMatches = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item\s*>/gi)];
  const atomMatches = itemMatches.length ? [] : [...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry\s*>/gi)];
  const blocks = (itemMatches.length ? itemMatches : atomMatches).slice(0, MAX_ITEMS_PER_FEED);
  const articles: NewsArticle[] = [];

  for (const match of blocks) {
    const block = match[1] ?? "";
    const title = textFromMarkup(getTag(block, ["title"]));
    const rawSummary = getTag(block, ["description", "summary", "content:encoded", "content"]);
    const summary = textFromMarkup(rawSummary).slice(0, 260);
    const url = safeArticleUrl(parseLink(block));
    if (!title || !url || !isCorumStory(title, summary)) continue;

    const publishedAt = parseDate(block);
    if (publishedAt && Date.now() - new Date(publishedAt).getTime() > MAX_ARTICLE_AGE_MS) continue;
    const id = createHash("sha1").update(`${feed.sourceId}|${url}`).digest("hex");
    articles.push({
      id,
      feedId: feed.id,
      title: title.slice(0, 240),
      summary,
      url,
      sourceId: feed.sourceId,
      sourceName: feed.sourceName,
      category: getCategory(`${title} ${summary}`),
      publishedAt,
    });
  }
  return articles;
}

async function fetchFeed(feed: FeedConfig): Promise<{ items: NewsArticle[]; status: FeedStatus }> {
  const checkedAt = new Date().toISOString();
  try {
    const response = await fetch(feed.url, {
      headers: {
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
        "User-Agent": "CorumVizyon/1.0 (+https://corumvizyon.local; RSS reader)",
      },
      signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const xml = await response.text();
    if (xml.length > MAX_FEED_BYTES) throw new Error("RSS yanıtı izin verilen boyutu aştı");
    const items = parseFeed(xml, feed);
    return {
      items,
      status: {
        id: feed.id,
        sourceId: feed.sourceId,
        sourceName: feed.sourceName,
        feedName: feed.feedName,
        ok: true,
        stale: false,
        message: items.length ? `${items.length} Çorum haberi` : "Akış erişilebilir; Çorum eşleşmesi yok",
        checkedAt,
        itemCount: items.length,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Kaynak okunamadı";
    const readable = message.includes("HTTP 403")
      ? "Kaynak erişimi reddetti (403)"
      : message.includes("HTTP 404")
        ? "RSS adresi bulunamadı (404)"
        : message.includes("aborted") || message.includes("timed out")
          ? "Kaynak zaman aşımına uğradı"
          : message.slice(0, 90);
    return {
      items: [],
      status: {
        id: feed.id,
        sourceId: feed.sourceId,
        sourceName: feed.sourceName,
        feedName: feed.feedName,
        ok: false,
        stale: false,
        message: readable,
        checkedAt,
        itemCount: 0,
      },
    };
  }
}

async function refreshNews(force = false): Promise<NewsResponse> {
  const now = Date.now();
  const minWait = force ? MANUAL_REFRESH_GUARD_MS : REFRESH_INTERVAL_MS;
  if (cacheReady && now - lastAttemptAt < minWait) return cache;
  if (inFlight) return inFlight;

  lastAttemptAt = now;
  inFlight = (async () => {
    const results = await Promise.all(FEEDS.map(fetchFeed));
    const previousItemsByFeed = new Map<string, NewsArticle[]>();
    for (const feed of FEEDS) {
      previousItemsByFeed.set(
        feed.id,
        cache.items.filter(item => item.feedId === feed.id),
      );
    }

    const nextItems: NewsArticle[] = [];
    const nextStatuses: FeedStatus[] = [];
    results.forEach((result, index) => {
      const feed = FEEDS[index];
      const status = result.status;
      if (status.ok) {
        nextItems.push(...result.items);
      } else {
        const staleItems = previousItemsByFeed.get(feed.id) ?? [];
        nextItems.push(...staleItems);
        status.stale = staleItems.length > 0;
        status.itemCount = staleItems.length;
        if (status.stale) status.message += " · önceki haberler gösteriliyor";
      }
      nextStatuses.push(status);
    });

    const unique = new Map<string, NewsArticle>();
    for (const item of nextItems) {
      const key = item.url.replace(/\/$/, "").toLowerCase();
      if (!unique.has(key)) unique.set(key, item);
    }
    const items = [...unique.values()].sort((a, b) => {
      const aDate = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const bDate = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return bDate - aDate;
    });

    cache = {
      items,
      sources: nextStatuses,
      updatedAt: new Date().toISOString(),
      refreshIntervalMs: REFRESH_INTERVAL_MS,
    };
    cacheReady = true;
    return cache;
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

export async function getNews(force = false): Promise<NewsResponse> {
  return refreshNews(force);
}

export async function getArticleContent(rawUrl: string): Promise<ArticleDetail> {
  const safeUrl = safeArticleUrl(rawUrl);
  if (!safeUrl) {
    throw new Error("Geçersiz haber adresi");
  }

  const response = await fetch(safeUrl, {
    headers: {
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8",
      "User-Agent": "Mozilla/5.0 (Windows NT 6.1; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/109.0.0.0 Safari/537.36",
    },
    signal: AbortSignal.timeout(ARTICLE_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Kaynak sayfa yanıtı: HTTP ${response.status}`);
  }

  const html = await response.text();
  if (html.length > MAX_ARTICLE_BYTES) {
    throw new Error("Kaynak sayfa boyutu çok büyük");
  }

  const cleaned = html.replace(
    /<(script|style|noscript|svg|iframe|header|footer|nav|aside|form|button)\b[^>]*>[\s\S]*?<\/\1>/gi,
    " ",
  );

  const semanticBlock =
    cleaned.match(/<(?:article|main)\b[^>]*>([\s\S]*?)<\/(?:article|main)>/i)?.[1] ?? null;

  const balancedDiv =
    extractBalancedDiv(
      cleaned,
      /<div\b[^>]*(?:class|id)=["'][^"']*(?:haber-detay|haber_detay|article-body|article-content|news-detail|detail-content|icerik-detay|yazi-icerik|post-content|entry-content)[^"']*["'][^>]*>/i,
    ) ??
    extractBalancedDiv(
      cleaned,
      /<div\b[^>]*(?:class|id)=["'][^"']*(?:haber|article|detay|content|icerik|post|story|news)[^"']*["'][^>]*>/i,
    );

  const scopeHtml =
    (balancedDiv && balancedDiv.length > 300 ? balancedDiv : null) ??
    (semanticBlock && semanticBlock.length > 300 ? semanticBlock : null) ??
    cleaned;

  const collectParagraphs = (sourceHtml: string): string[] => {
    const list: string[] = [];
    for (const match of sourceHtml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
      const plain = decodeEntities((match[1] ?? "").replace(/<[^>]*>/g, " "))
        .replace(/\s+/g, " ")
        .trim();
      if (plain.length >= 25 && !isUnwantedParagraph(plain) && !list.includes(plain)) {
        list.push(plain);
      }
    }
    return list;
  };

  let paragraphs = collectParagraphs(scopeHtml);
  if (paragraphs.length < 3 && scopeHtml !== cleaned) {
    const fallbackParagraphs = collectParagraphs(cleaned);
    if (fallbackParagraphs.length > paragraphs.length) {
      paragraphs = fallbackParagraphs;
    }
  }

  const blockedImageUrls = new Set([
    "https://www.corumtime.com/uploads/2026.03/901eab25-7c5d-47b7-ab38-435b4f69b280.jpg",
    "https://www.corumtime.com/uploads/2026.03/dcc2bc17-091d-48d4-af2d-6d0309a58a6e.jpg",
    "https://www.corumtime.com/uploads/2026.03/74688e8f-5c37-47ea-b7db-3fc25403b173.jpg",
    "https://www.corumtime.com/uploads/2026.03/c8b77eaa-aa39-492a-af62-192ef9775d4a.jpg",
    "https://corumhabernet.teimg.com/crop/250x150/corumhaber-net/uploads/2026/12/2026/whatsapp-image-2026-12-08-at-112207.jpeg",
    "https://corumhabernet.teimg.com/crop/250x150/corumhaber-net/uploads/2026/12/2026/dsiii.webp",
    "https://corumhabernet.teimg.com/crop/250x150/corumhaber-net/uploads/2023/06/users/crmhbr-4.webp",
  ]);

  const adWords = [
    "logo", "icon", "avatar", "sprite", "pixel", "1x1", "reklam", "banner",
    "sponsor", "advert", "ad-", "/ads/", "_ads", "popup", "pop-up", "gif",
    "uyku", "dunyasi", "dunyas", "epilasyon", "gross", "hali", "yikama",
    "temizlik", "lazer", "salon", "365", "0364", "0545", "kampanya", "indirim",
    "firsat", "fiyat", "iletisim", "randevu", "/crop/250x150/", "/users/",
  ];

  const isAdImage = (urlStr: string, tagStr = ""): boolean => {
    if (blockedImageUrls.has(urlStr)) return true;
    const combined = `${urlStr} ${tagStr}`.toLowerCase();
    if (combined.endsWith(".svg") || combined.endsWith(".gif")) return true;
    return adWords.some((word) => combined.includes(word));
  };

  const images: string[] = [];

  const ogMatch =
    html.match(/<meta\b[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["'][^>]*>/i) ??
    html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["'][^>]*>/i);

  if (ogMatch?.[1]) {
    try {
      const ogUrl = safeArticleUrl(new URL(decodeEntities(ogMatch[1]), safeUrl).toString());
      if (ogUrl && !isAdImage(ogUrl) && !images.includes(ogUrl)) {
        images.push(ogUrl);
      }
    } catch {
      // Hatalı URL'yi atla
    }
  }

  for (const match of scopeHtml.matchAll(/<img\b([^>]*)>/gi)) {
    const attrs = match[1] ?? "";
    const srcMatch = attrs.match(/\b(?:data-src|data-lazy-src|src)=["']([^"']+)["']/i);
    const candidateRaw = decodeEntities(srcMatch?.[1] ?? "").trim();
    if (!candidateRaw || candidateRaw.startsWith("data:")) continue;
    if (isAdImage(candidateRaw, attrs)) continue;

    try {
      const resolved = safeArticleUrl(new URL(candidateRaw, safeUrl).toString());
      if (resolved && !isAdImage(resolved) && !images.includes(resolved)) {
        images.push(resolved);
      }
    } catch {
      // Hatalı görsel URL'lerini atla
    }
  }

  return {
    paragraphs: paragraphs.slice(0, 80),
    images: images.slice(0, 5),
  };
}

const pollTimer = setInterval(() => {
  void refreshNews(false);
}, REFRESH_INTERVAL_MS);
pollTimer.unref();

void refreshNews(false);
