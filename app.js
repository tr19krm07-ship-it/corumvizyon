const state = {
  items: [],
  sources: [],
  updatedAt: null,
  refreshIntervalMs: 300000,
  loading: false,
  refreshing: false,
  error: "",
};

let currentItems = [];
let refreshTimer = null;
let countdownTimer = null;
let pendingArticleId = null;

const el = {
  newsContent: document.getElementById("news-content"),
  loadingState: document.getElementById("loading-state"),
  emptyState: document.getElementById("empty-state"),
  rescanButton: document.getElementById("rescan-button"),
  refreshButton: document.getElementById("refresh-button"),
  headlineCount: document.getElementById("headline-count"),
  readyCount: document.getElementById("ready-count"),
  updatedAt: document.getElementById("updated-at"),
  publisherCount: document.getElementById("publisher-count"),
  sourcePills: document.getElementById("source-pills"),
  feedList: document.getElementById("feed-list"),
  errorBanner: document.getElementById("error-banner"),
  errorMessage: document.getElementById("error-message"),
  retryButton: document.getElementById("retry-button"),
  sourceSection: document.getElementById(".") || document.getElementById("kaynaklar"),
};

function getSourceSection() {
  return document.getElementById(".") || document.getElementById("kaynaklar") || el.sourceSection;
}

window.togglePublishersSection = function () {
  const sec = getSourceSection();
  if (!sec) return;
  const isHidden = sec.hidden || getComputedStyle(sec).display === "none";
  if (isHidden) {
    sec.hidden = false;
    sec.style.setProperty("display", "block", "important");
  } else {
    sec.hidden = true;
    sec.style.setProperty("display", "none", "important");
  }
};

document.querySelectorAll('a[href="#k"], a[href="#kaynaklar"]').forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    window.togglePublishersSection();
    const sec = getSourceSection();
    if (sec && !sec.hidden) {
      sec.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
});

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeHref(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : "#";
  } catch {
    return "#";
  }
}

function slugifyTitle(title, id) {
  const slug = String(title ?? "")
    .toLocaleLowerCase("tr-TR")
    .replaceAll("ğ", "g")
    .replaceAll("ü", "u")
    .replaceAll("ş", "s")
    .replaceAll("ı", "i")
    .replaceAll("ö", "o")
    .replaceAll("ç", "c")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const shortId = String(id ?? "").slice(0, 10);
  return slug ? `${slug}-${shortId}` : shortId;
}

function getArticleSlug(item, index) {
  return slugifyTitle(item?.title, item?.id || String(index));
}

function buildArticleUrl(item, index) {
  const slug = encodeURIComponent(getArticleSlug(item, index));
  return `/?haber=${slug}`;
}

function getArticleIdFromLocation() {
  try {
    const params = new URLSearchParams(window.location.search);
    const qHaber = params.get("haber");
    if (qHaber) return decodeURIComponent(qHaber);
    if (window.location.hash && window.location.hash.startsWith("#haber=")) {
      return decodeURIComponent(window.location.hash.slice(7));
    }
  } catch {
    // yoksay
  }
  return null;
}

