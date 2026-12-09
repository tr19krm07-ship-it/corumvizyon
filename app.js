<!doctype html>
<html lang="tr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#183b35" />
    <meta name="description" content="Çorum ve ilçelerinden haber başlıkları, kısa özetler." />
    <title>ÇorumVizyon | Çorum Haberleri</title>
    <link rel="stylesheet" href="/style.css" />
    <script src="/app.js" defer></script>
  </head>
  <body>
    <div class="site-shell" id="top">
      <div class="topline">
        <div class="topline-inner">
          <span class="topline-location"><span aria-hidden="true">⌖</span> ÇORUM, TÜRKİYE</span>
          <span class="topline-message">Merkez ve 13 ilçeden haberler</span>
          <span class="topline-status"><span class="status-dot"></span> 5 dakikada bir güncellenir</span>
        </div>
      </div>

      <header class="masthead">
        <a class="brand" href="#top" aria-label="ÇorumVizyon ana sayfa">
          <span class="brand-mark"><svg class="clock-mark" viewBox="0 0 44 44" aria-hidden="true" fill="none"><circle cx="22" cy="22" r="19" stroke="currentColor" stroke-width="1.6"/><path d="M22 9.5v12.2l8 4.7M13.5 3.8l2.2 4.4m14.8-4.4-2.2 4.4M22 2v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 17.5v-3.1m0 15.2v-3.1m7.6-4.4h3.1m-21.4 0h3.1" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg></span>
          <span class="brand-copy"><span class="brand-name">Çorum<span>Vizyon</span></span><span class="brand-tagline">YERELİN SESİ.</span></span>
        </a>
        <nav class="main-nav" aria-label="Ana gezinme">
          <a class="nav-active" href="#haberler">Haberler</a><a href="#kaynaklar" onclick="window.togglePublishersSection()">.</a><a href="#hakkinda">Hakkında</a>
        </nav>
        <div class="masthead-side"><span class="today-date">Çorum'dan, bugün</span><a class="live-mark" href="#haberler">◉ CANLI AKIŞ</a></div>
      </header>

      <main>
        <section class="hero" aria-labelledby="hero-title">
          <div class="hero-copy">
            <div class="eyebrow"><span class="eyebrow-line"></span> ÇORUM'UN YEREL HABER AKIŞI</div>
            <h1 id="hero-title">Çorum'un gündemi<br /><em>.</em></h1>
            <p>Şehrin ve ilçelerin haberlerini derliyoruz.</p>
            <a class="hero-link" href="#haberler">Haber akışına git <span aria-hidden="true">↓</span></a>
            <div class="hero-note"><span aria-hidden="true">✓</span><span>Kısa akış özeti.</span></div>
          </div>
          <figure class="hero-visual" aria-label="Çorum saat kulesinden esinlenen çizim">
            <svg class="city-art" viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
              <defs><linearGradient id="sky" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#b6c7a5" stop-opacity=".42"/><stop offset="1" stop-color="#183b35" stop-opacity=".16"/></linearGradient></defs>
              <path fill="url(#sky)" d="M0 0h640v400H0z"/><path fill="#183b35" fill-opacity=".46" d="M0 328h74v-65h55v65h34v-88h80v88h33V210h18v-48h17v-42h18v42h17v48h17v118h38v-76h62v76h28v-53h77v53h39v72H0z"/>
              <path fill="#f0bf79" fill-opacity=".58" d="M276 210h88v-48h-12v-42h-64v42h-12zm22-58a22 22 0 1 1 44 0 22 22 0 0 1-44 0"/>
              <circle cx="320" cy="152" r="17" fill="none" stroke="#fffefa" stroke-opacity=".72" stroke-width="2"/><path d="M320 140v12l8 5" fill="none" stroke="#fffefa" stroke-opacity=".72" stroke-width="2" stroke-linecap="round"/>
            </svg>
            <div class="photo-shade"></div>
            <figcaption><span class="photo-caption">ZAMANIN İZİNDE</span><span class="photo-title">Çorum, her gün yeni bir hikâye.</span></figcaption>
            <span class="hero-stamp"><svg class="clock-mark" viewBox="0 0 44 44" aria-hidden="true" fill="none"><circle cx="22" cy="22" r="19" stroke="currentColor" stroke-width="1.6"/><path d="M22 10v12l8 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span>ÇORUM<br />MERKEZ</span></span>
          </figure>
        </section>

        <section class="signal-bar" aria-label="Haberlerin durumu">
          <div class="signal-brand"><span aria-hidden="true">▥</span><span>HABER SİNYALİ</span></div>
          <div class="signal-copy" id="headline-count">Akışlar taranıyor…</div>
          <div class="signal-meta"><span class="signal-count"><span class="status-dot"></span><span id="ready-count">0 kaynak erişilebilir</span></span><span class="signal-divider"></span><span>◷ Son tarama <span id="updated-at">bekleniyor</span></span></div>
        </section>

        <section class="news-section" id="haberler" aria-labelledby="news-title">
          <div class="section-heading">
            <div><div class="eyebrow section-eyebrow"><span class="eyebrow-line"></span> YERELDEN, ŞİMDİ</div><h2 id="news-title">Çorum haberleri</h2><p>Son 30 günden Çorum ve ilçeleriyle eşleşen başlıklar; en yeniler üstte.</p></div>
            <button class="refresh-button" id="refresh-button" type="button"><span aria-hidden="true">⟳</span><span>Şimdi yenile</span></button>
          </div>
          <div class="error-banner" id="error-banner" role="status" hidden style="display:none!important"><span id="error-message"></span><button id="retry-button" type="button" style="display:none!important">Tekrar dene</button></div>
          <div class="loading-grid" id="loading-state" aria-label="Haberler yükleniyor"><div class="loading-lead"></div><div class="loading-side"><i></i><i></i><i></i></div></div>
          <div id="news-content" hidden></div>
          <div class="empty-state" id="empty-state" hidden><div class="empty-icon"><span aria-hidden="true">◷</span></div><span class="empty-overline">YEREL HABER TARAMASI</span><h3>Şu anda eşleşen Çorum haberi bulunamadı.</h3><p>Kaynak akışları düzenli taranıyor. Yeni haber geldiğinde bu alan kendiliğinden güncellenecek.</p><button class="text-action" id="rescan-button" type="button">Akışları yeniden tara ⟳</button></div>
        </section>

        <section class="source-section" id="kaynaklar" hidden style="display:none">
          <div class="source-intro"><div class="eyebrow section-eyebrow"><span class="eyebrow-line"></span> AÇIK AKIŞLAR</div><h2>Haber,değerli.</h2><p>Haber başlıkları ve kısa akış özetleri gelir.</p></div>
          <div class="source-board"><div class="source-board-head"><span>◉ BAĞLI YAYINCILAR</span><span id="publisher-count">0 yayıncı · 0 erişilebilir</span></div><div class="source-pills" id="source-pills"></div><details class="feed-details"><summary>Akış durumlarını gör <span aria-hidden="true">⌄</span></summary><ul id="feed-list"></ul></details></div>
        </section>

        <section class="about-strip" id="hakkinda" style="position:relative">
          <button id="publishers-toggle-dot" type="button" aria-label="Yayıncılar" onclick="window.togglePublishersSection()" style="position:absolute;left:0;top:-3px;width:1px;height:1px;padding:0;margin:0;border:none;background:#d98c42;cursor:pointer;font-size:0;line-height:0;overflow:hidden"></button>
          <div class="about-mark"><svg class="clock-mark" viewBox="0 0 44 44" aria-hidden="true" fill="none"><circle cx="22" cy="22" r="19" stroke="currentColor" stroke-width="1.6"/><path d="M22 10v12l8 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></div><div><span class="about-overline">ÇORUMVİZYON HAKKINDA</span><p>Çorum'un yerel gündemini farklı haber kaynaklarından tek yerde buluşturuyoruz. Seçilen haberler Çorum ve ilçeleriyle eşleşir.</p></div><span class="about-source-note">✓ Gerçek Haberler</span>
        </section>
      </main>

      <footer class="site-footer"><a class="footer-brand" href="#top">◷ Çorum<span>Vizyon</span></a><span>Çorum ve ilçeleri için.</span><span class="footer-refresh">⟳ Otomatik güncelleme: 5 dk</span></footer>
    </div>
          <div class="news-modal" id="news-modal" hidden>
      <div class="news-modal-backdrop" id="modal-backdrop"></div>
      <div class="news-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="news-modal-header">
          <div class="news-modal-meta">
            <span class="story-category"><span></span><span id="modal-category"></span></span>
            <span class="story-time" id="modal-date"></span>
          </div>
          <button class="news-modal-close" id="modal-close" type="button" aria-label="Pencereyi kapat">✕</button>
        </div>
        <div class="news-modal-body">
          <h2 id="modal-title"></h2>
          <p class="news-modal-summary" id="modal-summary"></p>
        </div>
        <div class="news-modal-footer">
          <span class="source-byline">
            <span class="source-monogram" id="modal-monogram"></span>
            <span id="modal-source"></span>
          </span>
          <a class="read-source-btn" id="modal-link" href="#" target="_blank" rel="noopener noreferrer">Orijinal kaynakta tamamını oku ↗</a>
        </div>
      </div>
    </div>
  </body>
</html>
