# ÇorumVizyon kaynak paketi

Bu paket, Çorum ve ilçeleriyle eşleşen RSS/Atom haber başlıklarını ve kısa özetlerini toplar; ziyaretçiyi tam haber için yayıncının kendi sayfasına yönlendirir.

## Gereksinimler

- Node.js 20 veya üstü
- İnternet bağlantısı (haber akışlarını sunucudan okuyabilmek için)

## Kurulum ve çalıştırma

```bash
npm install
npm run dev
```

Ardından `http://localhost:3000` adresini açın. Üretim benzeri çalıştırma için `npm start` komutunu kullanın. Portu değiştirmek isterseniz `PORT` ortam değişkenini ayarlayın.

## İçerik

- `index.html`: sayfa iskeleti ve erişilebilir metinler
- `style.css`: duyarlı tasarım ve mobil düzen
- `app.js`: haber kartları, kaynak durumları, manuel yenileme ve beş dakikalık otomatik güncelleme
- `server.js`: bağımsız Express HTTP sunucusu ve JSON uç noktaları
- `server/news.ts`: RSS/Atom kaynakları, Çorum eşleştirmesi, 30 günlük tarih penceresi, yinelenen haberleri ayıklama ve önbellek

Sunucu `/api/news`, `/api/health` ve statik site dosyalarını sunar. Bazı yayıncılar RSS adreslerini değiştirebilir, istekleri sınırlayabilir veya geçici olarak yanıt vermeyebilir; kaynak durumları sayfadaki “Akış durumlarını gör” bölümünde görünür. Haberin tam metni kopyalanmaz; akıştan gelen başlık/kısa özet ve yayıncının özgün bağlantısı kullanılır.
