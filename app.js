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
  const featuredUrl = escapeHtml(safeHref(featured.url));
  host.innerHTML = `<div class="news-layout">
    <article class="featured-story">
      <div class="featured-topline"><span class="story-category"><span></span>${escapeHtml(featured.category)}</span><span class="story-time">◷ ${escapeHtml(formatDate(featured.publishedAt))}</span></div>
      <h3><a href="${featuredUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(featured.title)}<span aria-hidden="true"> ↗</span></a></h3>
      ${featured.summary ? `<p>${escapeHtml(featured.summary)}</p>` : ""}
      <div class="story-footer"><span class="source-byline"><span class="source-monogram">${escapeHtml((featured.sourceName || "?").slice(0, 1))}</span>${escapeHtml(featured.sourceName)}</span><a class="read-source" href="${featuredUrl}" target="_blank" rel="noopener noreferrer">Kaynağa git ↗</a></div>
      <div class="feature-index">01</div>
    </article>
    <div class="story-list">${rest.length ? rest.map((article, index) => {
      const href = escapeHtml(safeHref(article.url));
      return `<article class="story-row"><div class="row-index">${String(index + 2).padStart(2, "0")}</div><div class="row-content"><div class="row-meta"><span>${escapeHtml(article.sourceName)}</span><i></i><span>${escapeHtml(article.category)}</span><i></i><span>${escapeHtml(formatDate(article.publishedAt))}</span></div><h3><a href="${href}" target="_blank" rel="noopener noreferrer">${escapeHtml(article.title)} <span aria-hidden="true">↗</span></a></h3>${article.summary ? `<p>${escapeHtml(article.summary)}</p>` : ""}</div></article>`;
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

$("#refresh-button").addEventListener("click", () => void loadNews(true));
$("#retry-button").addEventListener("click", () => void loadNews(true));
$("#rescan-button").addEventListener("click", () => void loadNews(true));
window.setInterval(() => {
  if (document.visibilityState === "visible") void loadNews();
}, REFRESH_MS);
void loadNews();