function formatDate(iso) {
  if (!iso) return "Saat bilgisi yok";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Saat bilgisi yok";
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatRelative(iso) {
  if (!iso) return "bekleniyor";
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 15) return "az önce";
  if (diffSec < 60) return `${diffSec} sn önce`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} dk önce`;
  const hr = Math.floor(min / 60);
  return `${hr} sa ${min % 60} dk önce`;
}

function monogram(name) {
  const clean = String(name ?? "").trim();
  return clean ? clean.charAt(0).toLocaleUpperCase("tr-TR") : "Ç";
}

function setBoxVisible(node, visible) {
  if (!node) return;
  node.hidden = !visible;
  node.style.display = visible ? "" : "none";
}

function renderSignalAndSources() {
  const items = state.items;
  const sources = state.sources;

  if (el.headlineCount) {
    if (state.refreshing && !items.length) {
      el.headlineCount.textContent = "Akışlar taranıyor…";
    } else if (items.length) {
      el.headlineCount.textContent = `${items.length} güncel başlık listeleniyor.`;
    } else {
      el.headlineCount.textContent = "Eşleşen başlık bulunamadı.";
    }
  }

  const uniqueSources = new Map();
  for (const s of sources) {
    const prev = uniqueSources.get(s.sourceId);
    if (!prev || (!prev.ok && s.ok)) {
      uniqueSources.set(s.sourceId, s);
    }
  }
  const pubList = [...uniqueSources.values()];
  const okPubs = pubList.filter((s) => s.ok).length;

  if (el.readyCount) {
    el.readyCount.textContent = `${okPubs}/${pubList.length || 0} akış aktif`;
  }
  if (el.updatedAt) {
    el.updatedAt.textContent = formatRelative(state.updatedAt);
  }
  if (el.publisherCount) {
    el.publisherCount.textContent = `${pubList.length} yayıncı · ${okPubs} aktif`;
  }

  if (el.sourcePills) {
    el.sourcePills.innerHTML = pubList
      .map(
        (s) => `
          <span class="publisher-pill${s.ok ? "" : " offline"}">
            <span class="status-dot"></span>
            <span>${escapeHtml(s.sourceName)}</span>
          </span>
        `,
      )
      .join("");
  }

  if (el.feedList) {
    el.feedList.innerHTML = sources
      .map(
        (s) => `
          <li>
            <div>
              <strong>${escapeHtml(s.sourceName)}</strong> · ${escapeHtml(s.feedName)}
              <small>${escapeHtml(s.message)}</small>
            </div>
            <span class="${s.ok ? "feed-ok" : "feed-error"}">${s.ok ? "Aktif" : "Hata"}</span>
          </li>
        `,
      )
      .join("");
  }

  if (el.refreshButton) {
    el.refreshButton.disabled = state.refreshing;
    el.refreshButton.classList.toggle("is-refreshing", state.refreshing);
  }
}

function renderNewsView() {
  renderSignalAndSources();

  const items = state.items;
  currentItems = items;

  const showLoading = state.loading && !items.length;
  const showEmpty = !showLoading && items.length === 0;
  const showContent = !showLoading && items.length > 0;

  setBoxVisible(el.loadingState, showLoading);
  setBoxVisible(el.emptyState, showEmpty);
  setBoxVisible(el.newsContent, showContent);

  if (!showContent || !el.newsContent) {
    if (el.newsContent) el.newsContent.innerHTML = "";
    return;
  }

  const lead = items[0];
  const rest = items.slice(1);
  const leadHref = buildArticleUrl(lead, 0);

  const leadHtml = `
    <article class="featured-story">
      <div class="featured-topline">
        <span class="story-category"><span></span>${escapeHtml(lead.category || "Gündem")}</span>
        <span class="story-time">◷ ${escapeHtml(formatDate(lead.publishedAt))}</span>
      </div>
      <h3>
        <a href="${escapeHtml(leadHref)}" onclick="return window.openNewsModal(0)">${escapeHtml(lead.title)}</a>
      </h3>
      ${lead.summary ? `<p>${escapeHtml(lead.summary)}</p>` : ""}
      <span class="feature-index" aria-hidden="true">01</span>
      <div class="story-footer">
        <span class="source-byline">
          <span class="source-monogram">${escapeHtml(monogram(lead.sourceName))}</span>
          <span>${escapeHtml(lead.sourceName || "")}</span>
        </span>
        <a class="read-source" href="${escapeHtml(leadHref)}" onclick="return window.openNewsModal(0)">Haberi oku →</a>
      </div>
    </article>
  `;

  const rowsHtml = rest
    .map((item, idx) => {
      const actualIdx = idx + 1;
      const num = String(actualIdx + 1).padStart(2, "0");
      const href = buildArticleUrl(item, actualIdx);
      return `
        <article class="story-row">
          <span class="row-index">${num}</span>
          <div class="row-content">
            <div class="row-meta">
              <span>${escapeHtml(item.category || "Gündem")}</span>
              <i></i>
              <span>${escapeHtml(formatDate(item.publishedAt))}</span>
            </div>
            <h3>
              <a href="${escapeHtml(href)}" onclick="return window.openNewsModal(${actualIdx})">${escapeHtml(item.title)}</a>
            </h3>
            ${item.summary ? `<p>${escapeHtml(item.summary)}</p>` : ""}
          </div>
        </article>
      `;
    })
    .join("");

  const endCardHtml = `
    <div class="list-end-card">
      <span>◷</span>
      <span>Toplam ${items.length} başlık listelendi · Yeni haberler otomatik eklenir.</span>
    </div>
  `;

  el.newsContent.innerHTML = `
    <div class="news-layout">
      ${leadHtml}
      <div class="story-list">
        ${rowsHtml}
        ${endCardHtml}
      </div>
    </div>
  `;

  if (pendingArticleId) {
    const targetId = pendingArticleId;
    const foundIdx = currentItems.findIndex(
      (it, idx) =>
        String(it.id) === targetId ||
        getArticleSlug(it, idx) === targetId ||
        getArticleSlug(it, idx).endsWith(`-${targetId}`),
    );
    if (foundIdx !== -1) {
      pendingArticleId = null;
      window.openNewsModal(foundIdx, { pushUrl: false });
    }
  }
}

function scheduleNextPoll() {
  if (refreshTimer) clearTimeout(refreshTimer);
  const delay = Math.max(15000, state.refreshIntervalMs || 300000);
  refreshTimer = setTimeout(() => {
    void loadNews({ force: false, silent: true });
  }, delay);
}

async function loadNews({ force = false, silent = false } = {}) {
  if (state.refreshing) return;
  state.refreshing = true;
  if (!state.items.length && !silent) state.loading = true;
  renderNewsView();

  try {
    const endpoint = force ? "/api/news?refresh=1" : "/api/news";
    const response = await fetch(endpoint, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || `Sunucu hatası (${response.status})`);
    }
    state.items = Array.isArray(data.items) ? data.items : [];
    state.sources = Array.isArray(data.sources) ? data.sources : [];
    state.updatedAt = data.updatedAt ?? null;
    if (typeof data.refreshIntervalMs === "number" && data.refreshIntervalMs > 0) {
      state.refreshIntervalMs = data.refreshIntervalMs;
    }
    state.error = "";
  } catch (err) {
    state.error = err instanceof Error ? err.message : "Haberler alınamadı.";
  } finally {
    state.loading = false;
    state.refreshing = false;
    renderNewsView();
    scheduleNextPoll();
  }
}

function removeModalDomOnly() {
  const modal = document.getElementById("cv-dynamic-modal");
  if (modal) modal.remove();
  document.body.style.overflow = "";
}

window.closeNewsModal = function (options = {}) {
  const { updateUrl = true } = options;
  removeModalDomOnly();
  if (updateUrl && window.location.search.includes("haber=")) {
    try {
      window.history.pushState({}, "", "/");
    } catch {
      window.location.href = "/";
    }
  }
};

window.openNewsModal = function (index, options = {}) {
  const { pushUrl = true } = options;
  const article = currentItems[index];
  if (!article) return false;

  removeModalDomOnly();

  if (pushUrl) {
    try {
      window.history.pushState(
        { articleId: article.id, index },
        "",
        buildArticleUrl(article, index),
      );
    } catch {
      // yoksay
    }
  }

  const overlay = document.createElement("div");
  overlay.id = "cv-dynamic-modal";
  overlay.style.cssText =
    "position:fixed;inset:0;width:100vw;height:100vh;background:#fffefa;z-index:999999;display:flex;flex-direction:column;box-sizing:border-box;font-family:inherit;color:#1e2a27;";

  const topBar = document.createElement("div");
  topBar.style.cssText =
    "display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 24px;border-bottom:1px solid #dce0d7;border-top:4px solid #d98c42;background:#f4f3ec;flex-shrink:0;";
  topBar.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px;font-weight:800;color:#244c45;">
      <span style="background:#e8ebe2;padding:4px 10px;border-radius:2px;">${escapeHtml(article.category || "Gündem")}</span>
      <span style="color:#71807a;font-weight:500;">◷ ${escapeHtml(formatDate(article.publishedAt))}</span>
    </div>
    <button type="button" onclick="window.closeNewsModal()" style="padding:8px 14px;background:#244c45;color:#fffefa;border:none;border-radius:2px;font-weight:800;font-size:12px;cursor:pointer;">✕ Kapat</button>
  `;

  const scrollArea = document.createElement("div");
  scrollArea.style.cssText = "flex:1;overflow-y:auto;padding:28px 24px 48px;";

  const inner = document.createElement("div");
  inner.style.cssText = "max-width:920px;margin:0 auto;";

  const fallbackSummary = article.summary || "";

  inner.innerHTML = `
    <h1 style="margin:0 0 20px;color:#244c45;font-size:28px;line-height:1.3;font-weight:800;">${escapeHtml(article.title)}</h1>
    <div id="cv-article-body"><p style="color:#71807a;font-size:15px;">Haber içeriği yükleniyor...</p></div>
  `;

  const bottomBar = document.createElement("div");
  bottomBar.style.cssText =
    "max-width:920px;margin:28px auto 0;padding-top:18px;border-top:1px solid #dce0d7;display:flex;justify-content:flex-end;";
  if (article.url) {
    const safeUrl = safeHref(article.url);
    if (safeUrl !== "#") {
      bottomBar.innerHTML = `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Kaynak" style="display:block;width:1px;height:1px;padding:0;margin:0;overflow:hidden;font-size:0;line-height:0;background:#244c45;"></a>`;
    }
  }

  scrollArea.appendChild(inner);
  if (bottomBar.innerHTML) {
    scrollArea.appendChild(bottomBar);
  }
  overlay.appendChild(topBar);
  overlay.appendChild(scrollArea);
  document.body.appendChild(overlay);
  document.body.style.overflow = "hidden";

  if (article.url) {
    fetch(`/api/article?url=${encodeURIComponent(article.url)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("API yanıt vermedi"))))
      .then((data) => {
        const bodyEl = document.getElementById("cv-article-body");
        if (!bodyEl || document.getElementById("cv-dynamic-modal") !== overlay) return;

        const imagesHtml = Array.isArray(data.images)
          ? data.images
              .map((src) => {
                const safeSrc = safeHref(src);
                if (safeSrc === "#") return "";
                return `<img src="${escapeHtml(safeSrc)}" alt="${escapeHtml(article.title)}" referrerpolicy="no-referrer" style="max-width:100%;width:auto;max-height:460px;object-fit:contain;border-radius:4px;margin:0 auto 20px;display:block;background:#f4f3ec;" onerror="this.style.display='none'" />`;
              })
              .join("")
          : "";

        const paragraphsHtml =
          Array.isArray(data.paragraphs) && data.paragraphs.length
            ? data.paragraphs
                .map((p) => `<p style="margin:0 0 16px;color:#1e2a27;font-size:17px;line-height:1.85;">${escapeHtml(p)}</p>`)
                .join("")
            : fallbackSummary
              ? `<p style="margin:0 0 16px;color:#1e2a27;font-size:17px;line-height:1.85;">${escapeHtml(fallbackSummary)}</p>`
              : "";

        bodyEl.innerHTML = imagesHtml + paragraphsHtml;
      })
      .catch(() => {
        const bodyEl = document.getElementById("cv-article-body");
        if (!bodyEl || document.getElementById("cv-dynamic-modal") !== overlay) return;
        if (fallbackSummary) {
          bodyEl.innerHTML = `<p style="margin:0 0 16px;color:#1e2a27;font-size:17px;line-height:1.85;">${escapeHtml(fallbackSummary)}</p>`;
        }
      });
  } else if (fallbackSummary) {
    const bodyEl = document.getElementById("cv-article-body");
    if (bodyEl) {
      bodyEl.innerHTML = `<p style="margin:0 0 16px;color:#1e2a27;font-size:17px;line-height:1.85;">${escapeHtml(fallbackSummary)}</p>`;
    }
  }

  return false;
};

window.addEventListener("popstate", () => {
  const targetId = getArticleIdFromLocation();
  if (!targetId) {
    window.closeNewsModal({ updateUrl: false });
    return;
  }
  const foundIdx = currentItems.findIndex(
    (it, idx) =>
      String(it.id) === targetId ||
      getArticleSlug(it, idx) === targetId ||
      getArticleSlug(it, idx).endsWith(`-${targetId}`),
  );
  if (foundIdx !== -1) {
    window.openNewsModal(foundIdx, { pushUrl: false });
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    window.closeNewsModal();
  }
});

el.refreshButton?.addEventListener("click", () => {
  void loadNews({ force: true });
});

el.rescanButton?.addEventListener("click", () => {
  void loadNews({ force: true });
});

el.retryButton?.addEventListener("click", () => {
  void loadNews({ force: true });
});

pendingArticleId = getArticleIdFromLocation();

countdownTimer = setInterval(() => {
  if (el.updatedAt && state.updatedAt) {
    el.updatedAt.textContent = formatRelative(state.updatedAt);
  }
}, 1000);

renderNewsView();
void loadNews({ force: false });
