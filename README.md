# cpmGARAGE

CPM2 oyuncularının araç ilanlarını keşfedip paylaşabileceği, mobil uyumlu koyu temalı topluluk pazarı.

## GitHub Pages

Repo, `main` dalına gönderilen her değişiklikte GitHub Actions ile GitHub Pages'e dağıtılır. Repo ayarlarında **Settings → Pages → Build and deployment → Source: GitHub Actions** seçili olmalı. Site adresi:

`https://sjnixt.github.io/cpmGARAGE/`

İlk dağıtım tamamlandıktan sonra bu adresten açılır.

## Üyelik, profiller, ilanlar ve sohbet

Site GitHub Pages üzerinde herkese açık. Gerçek kullanıcı hesabı, ortak ilan ve özel mesaj özellikleri için ücretsiz bir Supabase projesini bir kez bağlamak gerekir:

Supabase bağlanana kadar ana sayfada görsel amaçlı, örnek olduğu açıkça belirtilen araç ilanları gösterilir. Bu örnekler gerçek satış ilanı değildir.

1. Supabase'de ücretsiz proje oluştur.
2. **SQL Editor** içinde `supabase/schema.sql` dosyasının tamamını çalıştır.
3. **Authentication → URL Configuration → Site URL** ve **Redirect URLs** alanlarına `https://sjnixt.github.io/cpmGARAGE/` adresini ekle.
4. **Project Settings → API** bölümünden Project URL ve `anon`/publishable key değerlerini al.
5. `supabase-config.js` dosyasındaki boş `supabaseUrl` ve `supabaseAnonKey` alanlarını doldurup GitHub'a gönder.
6. Site açılınca oyuncular e-posta ve şifreyle kayıt olabilir. E-posta doğrulaması açıksa gelen bağlantıya tıklayıp giriş yapmaları gerekir.

Üyeler profil adı/açıklaması oluşturabilir, ilan yayınlayıp düzenleyebilir veya silebilir ve ilan sahibine özel mesaj gönderebilir. Sohbet mesajları giriş yapan katılımcılara açıktır. Bu ilk sürümde görsel bağlantısı kullanılır (dosya yükleme yok), mesaj silme/moderasyon yoktur.

Anon anahtar tarayıcıda kullanılmak üzere tasarlanmıştır; `service_role` anahtarını siteye asla ekleme. Veritabanı kuralları profilleri ve ilanları herkese okutur, ilan düzenleme/silmeyi sahibine sınırlar, mesajları ise yalnızca konuşmanın katılımcılarına açar. Herkese açık bir toplulukta istenmeyen içerik riski bulunduğundan ilan ve kullanıcı moderasyonu ileride eklenmelidir.

## Yerelde çalıştırma

Dosyaları bir statik sunucu ile aç (ör. `python3 -m http.server 8000`) veya GitHub Pages dağıtımını bekle. `index.html` doğrudan `file://` ile açılırsa tarayıcı depolama/API kısıtları demo modunu etkileyebilir.

CPM2 adı yalnızca topluluğu tanımlamak için kullanılmıştır. Bu proje bağımsız bir topluluk çalışmasıdır; oyun yayıncısıyla bağlantılı değildir.
