const state = {
  items: [],
  sources: [],
  category: "all",
  sourceId: "all",
  query: "",
  updatedAt: null,
  refreshIntervalMs: 300000,
  loading: false,
  refreshing: false,
  error: "",
};

let currentItems = [];
let refreshTimer = null;
let countdownTimer = null;

function getGrid() {
  const existing =
    document.getElementById("newsGrid") ||
    document.querySelector("[data-news-grid]") ||
    document.querySelector(".news-grid") ||
    document.querySelector(".cards-grid") ||
    document.querySelector(".news-list");
  if (existing) return existing;

  const host = document.querySelector("main") || document.body;
  const grid = document.createElement("div");
  grid.id = "newsGrid";
  grid.className = "news-grid";
  host.appendChild(grid);
  return grid;
}

const el = {
  get grid() {
    return getGrid();
  },
  categoryBar: document.getElementById("categoryBar"),
  sourceSelect: document.getElementById("sourceSelect"),
  searchInput: document.getElementById("searchInput"),
  clearSearch: document.getElementById("clearSearch"),
  refreshBtn: document.getElementById("refreshBtn"),
  statusText: document.getElementById("statusText"),
  updatedText: document.getElementById("updatedText"),
  nextRefreshText: document.getElementById("nextRefreshText"),
  countPill: document.getElementById("countPill"),
  sourcesPill: document.getElementById("sourcesPill"),
  sourceDrawer: document.getElementById("sourceDrawer"),
  sourceStatusList: document.getElementById("sourceStatusList"),
  toggleSourcesBtn: document.getElementById("toggleSourcesBtn"),
  closeDrawerBtn: document.getElementById("closeDrawerBtn"),
};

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
  if (!iso) return "Henüz güncellenmedi";
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 15) return "Az önce güncellendi";
  if (diffSec < 60) return `${diffSec} sn önce güncellendi`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} dk önce güncellendi`;
  const hr = Math.floor(min / 60);
  return `${hr} sa ${min % 60} dk önce güncellendi`;
}

function updateCountdown() {
  if (!el.nextRefreshText) return;
  if (!state.updatedAt) {
    el.nextRefreshText.textContent = "Otomatik kontrol: 5 dk";
    return;
  }
  const elapsed = Date.now() - new Date(state.updatedAt).getTime();
  const remainingMs = Math.max(0, state.refreshIntervalMs - elapsed);
  const totalSec = Math.ceil(remainingMs / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  el.nextRefreshText.textContent = `Sonraki kontrol: ${min}:${String(sec).padStart(2, "0")}`;
}

function normalizeText(value) {
  return String(value ?? "")
    .toLocaleLowerCase("tr-TR")
    .replace(/[ıİ]/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function filteredItems() {
  const q = normalizeText(state.query.trim());
  return state.items.filter((item) => {
    if (state.category !== "all" && item.category !== state.category) return false;
    if (state.sourceId !== "all" && item.sourceId !== state.sourceId) return false;
    if (!q) return true;
    const hay = normalizeText(`${item.title} ${item.summary} ${item.category}`);
    return hay.includes(q);
  });
}

function renderCategories() {
  if (!el.categoryBar) return;
  const counts = new Map();
  for (const item of state.items) {
    if (state.sourceId !== "all" && item.sourceId !== state.sourceId) continue;
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  }
  const totalForSource = state.sourceId === "all"
    ? state.items.length
    : state.items.filter((i) => i.sourceId === state.sourceId).length;

  const categories = ["all", "Gündem", "Ekonomi", "Spor", "Asayiş", "Eğitim", "Sağlık", "Kültür", "Çevre"];
  el.categoryBar.innerHTML = categories
    .map((cat) => {
      const active = state.category === cat;
      const count = cat === "all" ? totalForSource : (counts.get(cat) ?? 0);
      const label = cat === "all" ? "Tümü" : cat;
      return `<button type="button" class="cat-btn${active ? " active" : ""}" data-category="${escapeHtml(cat)}">${escapeHtml(label)} <span class="cat-count">${count}</span></button>`;
    })
    .join("");
}

function renderSources() {
  if (el.sourceSelect) {
    const current = state.sourceId;
    const seen = new Set();
    const options = ['<option value="all">Tüm yayınlar</option>'];
    for (const src of state.sources) {
      if (seen.has(src.sourceId)) continue;
      seen.add(src.sourceId);
      const selected = src.sourceId === current ? " selected" : "";
      options.push(`<option value="${escapeHtml(src.sourceId)}"${selected}>${escapeHtml(src.sourceName)}</option>`);
    }
    el.sourceSelect.innerHTML = options.join("");
  }

  const okCount = state.sources.filter((s) => s.ok).length;
  if (el.sourcesPill) {
    el.sourcesPill.textContent = state.sources.length
      ? `${okCount}/${state.sources.length} akış aktif`
      : "Akışlar kontrol ediliyor";
  }

  if (el.sourceStatusList) {
    el.sourceStatusList.innerHTML = state.sources
      .map((s) => {
        const cls = s.ok ? (s.stale ? "warn" : "ok") : "err";
        const badge = s.ok ? (s.stale ? "Önbellek" : "Aktif") : "Hata";
        return `
          <div class="source-row">
            <div>
              <div class="source-name">${escapeHtml(s.sourceName)} <span class="source-feed">· ${escapeHtml(s.feedName)}</span></div>
              <div class="source-msg">${escapeHtml(s.message)}</div>
            </div>
            <span class="badge ${cls}">${badge}</span>
          </div>
        `;
      })
      .join("");
  }
}

function renderGrid() {
  const grid = el.grid;
  if (!grid) return;
  const items = filteredItems();
  currentItems = items;

  if (el.countPill) {
    el.countPill.textContent = `${items.length} haber`;
  }

  if (state.loading && !state.items.length) {
    grid.innerHTML = Array.from({ length: 6 }, () => `
      <article class="card skeleton">
        <div class="sk-line w-35"></div>
        <div class="sk-line w-90"></div>
        <div class="sk-line w-75"></div>
        <div class="sk-line w-100"></div>
      </article>
    `).join("");
    return;
  }

  if (!items.length) {
    const emptyMsg = state.error
      ? escapeHtml(state.error)
      : state.items.length
        ? "Seçili filtre veya arama terimiyle eşleşen haber bulunamadı."
        : "Şu an gösterilecek güncel haber kaydı bulunmuyor.";
    grid.innerHTML = `
      <div class="empty-state">
        <h3>Gösterilecek haber yok</h3>
        <p>${emptyMsg}</p>
        ${(state.category !== "all" || state.sourceId !== "all" || state.query)
          ? '<button type="button" class="btn btn-primary" id="resetFiltersBtn">Filtreleri temizle</button>'
          : ""}
      </div>
    `;
    document.getElementById("resetFiltersBtn")?.addEventListener("click", () => {
      state.category = "all";
      state.sourceId = "all";
      state.query = "";
      if (el.searchInput) el.searchInput.value = "";
      if (el.sourceSelect) el.sourceSelect.value = "all";
      renderAll();
    });
    return;
  }

  grid.innerHTML = items
    .map((item, idx) => {
      const href = safeHref(item.url);
      return `
        <article class="card">
          <div class="card-meta">
            <span class="cat-tag">${escapeHtml(item.category)}</span>
            <span class="time-tag" title="${escapeHtml(item.publishedAt ?? "")}">${escapeHtml(formatDate(item.publishedAt))}</span>
          </div>
          <h2 class="card-title">
            <a href="${escapeHtml(href)}" onclick="return window.openNewsModal(${idx})">${escapeHtml(item.title)}</a>
          </h2>
          ${item.summary ? `<p class="card-summary">${escapeHtml(item.summary)}</p>` : ""}
          <div class="card-footer">
            <a class="read-link" href="${escapeHtml(href)}" onclick="return window.openNewsModal(${idx})">Haberi oku <span aria-hidden="true">→</span></a>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderStatus() {
  if (el.statusText) {
    if (state.refreshing) {
      el.statusText.textContent = "Haberler yenileniyor...";
    } else if (state.error && !state.items.length) {
      el.statusText.textContent = state.error;
    } else if (state.error) {
      el.statusText.textContent = `Uyarı: ${state.error}`;
    } else {
      el.statusText.textContent = "Haber akışı güncel.";
    }
  }
  if (el.updatedText) {
    el.updatedText.textContent = formatRelative(state.updatedAt);
  }
  if (el.refreshBtn) {
    el.refreshBtn.disabled = state.refreshing;
    el.refreshBtn.classList.toggle("spinning", state.refreshing);
  }
  if (el.clearSearch) {
    el.clearSearch.hidden = !state.query;
  }
  updateCountdown();
}

function renderAll() {
  renderSources();
  renderCategories();
  renderGrid();
  renderStatus();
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
  renderStatus();
  if (state.loading) renderGrid();

  try {
    const endpoint = force ? "/api/news?refresh=1" : "/api/news";
    const response = await fetch(endpoint, { cache: "no-store" });
    const data = await response.json();
    if
