const REFRESH_MS = 5 * 60 * 1000;
const $ = (selector) => document.querySelector(selector);
let currentItems = [];
let refreshing = false;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function safeHref(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "#";
  } catch {
    return "#";
  }
}

function formatDate(value) {
  if (!value) return "Tarih belirtilmemiş";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Tarih belirtilmemiş";
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(date);
}

function formatClock(value) {
  if (!value) return "bekleniyor";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "alınamadı" : new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit" }).format(date);
}

window.closeNewsModal = function() {
  const existing = document.getElementById("cv-dynamic-modal");
  if (existing) existing.remove();
  document.body.style.overflow = "";
};

window.openNewsModal = function(index) {
  const article = currentItems[index];
  if (!article) return false;

  window.closeNewsModal();

  const overlay = document.createElement("div");
  overlay.id = "cv-dynamic-modal";
  overlay.style.cssText = "position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(15,34,28,0.78);z-index:999999;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;";

  const box = document.createElement("div");
  box.style.cssText = "background:#fffefa;width:100%;max-width:680px;max-height:88vh;overflow-y:auto;border-radius:4px;border:1px solid #dce0d7;border-top:4px solid #d98c42;padding:28px;box-shadow:0 24px 48px rgba(0,0,0,0.3);font-family:inherit;color:#1e2a27;position:relative;";

  const fallbackSummary = article.summary || "Bu haber için ek metin bulunamadı.";

  box.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:14px;border-bottom:1px solid #dce0d7;">
      <div style="display:flex;align-items:center;gap:10px;font-size:11px;font-weight:800;color:#244c45;">
        <span style="background:#e8ebe2;padding:4px 8px;border-radius:2px;">${escapeHtml(article.category || "Gündem")}</span>
        <span style="color:#71807a;font-weight:500;">◷ ${escapeHtml(formatDate(article.publishedAt))}</span>
      </div>
      <button type="button" onclick="window.closeNewsModal()" style="width:32px;height:32px;background:#f4f3ec;border:1px solid #dce0d7;border-radius:2px;font-weight:800;color:#244c45;cursor:pointer;">✕</button>
    </div>
    <div style="padding:20px 0;">
      <h2 style="margin:0 0 14px;color:#244c45;font-size:22px;line-height:1.35;font-weight:800;">${escapeHtml(article.title)}</h2>
      <div id="cv-article-body"></div>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-top:16px;border-top:1px solid #dce0d7;">
      <span style="font-size:12px;font-weight:800;color:#244c45;">Kaynak: ${escapeHtml(article.sourceName || "Yerel Kaynak")}</span>
      <a href="${escapeHtml(safeHref(article.url))}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:6px;padding:10px 16px;background:#244c45;color:#fffefa;font-size:11px;font-weight:800;border-radius:2px;text-decoration:none;">Orijinal kaynakta tamamını oku ↗</a>
    </div>
  `;

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) window.closeNewsModal();
  });

  overlay.appendChild(box);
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
                return `<img src="${escapeHtml(safeSrc)}" alt="${escapeHtml(article.title)}" referrerpolicy="no-referrer" style="max-width:100%;height:auto;max-height:360px;object-fit:contain;border-radius:3px;margin:0 auto 14px;display:block;background:#f4f3ec;" onerror="this.style.display='none'" />`;
              })
              .join("")
          : "";

        const paragraphsHtml = Array.isArray(data.paragraphs) && data.paragraphs.length
          ? data.paragraphs
              .map((p) => `<p style="margin:0 0 12px;color:#1e2a27;font-size:15px;line-height:1.8;">${escapeHtml(p)}</p>`)
              .join("")
          : `<p style="margin:0;color:#1e2a27;font-size:15px;line-height:1.8;">${escapeHtml(fallbackSummary)}</p>`;

        bodyEl.innerHTML = imagesHtml + paragraphsHtml;
      })
      .catch(() => {
        const bodyEl = document.getElementById("cv-article-body");
        if (!bodyEl || document.getElementById("cv-dynamic-modal") !== overlay) return;
        bodyEl.innerHTML = `<p style="margin:0;color:#1e2a27;font-size:15px;line-height:1.8;">${escapeHtml(fallbackSummary)}</p>`;
      });
  } else {
    const bodyEl = document.getElementById("cv-article-body");
    if (bodyEl) {
      bodyEl.innerHTML = `<p style="margin:0;color:#1e2a27;font-size:15px;line-height:1.8;">${escapeHtml(fallbackSummary)}</p>`;
    }
  }

  return false;
};

function renderNews(items) {
  const host = $("#news-content");
  if (!items.length) {
    host.hidden = true;
    $("#empty-state").hidden = false;
    return;
  }
  $("#empty-state").hidden = true;
  host.hidden = false;
  const [featured, ...rest] = items;

  host.innerHTML = `<div class="news-layout">
    <article class="featured-story">
      <div class="featured-topline"><span class="story-category"><span></span>${escapeHtml(featured.category)}</span><span class="story-time">◷ ${escapeHtml(formatDate(featured.publishedAt))}</span></div>
      <h3><a href="javascript:void(0)" onclick="return window.openNewsModal(0)">${escapeHtml(featured.title)}</a></h3>
      ${featured.summary ? `<p>${escapeHtml(featured.summary)}</p>` : ""}
      <div class="story-footer"><span class="source-byline"><span class="source-monogram">${escapeHtml((featured.sourceName || "?").slice(0, 1))}</span>${escapeHtml(featured.sourceName)}</span><button type="button" class="read-source" onclick="window.openNewsModal(0)">Haberi oku →</button></div>
      <div class="feature-index">01</div>
    </article>
    <div class="story-list">${rest.length ? rest.map((article, index) => {
      const itemIndex = index + 1;
      return `<article class="story-row"><div class="row-index">${String(index + 2).padStart(2, "0")}</div><div class="row-content"><div class="row-meta"><span>${escapeHtml(article.sourceName)}</span><i></i><span>${escapeHtml(article.category)}</span><i></i><span>${escapeHtml(formatDate(article.publishedAt))}</span></div><h3><a href="javascript:void(0)" onclick="return window.openNewsModal(${itemIndex})">${escapeHtml(article.title)}</a></h3>${article.summary ? `<p>${escapeHtml(article.summary)}</p>` : ""}</div></article>`;
    }).join("") : `<div class="list-end-card">✓ <span>Akıştaki en güncel Çorum haberi yukarıda.</span></div>`}</div>
  </div>`;
}

function renderSources(sources) {
  const names = [...new Set(sources.map((source) => source.sourceName))].sort((a, b) => a.localeCompare(b, "tr"));
  const readyIds = new Set(sources.filter((source) => source.ok).map((source) => source.sourceId));
  $("#ready-count").textContent = `${readyIds.size} kaynak erişilebilir`;
  $("#publisher-count").textContent = `${names.length} yayıncı · ${readyIds.size} erişilebilir`;
  $("#source-pills").innerHTML = names.map((name) => {
    const feedGroup = sources.filter((source) => source.sourceName === name);
    const online = feedGroup.some((source) => source.ok);
    return `<span class="publisher-pill ${online ? "online" : "offline"}" title="${escapeHtml(feedGroup.map((feed) => `${feed.feedName}: ${feed.message}`).join(" · "))}"><span class="status-dot"></span>${escapeHtml(name)}</span>`;
  }).join("");
  $("#feed-list").innerHTML = sources.map((source) => `<li><span>${escapeHtml(source.sourceName)}<small>${escapeHtml(source.feedName)}</small></span><span class="${source.ok ? "feed-ok" : "feed-error"}">${source.ok ? "✓ " : ""}${escapeHtml(source.message)}${source.stale ? " · eski haberler kullanılıyor" : ""}</span></li>`).join("");
}

async function loadNews(force = false) {
  if (refreshing) return;
  refreshing = true;
  const button = $("#refresh-button");
  button.disabled = true;
  button.classList.add("is-refreshing");
  $("#error-banner").hidden = true;
  if (!currentItems.length) $("#loading-state").hidden = false;
  try {
    const response = await fetch(`/api/news${force ? "?refresh=1" : ""}`, { cache: "no-store", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Haber akışı şu anda yenilenemiyor.");
    const data = await response.json();
    currentItems = Array.isArray(data.items) ? data.items : [];
    renderNews(currentItems);
    renderSources(Array.isArray(data.sources) ? data.sources : []);
    $("#headline-count").textContent = `${currentItems.length} Çorum haberi farklı kaynaklardan derlendi`;
    $("#updated-at").textContent = formatClock(data.updatedAt);
  } catch (error) {
    $("#error-message").textContent = `${error instanceof Error ? error.message : "Haber akışı alınamadı."}${currentItems.length ? " Son alınan haberler gösterilmeye devam ediyor." : ""}`;
    $("#error-banner").hidden = false;
    if (!currentItems.length) {
      $("#loading-state").hidden = true;
      $("#empty-state").hidden = false;
    }
  } finally {
    $("#loading-state").hidden = true;
    refreshing = false;
    button.disabled = false;
    button.classList.remove("is-refreshing");
  }
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") window.closeNewsModal();
});

$("#refresh-button").addEventListener("click", () => void loadNews(true));
$("#retry-button").addEventListener("click", () => void loadNews(true));
$("#rescan-button").addEventListener("click", () => void loadNews(true));
window.setInterval(() => {
  if (document.visibilityState === "visible") void loadNews();
}, REFRESH_MS);
void loadNews();
