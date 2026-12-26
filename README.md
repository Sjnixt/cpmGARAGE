# cpmGARAGE

CPM2 oyuncularının araç ilanlarını keşfedip paylaşabileceği, mobil uyumlu koyu temalı topluluk pazarı.

## GitHub Pages

Repo, `main` dalına gönderilen her değişiklikte GitHub Actions ile GitHub Pages'e dağıtılır. Repo ayarlarında **Settings → Pages → Build and deployment → Source: GitHub Actions** seçili olmalı. Site adresi:

`https://sjnixt.github.io/cpmGARAGE/`

İlk dağıtım tamamlandıktan sonra bu adresten açılır.

## Ortak ilanları etkinleştirme (ücretsiz Supabase)

Backend ayarlanmadan site demo modunda çalışır; oluşturulan ilanlar yalnızca aynı tarayıcıda `localStorage` içinde saklanır. Tüm oyuncuların ortak ilanları görmesi ve yayınlaması için:

1. Ücretsiz bir Supabase projesi oluştur.
2. Supabase **SQL Editor** içinde `supabase/schema.sql` dosyasının içeriğini çalıştır.
3. Proje **Settings → API** bölümünden Project URL ve `anon`/publishable key değerlerini al.
4. `supabase-config.js` dosyasındaki boş `supabaseUrl` ve `supabaseAnonKey` alanlarını doldurup `main` dalına gönder.

Anon anahtar tarayıcıda kullanılmak üzere tasarlanmıştır; `service_role` anahtarını siteye asla ekleme. Şema, herkesin ilanları okumasına ve ilan eklemesine izin verir; ilan silme/düzenleme ve kullanıcı doğrulaması bu ilk sürümde yoktur. Herkese açık anonim ilan sistemleri spam ve uygunsuz içerik riski taşır.

## Yerelde çalıştırma

Dosyaları bir statik sunucu ile aç (ör. `python3 -m http.server 8000`) veya GitHub Pages dağıtımını bekle. `index.html` doğrudan `file://` ile açılırsa tarayıcı depolama/API kısıtları demo modunu etkileyebilir.

CPM2 adı yalnızca topluluğu tanımlamak için kullanılmıştır. Bu proje bağımsız bir topluluk çalışmasıdır; oyun yayıncısıyla bağlantılı değildir.
