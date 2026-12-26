# Anlık — Gerçek Zamanlı Mesajlaşma, Grup, Fotoğraf Paylaşımı ve Arama Uygulaması

Mobil öncelikli (mobile-first), **Cache-First (Bellek + IndexedDB)** mimariye sahip, AES-256-GCM şifreli mesajlaşma, grup sohbeti, istemci tarafı görsel sıkıştırma/kırpma ve WebRTC sesli/görüntülü arama uygulaması.

## Özellikler
- **Cache-First Performans:** Sohbet listesi, mesaj akışı ve kullanıcı profilleri önce bellek içi (`Map`), ardından IndexedDB üzerinden milisaniyeler içinde yüklenir; arka planda canlı dinleyicilerle senkronize edilir ve üstteki sohbetler ön yüklenir (`chatPrefetch`).
- **Kimlik Doğrulama & Profil:** E-posta/şifre ve Google girişi, `@kullaniciadi` benzersizlik kontrolü, `react-easy-crop` ile dairesel kırpma destekli profil fotoğrafı, biyografi ve durum yönetimi.
- **Şifreli Birebir & Grup Mesajlaşma:** Web Crypto API (`AES-256-GCM` + `PBKDF2-SHA256`), tepkiler (reactions), yanıtlama (reply), kopyalama, benden/herkesten silme, 3 dk blok gruplama & 20 dk zaman başlığı, paylaşımlı sohbet teması (`ChatCustomizeSheet`), çevrimiçi/son görülme, yazıyor heartbeat ve sohbeti görüntülüyor bilgisi.
- **Grup Yönetimi:** Kurucu/Yönetici/Üye rolleri, üye ekleme-çıkarma, yönetici atama, grup bilgisi/fotoğrafı düzenleme, davet kodu ile katılma ve kimlerin okuduğunu görüntüleme.
- **Fotoğraf & Medya Paylaşımı:** Çoklu fotoğraf seçimi, Canvas WebP/JPEG sıkıştırma, düşük çözünürlüklü bulanık önizleme geçişi, yükleme ilerleme çubuğu, tam ekran yakınlaştırmalı Lightbox ve Sohbet Profili içinde Medya Galerisi.
- **Sesli & Görüntülü Arama (WebRTC):** STUN/TURN destekli (`/api/turn`) peer-to-peer bağlantı, gelen arama ekranı (Kabul Et / Reddet / Meşgul), sürüklenebilir köşe kamera önizlemesi (PiP), mikrofon/kamera/ön-arka kamera/hoparlör kontrolleri ve sohbet akışında arama kaydı.
- **PWA & Web Push:** `manifest.json`, Service Worker (`public/sw.js`) ve `web-push` API endpoint'leri.

## Kurulum ve Çalıştırma

```bash
npm install
npm run dev
```

### Yerel Demo Modu (Sıfır Kurulum)
`.env.local` dosyasında Firebase anahtarları yoksa uygulama otomatik olarak **Yerel Demo Modu** (IndexedDB + BroadcastChannel) ile açılır. Örnek sohbetler, gruplar, demo hesap değiştirici ve gelen arama simülatörü ile tüm ekranları hemen test edebilirsiniz.

### Canlı Firebase Bağlantısı
1. `.env.example` dosyasını `.env.local` olarak kopyalayın ve Firebase proje bilgilerinizi (`Auth`, `Firestore`, `Realtime Database`, `Storage`) doldurun.
2. Web Push bildirimleri için VAPID anahtarı üretin:
   ```bash
   npx web-push generate-vapid-keys
   ```
3. (İsteğe bağlı) NAT arkasındaki WebRTC aramaları için `TURN_SERVER_URLS`, `TURN_USERNAME` ve `TURN_CREDENTIAL` değerlerini tanımlayın.
