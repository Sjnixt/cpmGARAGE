(() => {
  "use strict";

  const config = window.CPM2_CONFIG || {};
  const supabaseUrl = typeof config.supabaseUrl === "string" ? config.supabaseUrl.trim().replace(/\/+$/, "") : "";
  const supabaseAnonKey = typeof config.supabaseAnonKey === "string" ? config.supabaseAnonKey.trim() : "";
  const backendReady = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl) && supabaseAnonKey.length > 20;
  const authStorageKey = "cpmgarage-auth-v1";
  const localStorageKey = "cpmgarage-listings-v1";
  const grid = document.querySelector("#listing-grid");
  const searchInput = document.querySelector("#search-input");
  const sortSelect = document.querySelector("#sort-select");
  const listingForm = document.querySelector("#listing-form");
  const listingMessage = document.querySelector("#form-message");
  const notice = document.querySelector("#connection-notice");
  const authDialog = document.querySelector("#auth-dialog");
  const profileDialog = document.querySelector("#profile-dialog");
  const publicProfileDialog = document.querySelector("#public-profile-dialog");
  const chatDialog = document.querySelector("#chat-dialog");
  const accountButton = document.querySelector("#account-button");
  const inboxButton = document.querySelector("#inbox-button");
  const unreadCount = document.querySelector("#unread-count");
  const mineToggle = document.querySelector("#mine-toggle");
  const loginForm = document.querySelector("#login-form");
  const signupForm = document.querySelector("#signup-form");
  const profileForm = document.querySelector("#profile-form");
  const messageForm = document.querySelector("#message-form");
  const messageInput = document.querySelector("#message-input");
  const messageSubmit = messageForm.querySelector('button[type="submit"]');
  let auth = readAuth();
  let profile = null;
  let listings = [];
  let mineOnly = false;
  let editingListingId = null;
  let activeChat = null;
  let profileMessageTarget = null;
  let loadingConversation = false;
  let refreshInProgress = null;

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

  function readAuth() {
    try {
      const stored = JSON.parse(localStorage.getItem(authStorageKey) || "null");
      return stored && typeof stored.access_token === "string" && typeof stored.refresh_token === "string" ? stored : null;
    } catch (error) {
      console.error("Could not read saved sign-in:", error);
      return null;
    }
  }

  function saveAuth(session) {
    auth = session;
    if (session) localStorage.setItem(authStorageKey, JSON.stringify(session));
    else localStorage.removeItem(authStorageKey);
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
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

  function formatDate(date, withTime = false) {
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return "Yeni";
    return new Intl.DateTimeFormat("tr-TR", withTime
      ? { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }
      : { day: "numeric", month: "short" }).format(parsed);
  }

  function apiError(payload, response) {
    if (payload && typeof payload === "object") {
      return payload.msg || payload.message || payload.error_description || payload.hint || payload.error || `İstek başarısız (HTTP ${response.status}).`;
    }
    return `İstek başarısız (HTTP ${response.status}).`;
  }

  async function refreshAuth() {
    if (!auth?.refresh_token) throw new Error("Oturum süresi doldu. Yeniden giriş yap.");
    if (refreshInProgress) return refreshInProgress;
    refreshInProgress = (async () => {
      const result = await request(`auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        body: { refresh_token: auth.refresh_token },
        usePublicKey: true,
        skipRefresh: true
      });
      saveAuth({
        access_token: result.access_token,
        refresh_token: result.refresh_token,
        expires_at: Math.floor(Date.now() / 1000) + Number(result.expires_in || 3600),
        user: result.user || auth.user
      });
      return auth;
    })().finally(() => { refreshInProgress = null; });
    return refreshInProgress;
  }

  async function request(path, options = {}, retried = false) {
    if (!backendReady) throw new Error("Üyelik ve ortak ilanlar için veritabanı bağlantısı henüz kurulmadı.");
    const { method = "GET", body, headers: extraHeaders = {}, usePublicKey = false, skipRefresh = false } = options;
    if (!usePublicKey && auth?.expires_at && auth.expires_at * 1000 < Date.now() + 30000) {
      await refreshAuth();
    }
    const token = usePublicKey ? supabaseAnonKey : (auth?.access_token || supabaseAnonKey);
    const headers = {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${token}`,
      ...extraHeaders
    };
    const init = { method, headers };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    const response = await fetch(`${supabaseUrl}/${path}`, init);
    const text = await response.text();
    let payload = null;
    if (text) {
      try { payload = JSON.parse(text); }
      catch { payload = text; }
    }
    if (response.status === 401 && auth?.refresh_token && !skipRefresh && !retried) {
      await refreshAuth();
      return request(path, options, true);
    }
    if (!response.ok) throw new Error(apiError(payload, response));
    return payload;
  }

  function setFormMessage(form, message, isError = false) {
    const output = form.querySelector(".form-message");
    if (!output) return;
    output.textContent = message;
    output.classList.toggle("error", isError);
  }

  function setNotice(message, isError = false) {
    notice.hidden = !message;
    notice.textContent = message || "";
    notice.classList.toggle("error", isError);
  }

  function setBusy(form, busy, busyLabel) {
    const button = form.querySelector('button[type="submit"]');
    if (!button) return;
    if (busy) {
      button.dataset.originalLabel = button.textContent.trim();
      button.textContent = busyLabel;
      button.disabled = true;
    } else {
      button.textContent = button.dataset.originalLabel || button.textContent;
      button.disabled = false;
    }
  }

  function ensureBackend() {
    if (backendReady) return true;
    setNotice("Görsel demo: Aşağıdaki araçlar örnek ilandır. Kayıt, ortak ilan ve mesajlaşma bu sürümde etkin değil.");
    return false;
  }

  function ensureSignedIn() {
    if (auth?.user?.id && profile) return true;
    openAuth("signup");
    return false;
  }

  function normalizeListing(row) {
    const joinedProfile = Array.isArray(row.profile) ? row.profile[0] : row.profile;
    return {
      id: row.id,
      owner_id: row.owner_id,
      title: row.title,
      description: row.description,
      price: Number(row.price),
      seller: joinedProfile?.username || row.seller || "Oyuncu",
      profile_bio: joinedProfile?.bio || "",
      image_url: row.image_url || "",
      created_at: row.created_at,
      is_demo: Boolean(row.is_demo)
    };
  }

  function localListings() {
    try {
      const saved = JSON.parse(localStorage.getItem(localStorageKey) || "[]");
      if (!Array.isArray(saved)) throw new Error("Kayıtlı ilan verisi geçersiz.");
      if (saved.length) return saved.map((row) => ({ ...row, owner_id: null, is_demo: false }));
      const now = Date.now();
      return [
        {
          id: "demo-listing-1", owner_id: null, seller: "Apex_34", title: "Streetline S2",
          description: "Stage 2 turbo, özel jant seti ve temiz iç tasarım. Takas konuşulur.",
          price: 2450000, image_url: "", created_at: new Date(now - 1000 * 60 * 18).toISOString(), is_demo: true
        },
        {
          id: "demo-listing-2", owner_id: null, seller: "MertGarage", title: "RZ Coupe Night",
          description: "Koyu gri kaplama, ayarlı süspansiyon ve yeni performans lastikleri.",
          price: 1820000, image_url: "", created_at: new Date(now - 1000 * 60 * 60 * 3).toISOString(), is_demo: true
        },
        {
          id: "demo-listing-3", owner_id: null, seller: "LunaDrive", title: "Vortex RS",
          description: "Güçlü motor, dengeli yol tutuşu. Garajımda yer açmak için satıyorum.",
          price: 3150000, image_url: "", created_at: new Date(now - 1000 * 60 * 60 * 9).toISOString(), is_demo: true
        }
      ];
    } catch (error) {
      console.error("Could not read local listings:", error);
      return [];
    }
  }

  function renderListings() {
    const query = searchInput.value.trim().toLocaleLowerCase("tr-TR");
    const sort = sortSelect.value;
    let visibleListings = listings.filter((listing) => {
      if (mineOnly && listing.owner_id !== auth?.user?.id) return false;
      const searchable = `${listing.title} ${listing.description} ${listing.seller}`.toLocaleLowerCase("tr-TR");
      return searchable.includes(query);
    });

    visibleListings.sort((a, b) => {
      if (sort === "price-asc") return a.price - b.price;
      if (sort === "price-desc") return b.price - a.price;
      return new Date(b.created_at) - new Date(a.created_at);
    });

    if (visibleListings.length === 0) {
      const message = listings.length
        ? "Bu filtreye uygun ilan yok. Başka bir arama dene."
        : "Garaj şu an sessiz. İlk ilanı sen yayınla.";
      grid.innerHTML = `<div class="empty-state"><h3>${listings.length ? "Sonuç bulunamadı" : "İlk ilanı sen ver"}</h3><p>${message}</p></div>`;
      return;
    }

    grid.innerHTML = visibleListings.map((listing) => {
      const title = escapeHtml(listing.title);
      const seller = escapeHtml(listing.seller);
      const description = escapeHtml(listing.description);
      const image = validImageUrl(listing.image_url);
      const photo = image
        ? `<img src="${escapeHtml(image)}" alt="${title}" loading="lazy" referrerpolicy="no-referrer">`
        : carArt;
      const isMine = Boolean(auth?.user?.id && listing.owner_id === auth.user.id);
      const profileButton = listing.owner_id
        ? `<button class="listing-action" type="button" data-profile-id="${escapeHtml(listing.owner_id)}" data-profile-listing="${escapeHtml(listing.id)}" data-profile-name="${seller}">Profili gör</button>`
        : "";
      const contactButton = isMine
        ? `<span class="listing-action">Senin ilanını</span>`
        : `<button class="listing-action primary" type="button" data-message-listing="${escapeHtml(listing.id)}" data-message-owner="${escapeHtml(listing.owner_id || "")}" data-message-name="${seller}" data-message-title="${title}">Satıcıya mesaj</button>`;
      const manageButtons = isMine
        ? `<button class="listing-action" type="button" data-edit-listing="${escapeHtml(listing.id)}">Düzenle</button><button class="listing-action danger" type="button" data-delete-listing="${escapeHtml(listing.id)}">Sil</button>`
        : "";
      return `<article class="listing-card">
        <div class="listing-photo">${photo}<span class="listing-chip">${listing.is_demo ? "ÖRNEK İLAN" : "SATILIK"}</span></div>
        <div class="listing-body">
          <div class="listing-title-row"><h3 class="listing-title">${title}</h3><span class="listing-price">${formatPrice(listing.price)}</span></div>
          <p class="listing-description">${description}</p>
          <div class="listing-footer"><div class="listing-seller"><span class="seller-avatar">${escapeHtml((listing.seller || "?").slice(0, 1).toLocaleUpperCase("tr-TR"))}</span><span>${seller}</span></div><time class="listing-date">${formatDate(listing.created_at)}</time></div>
          <div class="listing-actions">${profileButton}${contactButton}${manageButtons}</div>
        </div>
      </article>`;
    }).join("");
  }

  async function loadSharedListings() {
    const query = new URLSearchParams({
      select: "id,owner_id,title,description,price,seller,image_url,created_at,profile:profiles!listings_owner_id_fkey(username,bio)",
      order: "created_at.desc",
      limit: "100"
    });
    const data = await request(`rest/v1/listings?${query}`);
    if (!Array.isArray(data)) throw new Error("Sunucudan beklenmeyen ilan verisi geldi.");
    return data.map(normalizeListing);
  }

  async function loadListings() {
    if (!backendReady) {
      listings = localListings();
      renderListings();
      return;
    }
    try {
      listings = await loadSharedListings();
      renderListings();
    } catch (error) {
      setNotice(`İlanlar yüklenemedi: ${error.message}`, true);
      grid.innerHTML = `<div class="empty-state"><h3>Garaj açılamadı</h3><p>Veritabanı bağlantısını ve tablo kurulumunu kontrol et.</p></div>`;
      console.error("Could not load shared listings:", error);
    }
  }

  async function loadProfile() {
    const query = new URLSearchParams({ select: "id,username,bio", id: `eq.${auth.user.id}`, limit: "1" });
    const rows = await request(`rest/v1/profiles?${query}`);
    if (!Array.isArray(rows) || !rows[0]) throw new Error("Oyuncu profili bulunamadı. Supabase SQL kurulumunu kontrol et.");
    profile = rows[0];
  }

  function updateAccountUi() {
    const signedIn = Boolean(auth?.user?.id && profile);
    accountButton.textContent = signedIn ? profile.username : "Giriş yap";
    inboxButton.hidden = !signedIn;
    mineToggle.hidden = !signedIn;
    document.querySelector("#account-hint").hidden = signedIn;
    document.querySelector("#seller-input").value = signedIn ? profile.username : "";
    renderListings();
  }

  function showDialog(dialog) {
    if (!dialog.open) dialog.showModal();
  }

  function openAuth(tab = "login") {
    showDialog(authDialog);
    setAuthTab(tab);
    if (!backendReady) {
      setFormMessage(loginForm, "Bu görsel demoda hesap açma ve giriş etkin değil.", true);
      setFormMessage(signupForm, "Bu görsel demoda hesap açma ve giriş etkin değil.", true);
    }
  }

  function setAuthTab(tab) {
    for (const button of document.querySelectorAll("[data-auth-tab]")) {
      const active = button.dataset.authTab === tab;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    }
    loginForm.hidden = tab !== "login";
    signupForm.hidden = tab !== "signup";
  }

  function sessionFromResponse(data) {
    const session = data.session || data;
    if (!session.access_token || !session.refresh_token) return null;
    return {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + Number(session.expires_in || 3600),
      user: session.user || data.user || null
    };
  }

  async function finishLogin(data) {
    const nextSession = sessionFromResponse(data);
    if (!nextSession) throw new Error("Giriş tamamlanamadı. E-postanı doğruladıktan sonra tekrar dene.");
    saveAuth(nextSession);
    await loadProfile();
    updateAccountUi();
    loginForm.reset();
    signupForm.reset();
    authDialog.close();
    await loadListings();
  }

  async function handleLogin(event) {
    event.preventDefault();
    if (!ensureBackend()) return;
    setFormMessage(loginForm, "");
    if (!loginForm.reportValidity()) return;
    const data = new FormData(loginForm);
    setBusy(loginForm, true, "Giriş yapılıyor...");
    try {
      const result = await request("auth/v1/token?grant_type=password", {
        method: "POST",
        body: { email: String(data.get("email")).trim(), password: String(data.get("password")) },
        usePublicKey: true,
        skipRefresh: true
      });
      await finishLogin(result);
    } catch (error) {
      setFormMessage(loginForm, error.message, true);
    } finally {
      setBusy(loginForm, false);
    }
  }

  async function handleSignup(event) {
    event.preventDefault();
    if (!ensureBackend()) return;
    setFormMessage(signupForm, "");
    if (!signupForm.reportValidity()) return;
    const data = new FormData(signupForm);
    const username = String(data.get("username")).trim().toLowerCase();
    const email = String(data.get("email")).trim();
    const password = String(data.get("password"));
    setBusy(signupForm, true, "Hesap oluşturuluyor...");
    try {
      const redirectTo = `${location.origin}${location.pathname}`;
      const result = await request(`auth/v1/signup?redirect_to=${encodeURIComponent(redirectTo)}`, {
        method: "POST",
        body: { email, password, data: { username } },
        usePublicKey: true,
        skipRefresh: true
      });
      if (result.session?.access_token || result.access_token) {
        await finishLogin(result);
      } else {
        setFormMessage(signupForm, "Hesabın oluşturuldu. E-postana gelen doğrulama bağlantısına tıklayıp giriş yap.");
      }
    } catch (error) {
      setFormMessage(signupForm, error.message, true);
    } finally {
      setBusy(signupForm, false);
    }
  }

  async function logout() {
    const current = auth;
    try {
      if (current?.access_token && backendReady) {
        await request("auth/v1/logout", { method: "POST" });
      }
    } catch (error) {
      console.error("Remote sign-out failed:", error);
    } finally {
      saveAuth(null);
      profile = null;
      mineOnly = false;
      activeChat = null;
      updateAccountUi();
      if (profileDialog.open) profileDialog.close();
      if (chatDialog.open) chatDialog.close();
    }
  }

  async function handleProfileSave(event) {
    event.preventDefault();
    if (!ensureSignedIn()) return;
    setFormMessage(profileForm, "");
    if (!profileForm.reportValidity()) return;
    const data = new FormData(profileForm);
    const username = String(data.get("username")).trim().toLowerCase();
    const bio = String(data.get("bio")).trim();
    setBusy(profileForm, true, "Kaydediliyor...");
    try {
      const query = new URLSearchParams({ id: `eq.${auth.user.id}` });
      const rows = await request(`rest/v1/profiles?${query}`, {
        method: "PATCH",
        body: { username, bio },
        headers: { Prefer: "return=representation" }
      });
      if (!Array.isArray(rows) || !rows[0]) throw new Error("Profil kaydedildi ancak sunucudan onay alınamadı.");
      profile = rows[0];
      updateAccountUi();
      await loadListings();
      setFormMessage(profileForm, "Profilin kaydedildi.");
    } catch (error) {
      setFormMessage(profileForm, error.message, true);
    } finally {
      setBusy(profileForm, false);
    }
  }

  function startEditing(listing) {
    if (!ensureSignedIn()) return;
    editingListingId = listing.id;
    listingForm.elements.title.value = listing.title;
    listingForm.elements.price.value = listing.price;
    listingForm.elements.image.value = listing.image_url || "";
    listingForm.elements.description.value = listing.description;
    listingForm.querySelector(".form-heading h3").textContent = "İlanını düzenle";
    listingForm.querySelector(".submit-button").innerHTML = 'Değişiklikleri kaydet <span aria-hidden="true">↗</span>';
    document.querySelector("#cancel-edit-button").hidden = false;
    setFormMessage(listingForm, "");
    document.querySelector("#ilan-ver").scrollIntoView({ behavior: "smooth", block: "start" });
    listingForm.elements.title.focus({ preventScroll: true });
  }

  function resetListingForm() {
    editingListingId = null;
    listingForm.reset();
    listingForm.querySelector(".form-heading h3").textContent = "Aracını tanıt";
    listingForm.querySelector(".submit-button").innerHTML = 'İlanı yayınla <span aria-hidden="true">↗</span>';
    document.querySelector("#cancel-edit-button").hidden = true;
    setFormMessage(listingForm, "");
    document.querySelector("#seller-input").value = profile?.username || "";
  }

  async function submitListing(event) {
    event.preventDefault();
    setFormMessage(listingForm, "");
    if (!backendReady) {
      ensureBackend();
      setFormMessage(listingForm, "Ortak ilan yayınlamak için önce Supabase bağlantısı kurulmalı.", true);
      return;
    }
    if (!ensureSignedIn()) return;
    if (!listingForm.reportValidity()) return;
    const data = new FormData(listingForm);
    const price = Number(data.get("price"));
    const rawImage = String(data.get("image")).trim();
    const imageUrl = validImageUrl(rawImage);
    if (rawImage && !imageUrl) {
      setFormMessage(listingForm, "Araç görseli bağlantısı https:// ile başlamalı.", true);
      return;
    }
    const listing = {
      seller: profile.username,
      title: String(data.get("title")).trim(),
      description: String(data.get("description")).trim(),
      price,
      image_url: imageUrl || null,
      owner_id: auth.user.id
    };
    if (!listing.title || !listing.description || !Number.isSafeInteger(price) || price < 1 || price > 999999999) {
      setFormMessage(listingForm, "Araç adı, açıklama ve 1–999.999.999 arası tam sayı fiyat gir.", true);
      return;
    }

    const submitButton = listingForm.querySelector(".submit-button");
    const wasEditing = Boolean(editingListingId);
    setBusy(listingForm, true, editingListingId ? "Kaydediliyor..." : "Yayınlanıyor...");
    try {
      const query = editingListingId ? `?id=eq.${encodeURIComponent(editingListingId)}` : "";
      const rows = await request(`rest/v1/listings${query}`, {
        method: editingListingId ? "PATCH" : "POST",
        body: listing,
        headers: { Prefer: "return=representation" }
      });
      if (!Array.isArray(rows) || !rows[0]) throw new Error("İlan kaydedilemedi veya artık sana ait değil.");
      setFormMessage(listingForm, editingListingId ? "İlanın güncellendi." : "İlanın herkesle paylaşıldı.");
      resetListingForm();
      await loadListings();
    } catch (error) {
      setFormMessage(listingForm, error.message, true);
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.innerHTML = wasEditing && editingListingId
          ? 'Değişiklikleri kaydet <span aria-hidden="true">↗</span>'
          : 'İlanı yayınla <span aria-hidden="true">↗</span>';
        delete submitButton.dataset.originalLabel;
      }
    }
  }

  async function deleteListing(id) {
    if (!ensureSignedIn() || !window.confirm("Bu ilanı silmek istediğine emin misin?")) return;
    try {
      await request(`rest/v1/listings?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
      await loadListings();
      setNotice("İlanın silindi.");
    } catch (error) {
      setNotice(`İlan silinemedi: ${error.message}`, true);
    }
  }

  async function openPublicProfile(userId, listingId, username) {
    if (!backendReady) {
      openAuth("signup");
      return;
    }
    try {
      const query = new URLSearchParams({ select: "id,username,bio", id: `eq.${userId}`, limit: "1" });
      const rows = await request(`rest/v1/profiles?${query}`);
      if (!Array.isArray(rows) || !rows[0]) throw new Error("Oyuncu profili bulunamadı.");
      const player = rows[0];
      profileMessageTarget = {
        userId: player.id,
        listingId,
        username: player.username || username,
        listingTitle: listings.find((item) => item.id === listingId)?.title || "CPM2 araç ilanı"
      };
      document.querySelector("#public-profile-title").textContent = player.username;
      document.querySelector("#public-profile-avatar").textContent = player.username.slice(0, 1).toLocaleUpperCase("tr-TR");
      document.querySelector("#public-profile-bio").textContent = player.bio || "Bu oyuncu henüz profil açıklaması eklememiş.";
      document.querySelector("#profile-message-button").hidden = player.id === auth?.user?.id;
      showDialog(publicProfileDialog);
    } catch (error) {
      setNotice(`Profil açılamadı: ${error.message}`, true);
    }
  }

  function inboxQuery() {
    return new URLSearchParams({
      select: "id,listing_id,sender_id,recipient_id,body,created_at,read_at,sender:profiles!messages_sender_id_fkey(username),recipient:profiles!messages_recipient_id_fkey(username),listing:listings!messages_listing_id_fkey(title)",
      or: `(sender_id.eq.${auth.user.id},recipient_id.eq.${auth.user.id})`,
      order: "created_at.desc",
      limit: "300"
    });
  }

  function otherParty(message) {
    const isSender = message.sender_id === auth.user.id;
    const joined = isSender ? message.recipient : message.sender;
    const player = Array.isArray(joined) ? joined[0] : joined;
    return {
      id: isSender ? message.recipient_id : message.sender_id,
      username: player?.username || "Oyuncu"
    };
  }

  async function loadInbox() {
    if (!auth?.user?.id || !backendReady) return;
    const rows = await request(`rest/v1/messages?${inboxQuery()}`);
    if (!Array.isArray(rows)) throw new Error("Mesaj kutusu okunamadı.");
    const grouped = new Map();
    let unread = 0;
    for (const message of rows) {
      const other = otherParty(message);
      const key = `${message.listing_id}:${other.id}`;
      if (message.recipient_id === auth.user.id && !message.read_at) unread += 1;
      if (!grouped.has(key)) {
        const listing = Array.isArray(message.listing) ? message.listing[0] : message.listing;
        grouped.set(key, {
          listingId: message.listing_id,
          listingTitle: listing?.title || "CPM2 ilanı",
          partnerId: other.id,
          partnerName: other.username,
          latest: message
        });
      }
    }
    unreadCount.hidden = unread === 0;
    unreadCount.textContent = unread > 99 ? "99+" : String(unread);
    const items = [...grouped.values()];
    const inbox = document.querySelector("#inbox-list");
    if (items.length === 0) {
      inbox.innerHTML = '<p class="chat-empty">Henüz mesajın yok. Bir ilandan satıcıya yazabilirsin.</p>';
      return;
    }
    inbox.innerHTML = items.map((item) => {
      const active = activeChat && activeChat.listingId === item.listingId && activeChat.partnerId === item.partnerId;
      const unreadThread = rows.filter((message) => message.listing_id === item.listingId
        && message.recipient_id === auth.user.id
        && message.sender_id === item.partnerId
        && !message.read_at).length;
      return `<button class="inbox-item ${active ? "active" : ""}" type="button"
        data-chat-listing="${escapeHtml(item.listingId)}" data-chat-user="${escapeHtml(item.partnerId)}"
        data-chat-name="${escapeHtml(item.partnerName)}" data-chat-title="${escapeHtml(item.listingTitle)}">
        <span class="inbox-item-top"><span>${escapeHtml(item.partnerName)}</span>${unreadThread ? `<span class="inbox-unread">${unreadThread} yeni</span>` : ""}</span>
        <span class="inbox-item-title">${escapeHtml(item.listingTitle)}</span>
        <span class="inbox-item-preview">${escapeHtml(item.latest.body)}</span>
      </button>`;
    }).join("");
  }

  async function markRead(rows) {
    const unreadIds = rows
      .filter((row) => row.recipient_id === auth.user.id && !row.read_at)
      .map((row) => row.id);
    if (unreadIds.length === 0) return;
    const query = new URLSearchParams({
      id: `in.(${unreadIds.join(",")})`,
      recipient_id: `eq.${auth.user.id}`,
      read_at: "is.null"
    });
    await request(`rest/v1/messages?${query}`, {
      method: "PATCH",
      body: { read_at: new Date().toISOString() },
      headers: { Prefer: "return=minimal" }
    });
  }

  async function loadConversation(conversation, scrollToBottom = false) {
    if (loadingConversation || !conversation || !auth?.user?.id) return;
    loadingConversation = true;
    try {
      const query = new URLSearchParams({
        select: "id,sender_id,recipient_id,body,created_at,read_at",
        listing_id: `eq.${conversation.listingId}`,
        or: `(and(sender_id.eq.${auth.user.id},recipient_id.eq.${conversation.partnerId}),and(sender_id.eq.${conversation.partnerId},recipient_id.eq.${auth.user.id}))`,
        order: "created_at.asc",
        limit: "200"
      });
      const rows = await request(`rest/v1/messages?${query}`);
      const header = document.querySelector("#conversation-header");
      header.innerHTML = `<span>${escapeHtml(conversation.partnerName)}</span><small>${escapeHtml(conversation.listingTitle)}</small>`;
      const output = document.querySelector("#conversation-messages");
      if (!Array.isArray(rows) || rows.length === 0) {
        output.innerHTML = '<p class="chat-empty">Sohbet başladı. İlk mesajı gönder.</p>';
      } else {
        output.innerHTML = rows.map((row) => `<article class="chat-message ${row.sender_id === auth.user.id ? "mine" : ""}" data-message-id="${escapeHtml(row.id)}">
          <div class="chat-message-body">${escapeHtml(row.body)}</div><time>${formatDate(row.created_at, true)}</time>
        </article>`).join("");
        const lastId = rows[rows.length - 1].id;
        if (scrollToBottom || output.lastElementChild?.dataset.messageId !== lastId) output.scrollTop = output.scrollHeight;
        await markRead(rows);
      }
      messageInput.disabled = false;
      messageSubmit.disabled = false;
      activeChat = conversation;
      await loadInbox();
    } catch (error) {
      document.querySelector("#conversation-messages").innerHTML = `<p class="chat-empty">${escapeHtml(error.message)}</p>`;
      console.error("Could not load conversation:", error);
    } finally {
      loadingConversation = false;
    }
  }

  async function openInbox(conversation = null) {
    if (!ensureBackend()) return;
    if (!ensureSignedIn()) return;
    showDialog(chatDialog);
    try {
      await loadInbox();
      if (conversation) await loadConversation(conversation, true);
    } catch (error) {
      document.querySelector("#inbox-list").innerHTML = `<p class="chat-empty">${escapeHtml(error.message)}</p>`;
      console.error("Could not load inbox:", error);
    }
  }

  async function beginConversation(listingId, partnerId, partnerName, listingTitle) {
    if (partnerId === auth?.user?.id) return;
    await openInbox({ listingId, partnerId, partnerName, listingTitle });
  }

  async function handleSendMessage(event) {
    event.preventDefault();
    if (!activeChat || !ensureSignedIn()) return;
    const body = String(messageInput.value).trim();
    if (!body) return;
    messageSubmit.disabled = true;
    try {
      await request("rest/v1/messages", {
        method: "POST",
        body: {
          listing_id: activeChat.listingId,
          sender_id: auth.user.id,
          recipient_id: activeChat.partnerId,
          body
        },
        headers: { Prefer: "return=minimal" }
      });
      messageInput.value = "";
      await loadConversation(activeChat, true);
    } catch (error) {
      setNotice(`Mesaj gönderilemedi: ${error.message}`, true);
    } finally {
      messageSubmit.disabled = !activeChat;
    }
  }

  async function restoreSessionFromEmailLink() {
    const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    if (hash.get("error_description")) {
      setNotice(decodeURIComponent(hash.get("error_description").replace(/\+/g, " ")), true);
    }
    if (!accessToken || !refreshToken) return;
    try {
      const user = await request("auth/v1/user", {
        headers: { Authorization: `Bearer ${accessToken}` },
        usePublicKey: true,
        skipRefresh: true
      });
      saveAuth({
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_at: Math.floor(Date.now() / 1000) + Number(hash.get("expires_in") || 3600),
        user
      });
      history.replaceState(null, "", `${location.pathname}${location.search}`);
    } catch (error) {
      setNotice(`E-posta doğrulaması tamamlanamadı: ${error.message}`, true);
    }
  }

  async function initialize() {
    if (!backendReady) {
      setNotice("Görsel demo: Aşağıdaki araçlar örnek ilandır. Kayıt, ortak ilan ve mesajlaşma bu sürümde etkin değil.");
      listings = localListings();
      updateAccountUi();
      return;
    }
    try {
      await restoreSessionFromEmailLink();
      if (auth?.expires_at && auth.expires_at * 1000 < Date.now() + 30000) await refreshAuth();
      if (auth?.access_token) {
        if (!auth.user?.id) auth.user = await request("auth/v1/user");
        await loadProfile();
      }
    } catch (error) {
      saveAuth(null);
      profile = null;
      setNotice(`Oturum açılamadı: ${error.message}. Tekrar giriş yap.`, true);
    }
    updateAccountUi();
    await loadListings();
  }

  searchInput.addEventListener("input", renderListings);
  sortSelect.addEventListener("change", renderListings);
  listingForm.addEventListener("submit", submitListing);
  loginForm.addEventListener("submit", handleLogin);
  signupForm.addEventListener("submit", handleSignup);
  profileForm.addEventListener("submit", handleProfileSave);
  messageForm.addEventListener("submit", handleSendMessage);

  document.querySelector("#form-login-button").addEventListener("click", () => openAuth("signup"));
  accountButton.addEventListener("click", () => {
    if (auth?.user?.id && profile) {
      document.querySelector("#profile-username").value = profile.username;
      document.querySelector("#profile-bio").value = profile.bio || "";
      showDialog(profileDialog);
    } else {
      openAuth("login");
    }
  });
  inboxButton.addEventListener("click", () => openInbox());
  mineToggle.addEventListener("click", () => {
    mineOnly = !mineOnly;
    mineToggle.classList.toggle("active", mineOnly);
    mineToggle.textContent = mineOnly ? "Tüm ilanlar" : "İlanlarım";
    renderListings();
  });
  document.querySelector("#cancel-edit-button").addEventListener("click", resetListingForm);
  document.querySelector("#signout-button").addEventListener("click", logout);
  document.querySelector("#profile-message-button").addEventListener("click", () => {
    if (!profileMessageTarget) return;
    publicProfileDialog.close();
    beginConversation(
      profileMessageTarget.listingId,
      profileMessageTarget.userId,
      profileMessageTarget.username,
      profileMessageTarget.listingTitle
    );
  });

  for (const button of document.querySelectorAll("[data-auth-tab]")) {
    button.addEventListener("click", () => setAuthTab(button.dataset.authTab));
  }
  for (const button of document.querySelectorAll("[data-close-dialog]")) {
    button.addEventListener("click", () => button.closest("dialog").close());
  }

  grid.addEventListener("click", (event) => {
    const profileButton = event.target.closest("[data-profile-id]");
    if (profileButton) {
      openPublicProfile(profileButton.dataset.profileId, profileButton.dataset.profileListing, profileButton.dataset.profileName);
      return;
    }
    const messageButton = event.target.closest("[data-message-listing]");
    if (messageButton) {
      if (!backendReady) {
        openAuth("signup");
        return;
      }
      if (!ensureSignedIn()) return;
      beginConversation(
        messageButton.dataset.messageListing,
        messageButton.dataset.messageOwner,
        messageButton.dataset.messageName,
        messageButton.dataset.messageTitle
      );
      return;
    }
    const editButton = event.target.closest("[data-edit-listing]");
    if (editButton) {
      const listing = listings.find((item) => item.id === editButton.dataset.editListing);
      if (listing) startEditing(listing);
      return;
    }
    const deleteButton = event.target.closest("[data-delete-listing]");
    if (deleteButton) deleteListing(deleteButton.dataset.deleteListing);
  });

  document.querySelector("#inbox-list").addEventListener("click", (event) => {
    const item = event.target.closest("[data-chat-listing]");
    if (!item) return;
    loadConversation({
      listingId: item.dataset.chatListing,
      partnerId: item.dataset.chatUser,
      partnerName: item.dataset.chatName,
      listingTitle: item.dataset.chatTitle
    }, true);
  });

  document.querySelectorAll(".app-dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  });

  setInterval(() => {
    if (!auth?.user?.id || !chatDialog.open || !backendReady) return;
    loadInbox().catch((error) => console.error("Could not refresh inbox:", error));
    if (activeChat) loadConversation(activeChat).catch((error) => console.error("Could not refresh chat:", error));
  }, 8000);

  initialize();
})();
