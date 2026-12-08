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

  // Önce haber metninin bulunduğu ana kapsayıcıyı yakala
  const bodyBlockMatch =
    cleaned.match(/<(?:article|main)\b[^>]*>([\s\S]*?)<\/(?:article|main)>/i) ??
    cleaned.match(/<div\b[^>]*(?:class|id)=["'][^"']*(?:haber-detay|haber_detay|article-body|article-content|news-detail|detail-content|icerik-detay|yazi-icerik|post-content|entry-content)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ??
    cleaned.match(/<div\b[^>]*(?:class|id)=["'][^"']*(?:haber|article|detay|content|icerik|post|story|news)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);

  const scopeHtml = bodyBlockMatch?.[1] && bodyBlockMatch[1].length > 250 ? bodyBlockMatch[1] : cleaned;

  const paragraphs: string[] = [];
  for (const match of scopeHtml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const plain = decodeEntities(decodeEntities(decodeEntities((match[1] ?? "").replace(/<[^>]*>/g, " "))))
      .replace(/\s+/g, " ")
      .trim();
    if (plain.length >= 25 && !paragraphs.includes(plain)) {
      paragraphs.push(plain);
    }
  }

  const adWords = [
    "logo", "icon", "avatar", "sprite", "pixel", "1x1", "reklam", "banner",
    "sponsor", "advert", "ad-", "/ads/", "_ads", "popup", "pop-up", "gif",
    "uyku", "dunyasi", "dunyas", "epilasyon", "gross", "hali", "yikama",
    "temizlik", "lazer", "salon", "365", "0364", "0545", "kampanya", "indirim",
    "firsat", "fiyat", "iletisim", "randevu",
  ];

  const isAdImage = (urlStr: string, tagStr = ""): boolean => {
    const combined = `${urlStr} ${tagStr}`.toLowerCase();
    if (combined.endsWith(".svg") || combined.endsWith(".gif")) return true;
    return adWords.some((word) => combined.includes(word));
  };

  const images: string[] = [];

  // 1. Önce doğrudan haber gövdesi (scopeHtml) içindeki görselleri al
  for (const match of scopeHtml.matchAll(/<img\b([^>]*)>/gi)) {
    const attrs = match[1] ?? "";
    const srcMatch = attrs.match(/\b(?:data-src|data-lazy-src|src)=["']([^"']+)["']/i);
    const candidateRaw = decodeEntities(decodeEntities(srcMatch?.[1] ?? "")).trim();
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

  // 2. Gövdede görsel bulunamazsa og:image'ı yedek olarak ekle
  if (images.length === 0) {
    const ogMatch =
      html.match(/<meta\b[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["'][^>]*>/i) ??
      html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["'][^>]*>/i);

    if (ogMatch?.[1]) {
      try {
        const ogUrl = safeArticleUrl(new URL(decodeEntities(decodeEntities(ogMatch[1])), safeUrl).toString());
        if (ogUrl && !isAdImage(ogUrl)) {
          images.push(ogUrl);
        }
      } catch {
        // Hatalı URL'yi atla
      }
    }
  }

  return {
    paragraphs: paragraphs.slice(0, 80),
    images: images.slice(0, 4),
  };
}
