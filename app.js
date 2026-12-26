(() => {
  "use strict";

  const config = window.CPM2_CONFIG || {};
  const supabaseUrl = typeof config.supabaseUrl === "string" ? config.supabaseUrl.trim().replace(/\/+$/, "") : "";
  const supabaseAnonKey = typeof config.supabaseAnonKey === "string" ? config.supabaseAnonKey.trim() : "";
  const sharedMode = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl) && supabaseAnonKey.length > 20;
  const localStorageKey = "cpmgarage-listings-v1";
  const grid = document.querySelector("#listing-grid");
  const searchInput = document.querySelector("#search-input");
  const sortSelect = document.querySelector("#sort-select");
  const form = document.querySelector("#listing-form");
  const formMessage = document.querySelector("#form-message");
  const notice = document.querySelector("#connection-notice");
  const submitButton = form.querySelector('button[type="submit"]');
  let listings = [];

  const carArt = `<svg viewBox="0 0 400 170" role="presentation" aria-hidden="true">
    <defs><linearGradient id="cardPaint" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#ffb16c"/><stop offset=".5" stop-color="#ed6634"/><stop offset="1" stop-color="#9e351c"/></linearGradient></defs>
    <ellipse cx="202" cy="141" rx="138" ry="12" fill="#ff7134" opacity=".17"/>
    <path d="M46 113l14-30c5-11 12-17 24-20l69-19c11-3 20-5 33-5h49c16 0 26 4 38 15l31 29 32 8c9 2 14 8 16 17l3 16-17 6H53l-13-6z" fill="url(#cardPaint)" stroke="#ffb071" stroke-width="2"/>
    <path d="M99 77l60-16c9-3 18-4 29-4h24v32H88z" fill="#172126" stroke="#ffb071" stroke-width="1.5"/>
    <path d="M219 57h12c13 0 20 3 29 12l22 20h-63z" fill="#263337" stroke="#ffb071" stroke-width="1.5"/>
    <path d="M214 57v33m-92-1-2 25m119-24 8 21" fill="none" stroke="#a33d20" stroke-width="2"/>
    <path d="M48 105h30m211 0h31" stroke="#ffe3c3" stroke-width="5" stroke-linecap="round"/>
    <circle cx="104" cy="122" r="22" fill="#101214" stroke="#747978" stroke-width="3"/><circle cx="104" cy="122" r="10" fill="#272c2d" stroke="#ffb071" stroke-width="2"/>
    <circle cx="273" cy="122" r="22" fill="#101214" stroke="#747978" stroke-width="3"/><circle cx="273" cy="122" r="10" fill="#272c2d" stroke="#ffb071" stroke-width="2"/>
  </svg>`;

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function validImageUrl(value) {
    if (!value) return "";
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch {
      return "";
    }
  }

  function formatPrice(price) {
    return `${new Intl.NumberFormat("tr-TR").format(Number(price))} CPM2 $`;
  }

  function formatDate(date) {
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return "Yeni ilan";
    return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" }).format(parsed);
  }

  function showMessage(message, isError = false) {
    formMessage.textContent = message;
    formMessage.classList.toggle("error", isError);
  }

  function localListings() {
    try {
      const saved = JSON.parse(localStorage.getItem(localStorageKey) || "[]");
      if (!Array.isArray(saved)) throw new Error("Kayıtlı ilan verisi geçersiz.");
      return saved;
    } catch (error) {
      showMessage("Bu cihazdaki ilanlar okunamadı. Tarayıcı depolama alanını kontrol et.", true);
      console.error("Could not read local listings:", error);
      return [];
    }
  }

  function normalizeListing(row) {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      price: Number(row.price),
      seller: row.seller,
      image_url: row.image_url || "",
      created_at: row.created_at
    };
  }

  function render() {
    const query = searchInput.value.trim().toLocaleLowerCase("tr-TR");
    const sort = sortSelect.value;
    const filtered = listings.filter((listing) => {
      const searchable = `${listing.title} ${listing.description} ${listing.seller}`.toLocaleLowerCase("tr-TR");
      return searchable.includes(query);
    });

    filtered.sort((a, b) => {
      if (sort === "price-asc") return a.price - b.price;
      if (sort === "price-desc") return b.price - a.price;
      return new Date(b.created_at) - new Date(a.created_at);
    });

    if (filtered.length === 0) {
      const message = listings.length
        ? "Aramana uygun ilan bulunamadı. Başka bir kelime dene."
        : "Garaj şu an sessiz. İlk ilanı sen yayınla.";
      grid.innerHTML = `<div class="empty-state"><h3>${listings.length ? "Sonuç bulunamadı" : "İlk ilanı sen ver"}</h3><p>${message}</p></div>`;
      return;
    }

    grid.innerHTML = filtered.map((listing) => {
      const title = escapeHtml(listing.title);
      const seller = escapeHtml(listing.seller);
      const description = escapeHtml(listing.description);
      const image = validImageUrl(listing.image_url);
      const photo = image
        ? `<img src="${escapeHtml(image)}" alt="${title}" loading="lazy" referrerpolicy="no-referrer">`
        : carArt;
      return `<article class="listing-card">
        <div class="listing-photo">${photo}<span class="listing-chip">SATILIK</span></div>
        <div class="listing-body">
          <div class="listing-title-row"><h3 class="listing-title">${title}</h3><span class="listing-price">${formatPrice(listing.price)}</span></div>
          <p class="listing-description">${description}</p>
          <div class="listing-footer"><div class="listing-seller"><span class="seller-avatar">${escapeHtml((listing.seller || "?").slice(0, 1).toLocaleUpperCase("tr-TR"))}</span><span>${seller}</span></div><time class="listing-date">${formatDate(listing.created_at)}</time></div>
        </div>
      </article>`;
    }).join("");
  }

  async function loadSharedListings() {
    const response = await fetch(`${supabaseUrl}/rest/v1/listings?select=id,title,description,price,seller,image_url,created_at&order=created_at.desc&limit=100`, {
      headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}` }
    });
    if (!response.ok) throw new Error(`İlanlar yüklenemedi (HTTP ${response.status}).`);
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error("Sunucudan beklenmeyen ilan verisi geldi.");
    return data.map(normalizeListing);
  }

  async function loadListings() {
    if (!sharedMode) {
      notice.hidden = false;
      notice.textContent = "Demo modu: Burada eklediğin ilanlar yalnızca bu cihazda saklanır. İlanları herkesle paylaşmak için ücretsiz Supabase bağlantısını yapılandır.";
      listings = localListings().map(normalizeListing);
      render();
      return;
    }

    try {
      listings = await loadSharedListings();
      notice.hidden = true;
      render();
    } catch (error) {
      notice.hidden = false;
      notice.textContent = `${error.message} Supabase ayarlarını ve tablo kurulumunu kontrol et.`;
      grid.innerHTML = `<div class="empty-state"><h3>İlanlar şu an yüklenemedi</h3><p>Bağlantı kurulamadı. Biraz sonra tekrar deneyebilir veya ilanlarını yerel demo modunda hazırlayabilirsin.</p></div>`;
      console.error("Could not load shared listings:", error);
    }
  }

  async function postSharedListing(listing) {
    const response = await fetch(`${supabaseUrl}/rest/v1/listings`, {
      method: "POST",
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify(listing)
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`İlan yayınlanamadı (HTTP ${response.status}). ${detail.slice(0, 180)}`);
    }
    const created = await response.json();
    if (!Array.isArray(created) || !created[0]) throw new Error("İlan kaydedildi ancak sunucudan kayıt onayı alınamadı.");
    return normalizeListing(created[0]);
  }

  searchInput.addEventListener("input", render);
  sortSelect.addEventListener("change", render);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showMessage("");
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const price = Number(data.get("price"));
    const listing = {
      seller: String(data.get("seller")).trim(),
      title: String(data.get("title")).trim(),
      description: String(data.get("description")).trim(),
      price,
      image_url: validImageUrl(String(data.get("image")).trim()) || null
    };
    const rawImageUrl = String(data.get("image")).trim();
    if (rawImageUrl && !listing.image_url) {
      showMessage("Araç görseli bağlantısı https:// ile başlamalı.", true);
      return;
    }
    if (!listing.seller || !listing.title || !listing.description || !Number.isSafeInteger(price) || price < 1 || price > 999999999) {
      showMessage("Oyuncu adı, araç adı, açıklama ve 1–999.999.999 arası tam sayı fiyat gir.", true);
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Yayınlanıyor...";
    try {
      if (sharedMode) {
        const created = await postSharedListing(listing);
        listings.unshift(created);
        notice.hidden = true;
        showMessage("İlanın tüm oyuncularla paylaşıldı. Garaja hoş geldin!");
      } else {
        const created = { ...listing, id: crypto.randomUUID(), created_at: new Date().toISOString() };
        const current = localListings();
        localStorage.setItem(localStorageKey, JSON.stringify([created, ...current]));
        listings = [created, ...listings];
        showMessage("İlanın bu cihazda yayınlandı. Herkesle paylaşmak için Supabase bağlantısını kur.");
      }
      form.reset();
      render();
    } catch (error) {
      showMessage(error.message || "İlan yayınlanamadı. Tekrar dene.", true);
      console.error("Could not publish listing:", error);
    } finally {
      submitButton.disabled = false;
      submitButton.innerHTML = 'İlanı yayınla <span aria-hidden="true">↗</span>';
    }
  });

  loadListings();
})();
