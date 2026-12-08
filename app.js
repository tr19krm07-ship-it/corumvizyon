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

function getGridEl() {
  let grid = document.getElementById("newsGrid");
  if (grid) return grid;

  const fallback =
    document.querySelector("[data-news-grid]") ||
    document.querySelector(".news-grid") ||
    document.querySelector("main") ||
    document.body;

  grid = document.createElement("div");
  grid.id = "newsGrid";
  grid.style.cssText =
    "display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px;padding:20px;max-width:1280px;margin:0 auto;";
  fallback.appendChild(grid);
  return grid;
}

const el = {
  get grid() {
    return getGridEl();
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
      <article class="card skeleton" style="padding:18px;border:1px solid #dce0d7;background:#fffefa;border-radius:4px;">
        <div class="sk-line w-35" style="height:14px;background:#eceae0;margin-bottom:12px;"></div>
        <div class="sk-line w-90" style="height:20px;background:#eceae0;margin-bottom:8px;"></div>
        <div class="sk-line w-75" style="height:20px;background:#eceae0;margin-bottom:12px;"></div>
        <div class="sk-line w-100" style="height:60px;background:#eceae0;"></div>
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
      <div class="empty-state" style="grid-column:1/-1;text-align:center;padding:36px 20px;background:#fffefa;border:1px solid #dce0d7;border-radius:4px;">
        <h3 style="margin:0 0 8px;color:#244c45;">Gösterilecek haber yok</h3>
        <p style="margin:0 0 16px;color:#52605b;">${emptyMsg}</p>
        ${(state.category !== "all" || state.sourceId !== "all" || state.query)
          ? '<button type="button" class="btn btn-primary" id="resetFiltersBtn" style="padding:8px 14px;background:#244c45;color:#fffefa;border:none;border-radius:2px;cursor:pointer;">Filtreleri temizle</button>'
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
        <article class="card" style="padding:18px;border:1px solid #dce0d7;background:#fffefa;border-radius:4px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
          <div>
            <div class="card-meta" style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;font-size:12px;">
              <span class="cat-tag" style="background:#e8ebe2;color:#244c45;padding:3px 8px;border-radius:2px;font-weight:700;">${escapeHtml(item.category)}</span>
              <span class="time-tag" style="color:#71807a;" title="${escapeHtml(item.publishedAt ?? "")}">${escapeHtml(formatDate(item.publishedAt))}</span>
            </div>
            <h2 class="card-title" style="margin:0 0 8px;font-size:18px;line-height:1.35;">
              <a href="${escapeHtml(href)}" style="color:#1e2a27;text-decoration:none;font-weight:800;" onclick="return window.openNewsModal(${idx})">${escapeHtml(item.title)}</a>
            </h2>
            ${item.summary ? `<p class="card-summary" style="margin:0;color:#46544f;font-size:14px;line-height:1.55;">${escapeHtml(item.summary)}</p>` : ""}
          </div>
          <div class="card-footer" style="padding-top:10px;border-top:1px solid #eceae0;">
            <a class="read-link" href="${escapeHtml(href)}" style="color:#244c45;font-weight:700;font-size:13px;text-decoration:none;" onclick="return window.openNewsModal(${idx})">Haberi oku <span aria-hidden="true">→</span></a>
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
    renderAll();
    scheduleNextPoll();
  }
}

window.closeNewsModal = function() {
  const modal = document.getElementById("cv-dynamic-modal");
  if (modal) modal.remove();
  document.body.style.overflow = "";
};

window.openNewsModal = function(index) {
  const article = currentItems[index];
  if (!article) return false;

  window.closeNewsModal();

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
      bottomBar.innerHTML = `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 16px;background:#244c45;color:#fffefa;text-decoration:none;border-radius:2px;font-size:13px;font-weight:700;">Orijinal sayfada aç ↗</a>`;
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

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    window.closeNewsModal();
  }
});

el.categoryBar?.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target.closest("[data-category]") : null;
  if (!target) return;
  const cat = target.getAttribute("data-category");
  if (!cat) return;
  state.category = cat;
  renderCategories();
  renderGrid();
});

el.sourceSelect?.addEventListener("change", () => {
  state.sourceId = el.sourceSelect?.value || "all";
  renderCategories();
  renderGrid();
});

el.searchInput?.addEventListener("input", () => {
  state.query = el.searchInput?.value || "";
  renderStatus();
  renderGrid();
});

el.clearSearch?.addEventListener("click", () => {
  state.query = "";
  if (el.searchInput) {
    el.searchInput.value = "";
    el.searchInput.focus();
  }
  renderStatus();
  renderGrid();
});

el.refreshBtn?.addEventListener("click", () => {
  void loadNews({ force: true });
});

function setDrawerOpen(open) {
  if (!el.sourceDrawer || !el.toggleSourcesBtn) return;
  el.sourceDrawer.hidden = !open;
  el.toggleSourcesBtn.setAttribute("aria-expanded", String(open));
}

el.toggleSourcesBtn?.addEventListener("click", () => {
  const isOpen = el.sourceDrawer && !el.sourceDrawer.hidden;
  setDrawerOpen(!isOpen);
});

el.closeDrawerBtn?.addEventListener("click", () => {
  setDrawerOpen(false);
});

countdownTimer = setInterval(() => {
  updateCountdown();
  if (el.updatedText && state.updatedAt) {
    el.updatedText.textContent = formatRelative(state.updatedAt);
  }
}, 1000);

renderAll();
void loadNews({ force: false });
