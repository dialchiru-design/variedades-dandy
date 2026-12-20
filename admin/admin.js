/**
 * Variedades Dandy · app de inventario
 * ---------------------------------------------------------------
 * Edita data/products.json directamente en GitHub (Contents API) con
 * un token fino (fine-grained PAT) que se guarda solo en este teléfono.
 * No hay servidor propio: los cambios quedan como commits en `main` y
 * GitHub Pages publica la tienda en 1–2 minutos.
 *
 * También funciona dentro de la APK de Android, que carga esta misma
 * página (https://variedadesdandy.shop/admin/) en un WebView.
 */
(() => {
  "use strict";

  /* ------------------------------ constantes ------------------------------ */

  const REPO = {
    owner: "dialchiru-design",
    repo: "variedades-dandy",
    branch: "main",
  };
  const API = `https://api.github.com/repos/${REPO.owner}/${REPO.repo}`;
  const TOKEN_KEY = "vd_admin_token";
  const CATALOG_PATH = "data/products.json";
  const IMAGES_DIR = "assets/images/products";

  const CATEGORIES = [
    { value: "ropa-dama", label: "Ropa para dama" },
    { value: "ropa-caballero", label: "Ropa para caballero" },
    { value: "ropa-ninos", label: "Ropa para niños" },
    { value: "ropa-interior", label: "Ropa interior" },
    { value: "medias", label: "Medias" },
    { value: "camisetas", label: "Camisetas" },
    { value: "sudaderas", label: "Sudaderas" },
    { value: "pantalonetas", label: "Pantalonetas" },
    { value: "hogar", label: "Artículos para el hogar" },
    { value: "plasticos", label: "Productos de plástico" },
    { value: "vasos", label: "Vasos y recipientes" },
    { value: "belleza", label: "Artículos de belleza" },
    { value: "mascotas", label: "Accesorios para mascotas" },
    { value: "materas-almohadas", label: "Materas y almohadas" },
    { value: "otros", label: "Otros productos" },
  ];
  const CATEGORY_LABELS = new Map(CATEGORIES.map((c) => [c.value, c.label]));

  const PLACEHOLDER_IMAGE =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="375"><rect width="300" height="375" fill="#f4efec"/><text x="150" y="192" font-family="Arial, sans-serif" font-size="18" fill="#8a7a7f" text-anchor="middle">Sin foto</text></svg>`,
    );

  const PHOTO_NOTE_DEFAULT =
    "La foto se optimiza automáticamente antes de subirla.";

  /* -------------------------------- estado -------------------------------- */

  const state = {
    token: "",
    products: [],
    sha: "",
    status: "idle", // idle | loading | ready | error
    error: "",
    query: "",
    category: "all",
    busy: false, // guardado rápido en curso (interruptor de la lista)
    saving: false, // guardado desde el formulario
    form: null,
    settingsOpen: false,
    confirm: null,
  };

  /* --------------------------------- DOM ---------------------------------- */

  const $ = (selector) => document.querySelector(selector);
  const el = {
    tokenScreen: $("#screen-token"),
    tokenBack: $("#token-back"),
    tokenForm: $("#token-form"),
    tokenInput: $("#token-input"),
    tokenError: $("#token-error"),
    tokenSubmit: $("#token-submit"),

    mainScreen: $("#screen-main"),
    netBanner: $("#net-banner"),
    btnRefresh: $("#btn-refresh"),
    btnSettings: $("#btn-settings"),
    searchInput: $("#search-input"),
    btnNew: $("#btn-new"),
    chips: $("#category-chips"),
    summary: $("#summary"),
    listStatus: $("#list-status"),
    list: $("#product-list"),

    formScreen: $("#screen-form"),
    formTitle: $("#form-title"),
    formCancel: $("#form-cancel"),
    productForm: $("#product-form"),
    formSave: $("#form-save"),
    formDelete: $("#form-delete"),
    formError: $("#form-error"),

    photoPreview: $("#photo-preview"),
    photoImg: $("#photo-img"),
    photoEmpty: $("#photo-empty"),
    photoPick: $("#photo-pick"),
    photoClear: $("#photo-clear"),
    photoInput: $("#photo-input"),
    photoNote: $("#photo-note"),

    fieldName: $("#field-name"),
    fieldDescription: $("#field-description"),
    fieldPrice: $("#field-price"),
    fieldCategory: $("#field-category"),
    fieldAvailable: $("#field-available"),

    variantsList: $("#variants-list"),
    variantAdd: $("#variant-add"),

    settingsSheet: $("#sheet-settings"),
    settingsClose: $("#settings-close"),
    settingsAccount: $("#settings-account"),
    settingsRepo: $("#settings-repo"),
    btnTest: $("#btn-test"),
    btnChangeToken: $("#btn-change-token"),
    btnLogout: $("#btn-logout"),

    confirmBackdrop: $("#confirm-backdrop"),
    confirmTitle: $("#confirm-title"),
    confirmText: $("#confirm-text"),
    confirmOk: $("#confirm-ok"),
    confirmCancel: $("#confirm-cancel"),

    toast: $("#toast"),
  };

  let toastTimer = 0;

  /* ------------------------------- utilidades ------------------------------ */

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function money(amount) {
    const value = Number(amount);
    const safe = Number.isFinite(value) ? value : 0;
    return new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })
      .format(safe)
      .replace(/[\u00a0\u202f]/g, " ");
  }

  function categoryLabel(value) {
    return CATEGORY_LABELS.get(value) || value || "Otros";
  }

  function isAvailable(product) {
    return Boolean(product) && product.available !== false;
  }

  function productVariants(product) {
    return product && Array.isArray(product.variants) ? product.variants : [];
  }

  function slugify(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/-+$/g, "");
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function toast(message, duration = 3200) {
    if (!el.toast) return;
    el.toast.textContent = message;
    el.toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      el.toast.classList.remove("is-visible");
    }, duration);
  }

  function readToken() {
    try {
      return window.localStorage.getItem(TOKEN_KEY) || "";
    } catch (error) {
      return "";
    }
  }

  function saveToken(token) {
    try {
      window.localStorage.setItem(TOKEN_KEY, token);
    } catch (error) {
      console.warn("No se pudo guardar el token:", error);
    }
  }

  function clearToken() {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
    } catch (error) {
      console.warn("No se pudo borrar el token:", error);
    }
  }

  function toBase64Utf8(text) {
    const bytes = new TextEncoder().encode(String(text));
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function fromBase64Utf8(base64) {
    const clean = String(base64 || "").replace(/\s+/g, "");
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const index = result.indexOf(",");
        resolve(index >= 0 ? result.slice(index + 1) : result);
      };
      reader.onerror = () =>
        reject(new Error("No se pudo leer la foto. Inténtalo de nuevo."));
      reader.readAsDataURL(blob);
    });
  }

  /* ------------------------------- GitHub API ------------------------------ */

  function apiError(status, data) {
    const error = new Error(
      (data && data.message) || `Error de GitHub (${status})`,
    );
    error.status = status;
    return error;
  }

  function authHeaders(token) {
    return {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      Authorization: `Bearer ${token}`,
    };
  }

  async function gh(path, { method = "GET", body } = {}) {
    let response;
    try {
      response = await fetch(`${API}${path}`, {
        method,
        cache: "no-store",
        headers: {
          ...authHeaders(state.token),
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (networkError) {
      throw new TypeError("network");
    }

    let data = null;
    try {
      data = await response.json();
    } catch (parseError) {
      data = null;
    }
    if (!response.ok) throw apiError(response.status, data);
    return data;
  }

  function friendlyError(error) {
    if (error && error.userMessage) return error.userMessage;
    const status = error && error.status;
    if (status === 401)
      return "El código de acceso no es válido o venció. Ve a ⚙ Configuración para cambiarlo.";
    if (status === 403)
      return "GitHub bloqueó la solicitud temporalmente. Espera unos minutos e inténtalo de nuevo.";
    if (status === 404)
      return "No se encontró el catálogo de la tienda. Revisa el código de acceso en ⚙ Configuración.";
    if (status === 409)
      return "Alguien más cambió el catálogo al mismo tiempo. Inténtalo de nuevo.";
    if (status === 422)
      return "GitHub rechazó el cambio. Inténtalo de nuevo en unos segundos.";
    if (status >= 500)
      return "GitHub tiene un problema momentáneo. Inténtalo de nuevo en unos minutos.";
    if (error instanceof TypeError)
      return "Sin conexión. Revisa tu internet e inténtalo de nuevo.";
    return (error && error.message) || "Ocurrió un error inesperado.";
  }

  /** Comprueba que el token sirva y que pueda escribir en el repositorio. */
  async function validateToken(token) {
    let response;
    try {
      response = await fetch(API, {
        cache: "no-store",
        headers: authHeaders(token),
      });
    } catch (networkError) {
      throw new Error(
        "Sin conexión a internet. Revisa tu conexión e inténtalo de nuevo.",
      );
    }

    if (response.status === 401) {
      const error = apiError(401);
      error.userMessage =
        "El código no es válido o ya venció. Copia uno nuevo de GitHub e inténtalo otra vez.";
      throw error;
    }
    if (response.status === 404) {
      const error = apiError(404);
      error.userMessage =
        "El código no tiene acceso al repositorio de la tienda. Revisa que hayas marcado «variedades-dandy» al crearlo.";
      throw error;
    }
    if (response.status === 403) {
      const error = apiError(403);
      error.userMessage =
        "GitHub bloqueó la solicitud temporalmente. Espera unos minutos e inténtalo de nuevo.";
      throw error;
    }
    if (!response.ok) throw apiError(response.status);

    const data = await response.json().catch(() => ({}));
    if (data && data.permissions && data.permissions.push === false) {
      const error = new Error("read-only");
      error.userMessage =
        "El código es de solo lectura. Créalo de nuevo con el permiso «Contents: Read and write».";
      throw error;
    }
    return data;
  }

  async function fetchCatalog() {
    const data = await gh(
      `/contents/${CATALOG_PATH}?ref=${encodeURIComponent(REPO.branch)}&t=${Date.now()}`,
    );
    if (!data || typeof data.content !== "string") {
      throw new Error("El archivo del catálogo no tiene el formato esperado.");
    }
    let parsed;
    try {
      parsed = JSON.parse(fromBase64Utf8(data.content));
    } catch (parseError) {
      throw new Error(
        "El catálogo de la tienda está dañado (no es un JSON válido).",
      );
    }
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && Array.isArray(parsed.products)
        ? parsed.products
        : null;
    if (!list) {
      throw new Error("El catálogo de la tienda no tiene el formato esperado.");
    }
    return {
      products: list.filter((item) => item && typeof item === "object"),
      sha: data.sha || "",
    };
  }

  /**
   * Aplica un cambio al catálogo y lo guarda como commit.
   * `mutator(products)` recibe una copia y devuelve la lista nueva.
   * Si GitHub responde 409 (otro guardado en paralelo), reintenta una vez
   * con la versión más reciente.
   */
  async function commit(mutator, message) {
    let attempt = 0;
    for (;;) {
      let products = state.products;
      let sha = state.sha;
      if (attempt > 0 || !sha) {
        const catalog = await fetchCatalog();
        products = catalog.products;
        sha = catalog.sha;
      }

      const next = mutator(clone(products));
      const content = `${JSON.stringify(next, null, 2)}\n`;

      try {
        const data = await gh(`/contents/${CATALOG_PATH}`, {
          method: "PUT",
          body: {
            message,
            content: toBase64Utf8(content),
            sha,
            branch: REPO.branch,
          },
        });
        state.products = next;
        state.sha = data && data.content ? data.content.sha : "";
        state.status = "ready";
        state.error = "";
        return next;
      } catch (error) {
        if (error && error.status === 409 && attempt === 0) {
          attempt += 1;
          continue;
        }
        throw error;
      }
    }
  }

  /* --------------------------- pantallas y hojas -------------------------- */

  function showToken({ message = "", prefill = "", canGoBack = false } = {}) {
    state.status = "idle";
    state.form = null;
    state.settingsOpen = false;
    el.mainScreen.hidden = true;
    el.formScreen.hidden = true;
    el.settingsSheet.hidden = true;
    el.tokenScreen.hidden = false;
    el.tokenBack.hidden = !canGoBack;
    el.tokenError.hidden = !message;
    el.tokenError.textContent = message;
    el.tokenInput.value = prefill;
    el.tokenSubmit.disabled = false;
    el.tokenSubmit.textContent = "Conectar";
    document.body.classList.remove("no-scroll");
  }

  function showMain() {
    el.tokenScreen.hidden = true;
    el.formScreen.hidden = true;
    el.settingsSheet.hidden = true;
    el.mainScreen.hidden = false;
    state.settingsOpen = false;
    document.body.classList.remove("no-scroll");
    updateNetBanner();
  }

  function handleAuthLost() {
    state.token = "";
    state.products = [];
    state.sha = "";
    clearToken();
    showToken({
      message:
        "Tu código de acceso venció o ya no es válido. Pega uno nuevo para continuar.",
    });
  }

  function updateNetBanner() {
    if (el.netBanner) el.netBanner.hidden = navigator.onLine !== false;
  }

  /* -------------------------------- lista ---------------------------------- */

  function filteredProducts() {
    const needle = state.query.trim().toLowerCase();
    const result = [];
    state.products.forEach((product, index) => {
      if (state.category !== "all" && product.category !== state.category) {
        return;
      }
      if (needle) {
        const haystack = `${product.name || ""} ${product.description || ""}`
          .toLowerCase();
        if (!haystack.includes(needle)) return;
      }
      result.push({ product, index });
    });
    return result;
  }

  function renderChips() {
    if (state.status !== "ready") {
      el.chips.hidden = true;
      el.chips.innerHTML = "";
      return;
    }
    const used = new Set(state.products.map((p) => p.category).filter(Boolean));
    const options = [{ value: "all", label: "Todos" }];
    for (const category of CATEGORIES) {
      if (used.has(category.value)) options.push(category);
    }
    for (const value of used) {
      if (!CATEGORY_LABELS.has(value)) options.push({ value, label: value });
    }
    if (
      state.category !== "all" &&
      !options.some((option) => option.value === state.category)
    ) {
      state.category = "all";
    }

    el.chips.hidden = options.length <= 2;
    el.chips.innerHTML = options
      .map(
        (option) => `
        <button class="chip${state.category === option.value ? " is-active" : ""}" type="button"
          data-category="${escapeHtml(option.value)}" aria-pressed="${state.category === option.value}">
          ${escapeHtml(option.label)}
        </button>`,
      )
      .join("");
  }

  function productCard(product, index) {
    const available = isAvailable(product);
    const variantsCount = productVariants(product).length;
    const image = typeof product.image === "string" && product.image ? product.image : PLACEHOLDER_IMAGE;
    const name = String(product.name || "Sin nombre");

    return `
      <li class="p-card${available ? "" : " is-out"}">
        <button class="p-open" type="button" data-edit="${index}" aria-label="Editar ${escapeHtml(name)}">
          <span class="p-thumb"><img src="${escapeHtml(image)}" alt="" loading="lazy" decoding="async"></span>
          <span class="p-info">
            <span class="p-name">${escapeHtml(name)}</span>
            <span class="p-meta">${escapeHtml(categoryLabel(product.category))} · ${escapeHtml(money(product.price))}</span>
            <span class="p-tags">
              ${available ? '<span class="tag tag-ok">En venta</span>' : '<span class="tag tag-out">Agotado</span>'}
              ${variantsCount ? `<span class="tag">${variantsCount} ${variantsCount === 1 ? "opción" : "opciones"}</span>` : ""}
              ${product.image ? "" : '<span class="tag tag-warn">Sin foto</span>'}
            </span>
          </span>
        </button>
        <button class="switch" type="button" role="switch" aria-checked="${available}"
          aria-label="${available ? "Disponible" : "Agotado"}: ${escapeHtml(name)}. Cambiar disponibilidad"
          data-toggle="${index}" ${state.busy ? "disabled" : ""}>
          <span class="switch-dot"></span>
        </button>
      </li>`;
  }

  function renderList() {
    renderChips();
    const total = state.products.length;
    const out = state.products.filter((p) => !isAvailable(p)).length;

    el.summary.textContent =
      state.status === "ready" && total > 0
        ? `${total} ${total === 1 ? "producto" : "productos"}${
            out
              ? ` · ${out} agotado${out === 1 ? "" : "s"}`
              : ""
          }`
        : "";

    if (state.status === "idle" || state.status === "loading") {
      el.list.hidden = true;
      el.listStatus.hidden = false;
      el.listStatus.innerHTML = `<div class="state-box"><p>Cargando productos…</p></div>`;
      return;
    }

    if (state.status === "error") {
      el.list.hidden = true;
      el.listStatus.hidden = false;
      el.listStatus.innerHTML = `
        <div class="state-box is-error">
          <p>No se pudo cargar el inventario.</p>
          <p>${escapeHtml(state.error)}</p>
          <button class="btn btn-primary" type="button" data-action="retry">Reintentar</button>
        </div>`;
      return;
    }

    if (total === 0) {
      el.list.hidden = true;
      el.listStatus.hidden = false;
      el.listStatus.innerHTML = `
        <div class="state-box">
          <p>Aún no hay productos publicados.</p>
          <p>Toca «Nuevo» para agregar el primero.</p>
        </div>`;
      return;
    }

    const items = filteredProducts();
    if (items.length === 0) {
      el.list.hidden = true;
      el.listStatus.hidden = false;
      el.listStatus.innerHTML = `<div class="state-box"><p>No hay productos que coincidan con la búsqueda.</p></div>`;
      return;
    }

    el.listStatus.hidden = true;
    el.list.hidden = false;
    el.list.innerHTML = items
      .map(({ product, index }) => productCard(product, index))
      .join("");
  }

  async function loadProducts({ spin = true } = {}) {
    if (state.status !== "ready" || state.products.length === 0) {
      state.status = "loading";
      renderList();
    }
    if (spin) el.btnRefresh.classList.add("is-spinning");
    try {
      const { products, sha } = await fetchCatalog();
      state.products = products;
      state.sha = sha;
      state.status = "ready";
      state.error = "";
      renderList();
    } catch (error) {
      console.error(error);
      if (error && error.status === 401) {
        handleAuthLost();
        return;
      }
      state.error = friendlyError(error);
      if (state.products.length === 0) {
        state.status = "error";
        renderList();
      } else {
        renderList();
        toast(state.error, 5000);
      }
    } finally {
      el.btnRefresh.classList.remove("is-spinning");
    }
  }

  async function toggleAvailable(index) {
    if (state.busy) return;
    const product = state.products[index];
    if (!product) return;

    const nextValue = !isAvailable(product);
    const previous = state.products;
    state.busy = true;
    state.products = state.products.map((p, i) =>
      i === index ? { ...p, available: nextValue } : p,
    );
    renderList();

    try {
      await commit((products) => {
        const target = products.find((p) => p.name === product.name);
        if (target) target.available = nextValue;
        return products;
      }, `Tienda: «${product.name}» ${nextValue ? "disponible" : "agotado"}`);
      toast(
        nextValue
          ? `«${product.name}» está en venta.`
          : `«${product.name}» se marcó como agotado.`,
        3500,
      );
    } catch (error) {
      console.error(error);
      state.products = previous;
      toast(friendlyError(error), 6000);
    } finally {
      state.busy = false;
      renderList();
    }
  }

  /* ------------------------------ formulario ------------------------------- */

  function setSwitch(button, checked) {
    button.setAttribute("aria-checked", checked ? "true" : "false");
  }

  function switchValue(button) {
    return button.getAttribute("aria-checked") === "true";
  }

  function showFormError(message) {
    el.formError.textContent = message;
    el.formError.hidden = false;
    if (typeof el.formError.scrollIntoView === "function") {
      el.formError.scrollIntoView({ block: "nearest" });
    }
  }

  function hideFormError() {
    el.formError.hidden = true;
    el.formError.textContent = "";
  }

  function markDirty() {
    if (state.form && !state.saving) state.form.dirty = true;
  }

  function variantRow(variant, index) {
    const price =
      variant.price !== "" && variant.price != null
        ? `value="${escapeHtml(variant.price)}"`
        : "";
    return `
      <div class="variant-card" data-variant-index="${index}">
        <div class="variant-top">
          <span class="variant-num">Opción ${index + 1}</span>
          <button type="button" class="variant-remove" data-variant-remove="${index}">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12M10 11v5M14 11v5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            Quitar
          </button>
        </div>
        <div class="f-row">
          <label class="f-field">
            <span class="f-label">Talla</span>
            <input class="f-input" data-v="size" type="text" autocomplete="off" placeholder="Ej.: M" value="${escapeHtml(variant.size)}">
          </label>
          <label class="f-field">
            <span class="f-label">Color</span>
            <input class="f-input" data-v="color" type="text" autocomplete="off" placeholder="Ej.: Negro" value="${escapeHtml(variant.color)}">
          </label>
        </div>
        <div class="variant-bottom">
          <label class="f-field">
            <span class="f-label">Precio (opcional)</span>
            <input class="f-input" data-v="price" type="number" inputmode="numeric" min="0" step="100" placeholder="Igual al principal" ${price}>
          </label>
          <div class="variant-avail">
            <span class="f-label">Disponible</span>
            <button type="button" class="switch switch-sm" role="switch" data-v="available"
              aria-checked="${variant.available ? "true" : "false"}" aria-label="Opción disponible">
              <span class="switch-dot"></span>
            </button>
          </div>
        </div>
      </div>`;
  }

  function renderVariants() {
    if (!state.form) return;
    el.variantsList.innerHTML = state.form.variants
      .map((variant, index) => variantRow(variant, index))
      .join("");
  }

  function syncVariantsFromDom() {
    if (!state.form) return;
    const rows = Array.from(
      el.variantsList.querySelectorAll(".variant-card"),
    );
    state.form.variants = rows.map((row) => ({
      size: row.querySelector('[data-v="size"]').value.trim(),
      color: row.querySelector('[data-v="color"]').value.trim(),
      price: row.querySelector('[data-v="price"]').value.trim(),
      available:
        row.querySelector('[data-v="available"]').getAttribute("aria-checked") ===
        "true",
    }));
  }

  function addVariant() {
    if (!state.form || state.saving) return;
    syncVariantsFromDom();
    state.form.variants.push({
      size: "",
      color: "",
      price: "",
      available: true,
    });
    state.form.dirty = true;
    renderVariants();
    const cards = el.variantsList.querySelectorAll(".variant-card");
    const last = cards[cards.length - 1];
    if (last) {
      if (typeof last.scrollIntoView === "function") {
        last.scrollIntoView({ block: "center", behavior: "smooth" });
      }
      const input = last.querySelector('[data-v="size"]');
      if (input) input.focus();
    }
  }

  function renderFormPhoto() {
    const form = state.form;
    if (!form) return;

    const showRemove = form.photoAction === "remove";
    const hasPhoto =
      !showRemove && Boolean(form.previewUrl || form.image);

    if (form.previewUrl) {
      el.photoImg.src = form.previewUrl;
    } else if (hasPhoto) {
      el.photoImg.src = form.image.startsWith("/")
        ? form.image
        : `/${form.image}`;
    } else {
      el.photoImg.removeAttribute("src");
    }

    el.photoImg.hidden = !hasPhoto;
    el.photoEmpty.hidden = hasPhoto;
    el.photoClear.hidden = !hasPhoto;
    el.photoPick.textContent = hasPhoto ? "Cambiar foto" : "Elegir foto";
  }

  function openForm(product, index) {
    const editing = Boolean(product);
    const variants = productVariants(product).map((variant) => ({
      size: variant && variant.size ? String(variant.size) : "",
      color: variant && variant.color ? String(variant.color) : "",
      price:
        variant && Number(variant.price) > 0
          ? Math.round(Number(variant.price))
          : "",
      available: !variant || variant.available !== false,
    }));

    state.form = {
      isNew: !editing,
      originalName: editing ? String(product.name || "") : "",
      originalIndex: editing ? index : -1,
      image: editing && product.image ? String(product.image) : "",
      photoAction: null,
      photoBlob: null,
      previewUrl: "",
      variants,
      dirty: false,
    };

    el.formTitle.textContent = editing ? "Editar producto" : "Nuevo producto";
    el.formSave.textContent = editing ? "Guardar cambios" : "Agregar a la tienda";
    el.formSave.disabled = false;
    el.formCancel.disabled = false;
    el.formDelete.disabled = false;
    el.formDelete.hidden = !editing;
    el.formDelete.textContent = "Eliminar producto";
    hideFormError();

    // Categorías fijas + la del producto si es una categoría antigua.
    const currentCategory = editing ? String(product.category || "") : "";
    const options = CATEGORIES.slice();
    if (currentCategory && !CATEGORY_LABELS.has(currentCategory)) {
      options.push({ value: currentCategory, label: currentCategory });
    }
    el.fieldCategory.innerHTML = options
      .map(
        (category) =>
          `<option value="${escapeHtml(category.value)}">${escapeHtml(category.label)}</option>`,
      )
      .join("");
    el.fieldCategory.value =
      currentCategory && options.some((c) => c.value === currentCategory)
        ? currentCategory
        : options[0].value;

    el.fieldName.value = editing ? String(product.name || "") : "";
    el.fieldDescription.value =
      editing && typeof product.description === "string"
        ? product.description
        : "";
    el.fieldPrice.value =
      editing && Number(product.price) > 0
        ? String(Math.round(Number(product.price)))
        : "";
    setSwitch(el.fieldAvailable, !editing || isAvailable(product));

    el.photoNote.textContent = PHOTO_NOTE_DEFAULT;
    el.photoInput.value = "";
    el.photoInput.disabled = false;

    renderFormPhoto();
    renderVariants();

    el.formScreen.hidden = false;
    el.formScreen.setAttribute("aria-hidden", "false");
    document.body.classList.add("no-scroll");
    el.productForm.scrollTop = 0;
  }

  function closeForm() {
    if (!state.form) return;
    if (state.form.previewUrl) {
      try {
        URL.revokeObjectURL(state.form.previewUrl);
      } catch (error) {
        /* nada */
      }
    }
    state.form = null;
    state.saving = false;
    el.formScreen.hidden = true;
    el.formScreen.setAttribute("aria-hidden", "true");
    el.photoInput.value = "";
    if (!state.settingsOpen) document.body.classList.remove("no-scroll");
  }

  function requestCloseForm() {
    if (!state.form || state.saving) return;
    if (!state.form.dirty) {
      closeForm();
      return;
    }
    confirmDialog({
      title: "¿Descartar cambios?",
      text: "Lo que escribiste no se guardará.",
      okLabel: "Descartar",
      cancelLabel: "Seguir editando",
      danger: true,
    }).then((ok) => {
      if (ok) closeForm();
    });
  }

  /* --------------------------------- foto ---------------------------------- */

  function loadImageElement(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () =>
        reject(new Error("No se pudo leer la foto. Prueba con otra imagen."));
      img.src = src;
    });
  }

  /** Reduce la foto a 1280 px como máximo y la convierte a JPG (~82 %). */
  async function compressImage(file) {
    if (!file || !/^image\//i.test(file.type || "")) {
      throw new Error("Elige una foto (JPG, PNG o similar).");
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImageElement(url);
      const width0 = img.naturalWidth || img.width;
      const height0 = img.naturalHeight || img.height;
      if (!width0 || !height0) {
        throw new Error("No se pudo leer la foto. Prueba con otra imagen.");
      }
      const maxSide = 1280;
      const scale = Math.min(1, maxSide / Math.max(width0, height0));
      const width = Math.max(1, Math.round(width0 * scale));
      const height = Math.max(1, Math.round(height0 * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Este teléfono no pudo procesar la foto.");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.82),
      );
      if (!blob) {
        throw new Error("No se pudo procesar la foto. Prueba con otra imagen.");
      }
      return blob;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function onPhotoChosen(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file || !state.form) return;

    el.photoNote.textContent = "Optimizando foto…";
    try {
      const blob = await compressImage(file);
      if (!state.form) return;
      if (state.form.previewUrl) URL.revokeObjectURL(state.form.previewUrl);
      state.form.photoBlob = blob;
      state.form.photoAction = "new";
      state.form.previewUrl = URL.createObjectURL(blob);
      state.form.dirty = true;
      renderFormPhoto();
      const kb = Math.max(1, Math.round(blob.size / 1024));
      el.photoNote.textContent = `Foto lista (${kb} KB). Se subirá al guardar.`;
    } catch (error) {
      el.photoNote.textContent = PHOTO_NOTE_DEFAULT;
      toast(error.message || "No se pudo procesar la foto.", 5000);
    }
  }

  function clearPhoto() {
    const form = state.form;
    if (!form || state.saving) return;
    if (form.previewUrl) {
      URL.revokeObjectURL(form.previewUrl);
      form.previewUrl = "";
    }
    form.photoBlob = null;
    form.photoAction = "remove";
    form.dirty = true;
    el.photoNote.textContent = PHOTO_NOTE_DEFAULT;
    renderFormPhoto();
  }

  async function uploadImage(blob, productName) {
    const slug = slugify(productName) || "producto";
    const base64 = await blobToBase64(blob);
    let name = `${slug}-${Date.now().toString(36)}.jpg`;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await gh(`/contents/${IMAGES_DIR}/${name}`, {
          method: "PUT",
          body: {
            message: `Foto: ${productName}`.slice(0, 72),
            content: base64,
            branch: REPO.branch,
          },
        });
        return `/${IMAGES_DIR}/${name}`;
      } catch (error) {
        if (error && error.status === 422 && attempt === 0) {
          name = `${slug}-${Date.now().toString(36)}${Math.floor(
            Math.random() * 90 + 10,
          )}.jpg`;
          continue;
        }
        throw error;
      }
    }
    throw new Error("No se pudo subir la foto.");
  }

  /* -------------------------- guardar / eliminar --------------------------- */

  async function saveProduct(event) {
    if (event) event.preventDefault();
    if (state.saving || !state.form) return;

    const form = state.form;
    const name = el.fieldName.value.trim().replace(/\s+/g, " ");
    const description = el.fieldDescription.value.trim();
    const priceRaw = el.fieldPrice.value.trim();
    const price = Math.round(Number(priceRaw));
    const category = el.fieldCategory.value;
    const available = switchValue(el.fieldAvailable);

    const problems = [];
    if (!name) problems.push("Escribe el nombre del producto.");
    if (name.length > 120)
      problems.push("El nombre es demasiado largo (máximo 120 caracteres).");
    if (!priceRaw || !Number.isFinite(price) || price <= 0)
      problems.push("Escribe un precio mayor que 0.");
    if (!category) problems.push("Elige una categoría.");

    syncVariantsFromDom();
    const variants = [];
    for (const variant of form.variants) {
      if (!variant.size && !variant.color) continue;
      let variantPrice = price;
      if (variant.price !== "") {
        variantPrice = Math.round(Number(variant.price));
        if (!Number.isFinite(variantPrice) || variantPrice <= 0) {
          problems.push(
            "Revisa el precio de las opciones: debe ser mayor que 0.",
          );
          break;
        }
      }
      variants.push({
        size: variant.size,
        color: variant.color,
        price: variantPrice,
        available: variant.available,
      });
    }

    const duplicate = state.products.some((product, index) => {
      const isSameProduct =
        !form.isNew && index === form.originalIndex && product.name === form.originalName;
      if (isSameProduct) return false;
      return (
        String(product.name || "").trim().toLowerCase() === name.toLowerCase()
      );
    });
    if (name && duplicate) {
      problems.push(
        "Ya existe un producto con ese nombre. Usa un nombre diferente.",
      );
    }

    if (problems.length) {
      showFormError(problems[0]);
      return;
    }

    hideFormError();
    state.saving = true;
    el.formSave.disabled = true;
    el.formDelete.disabled = true;
    el.formCancel.disabled = true;
    el.formSave.textContent = "Guardando…";

    try {
      let image = form.photoAction === "remove" ? "" : form.image;
      if (form.photoAction === "new" && form.photoBlob) {
        el.formSave.textContent = "Subiendo foto…";
        image = await uploadImage(form.photoBlob, name);
        // Si el guardado falla después, no volver a subir la misma foto.
        form.image = image;
        form.photoAction = null;
        form.photoBlob = null;
        if (form.previewUrl) {
          URL.revokeObjectURL(form.previewUrl);
          form.previewUrl = "";
        }
      }

      el.formSave.textContent = "Guardando…";
      const product = { name, description, price, category, available, image };
      if (variants.length) product.variants = variants;

      const isNew = form.isNew;
      const originalName = form.originalName;

      await commit((products) => {
        let index = -1;
        if (!isNew) {
          index = products.findIndex((p) => p.name === originalName);
        }
        if (index >= 0) products[index] = product;
        else products.push(product);
        return products;
      }, isNew ? `Tienda: nuevo producto «${name}»` : `Tienda: actualizar «${name}»`);

      state.saving = false;
      closeForm();
      renderList();
      toast(
        isNew
          ? "Producto agregado. La tienda se actualiza en 1–2 minutos."
          : "Cambios guardados. La tienda se actualiza en 1–2 minutos.",
        4500,
      );
    } catch (error) {
      console.error(error);
      state.saving = false;
      if (state.form) {
        el.formSave.disabled = false;
        el.formDelete.disabled = false;
        el.formCancel.disabled = false;
        el.formSave.textContent = state.form.isNew
          ? "Agregar a la tienda"
          : "Guardar cambios";
      }
      const message = friendlyError(error);
      showFormError(message);
      toast(message, 5000);
    }
  }

  async function deleteProduct() {
    const form = state.form;
    if (!form || form.isNew || state.saving) return;
    const name = form.originalName;

    const ok = await confirmDialog({
      title: `¿Eliminar «${name}»?`,
      text: "Se quitará de la tienda y de los carritos de los clientes. Esta acción no se puede deshacer.",
      okLabel: "Eliminar",
      cancelLabel: "Cancelar",
      danger: true,
    });
    if (!ok || !state.form) return;

    state.saving = true;
    el.formSave.disabled = true;
    el.formDelete.disabled = true;
    el.formCancel.disabled = true;
    el.formDelete.textContent = "Eliminando…";

    try {
      await commit(
        (products) => products.filter((p) => p.name !== name),
        `Tienda: eliminar «${name}»`,
      );
      state.saving = false;
      closeForm();
      renderList();
      toast(`«${name}» se eliminó de la tienda.`, 4500);
    } catch (error) {
      console.error(error);
      state.saving = false;
      el.formSave.disabled = false;
      el.formDelete.disabled = false;
      el.formCancel.disabled = false;
      el.formDelete.textContent = "Eliminar producto";
      const message = friendlyError(error);
      showFormError(message);
      toast(message, 5000);
    }
  }

  /* ------------------------------ configuración ---------------------------- */

  function openSettings() {
    state.settingsOpen = true;
    const token = state.token || "";
    const tail = token ? token.slice(-4) : "----";
    el.settingsAccount.textContent = `Código de acceso terminado en ••••${tail}`;
    el.settingsRepo.textContent = `Repositorio: ${REPO.owner}/${REPO.repo}`;
    el.settingsSheet.hidden = false;
    el.settingsSheet.setAttribute("aria-hidden", "false");
    document.body.classList.add("no-scroll");
  }

  function closeSettings() {
    state.settingsOpen = false;
    el.settingsSheet.hidden = true;
    el.settingsSheet.setAttribute("aria-hidden", "true");
    if (!state.form) document.body.classList.remove("no-scroll");
  }

  async function testConnection() {
    if (!state.token) return;
    el.btnTest.disabled = true;
    el.btnTest.textContent = "Probando…";
    try {
      await validateToken(state.token);
      toast("Conexión correcta ✓", 3000);
    } catch (error) {
      toast(friendlyError(error), 6000);
    } finally {
      el.btnTest.disabled = false;
      el.btnTest.textContent = "Probar conexión";
    }
  }

  async function logout() {
    const ok = await confirmDialog({
      title: "¿Cerrar sesión?",
      text: "Se borrará el código de acceso de este teléfono. Para volver a editar el inventario tendrás que pegarlo otra vez.",
      okLabel: "Cerrar sesión",
      cancelLabel: "Cancelar",
      danger: true,
    });
    if (!ok) return;

    clearToken();
    state.token = "";
    state.products = [];
    state.sha = "";
    state.status = "idle";
    state.query = "";
    state.category = "all";
    el.searchInput.value = "";
    closeSettings();
    showToken();
  }

  /* -------------------------------- acceso --------------------------------- */

  function setTokenError(message) {
    el.tokenError.hidden = !message;
    el.tokenError.textContent = message;
  }

  async function onTokenSubmit(event) {
    event.preventDefault();
    const token = el.tokenInput.value.trim().replace(/\s+/g, "");

    if (!token) {
      setTokenError("Pega el código de acceso que copiaste de GitHub.");
      return;
    }
    if (!/^(github_pat_|ghp_)/.test(token)) {
      setTokenError(
        "Ese no parece ser el código correcto: debe empezar por github_pat_.",
      );
      return;
    }

    setTokenError("");
    el.tokenSubmit.disabled = true;
    el.tokenSubmit.textContent = "Conectando…";

    const previous = state.token;
    state.token = token;
    try {
      await validateToken(token);
      saveToken(token);
      el.tokenSubmit.disabled = false;
      el.tokenSubmit.textContent = "Conectar";
      showMain();
      await loadProducts();
    } catch (error) {
      console.error(error);
      state.token = previous || "";
      el.tokenSubmit.disabled = false;
      el.tokenSubmit.textContent = "Conectar";
      setTokenError(friendlyError(error));
    }
  }

  /* -------------------------------- diálogos ------------------------------- */

  function confirmDialog({
    title,
    text,
    okLabel = "Aceptar",
    cancelLabel = "Cancelar",
    danger = false,
  }) {
    return new Promise((resolve) => {
      const previous = state.confirm;
      state.confirm = resolve;
      if (previous) previous(false);

      el.confirmTitle.textContent = title;
      el.confirmText.textContent = text;
      el.confirmOk.textContent = okLabel;
      el.confirmCancel.textContent = cancelLabel;
      el.confirmOk.classList.toggle("btn-danger", danger);
      el.confirmOk.classList.toggle("btn-primary", !danger);
      el.confirmBackdrop.hidden = false;
      el.confirmCancel.focus({ preventScroll: true });
    });
  }

  function settleConfirm(ok) {
    if (!state.confirm) return;
    const resolve = state.confirm;
    state.confirm = null;
    el.confirmBackdrop.hidden = true;
    resolve(ok);
  }

  /* --------------------------------- eventos -------------------------------- */

  function wireEvents() {
    el.tokenForm.addEventListener("submit", onTokenSubmit);
    el.tokenBack.addEventListener("click", () => {
      if (state.token) {
        showMain();
        if (state.status === "idle") loadProducts();
      }
    });

    el.btnRefresh.addEventListener("click", () => loadProducts());
    el.btnSettings.addEventListener("click", openSettings);

    el.searchInput.addEventListener("input", (event) => {
      state.query = event.target.value;
      renderList();
    });

    el.btnNew.addEventListener("click", () => openForm(null, -1));

    el.chips.addEventListener("click", (event) => {
      const chip = event.target.closest("[data-category]");
      if (!chip) return;
      state.category = chip.dataset.category;
      renderList();
    });

    el.list.addEventListener("click", (event) => {
      const toggle = event.target.closest("[data-toggle]");
      if (toggle) {
        toggleAvailable(Number(toggle.dataset.toggle));
        return;
      }
      const open = event.target.closest("[data-edit]");
      if (open) {
        const index = Number(open.dataset.edit);
        const product = state.products[index];
        if (product) openForm(product, index);
      }
    });

    // Fotos rotas o renombradas: mostrar el marcador "Sin foto".
    el.list.addEventListener(
      "error",
      (event) => {
        const img = event.target;
        if (
          img instanceof HTMLImageElement &&
          img.src !== PLACEHOLDER_IMAGE
        ) {
          img.src = PLACEHOLDER_IMAGE;
        }
      },
      true,
    );

    el.listStatus.addEventListener("click", (event) => {
      if (event.target.closest('[data-action="retry"]')) loadProducts();
    });

    /* -------- formulario -------- */
    el.formCancel.addEventListener("click", requestCloseForm);
    el.productForm.addEventListener("submit", saveProduct);
    el.formDelete.addEventListener("click", deleteProduct);

    el.productForm.addEventListener("input", markDirty);
    el.productForm.addEventListener("change", markDirty);

    el.fieldAvailable.addEventListener("click", () => {
      if (state.saving) return;
      setSwitch(el.fieldAvailable, !switchValue(el.fieldAvailable));
      markDirty();
    });

    el.photoPick.addEventListener("click", () => {
      if (state.saving) return;
      el.photoInput.click();
    });
    el.photoInput.addEventListener("change", onPhotoChosen);
    el.photoClear.addEventListener("click", clearPhoto);

    el.variantAdd.addEventListener("click", addVariant);
    el.variantsList.addEventListener("click", (event) => {
      if (!state.form) return;
      const removeBtn = event.target.closest("[data-variant-remove]");
      if (removeBtn) {
        if (state.saving) return;
        syncVariantsFromDom();
        state.form.variants.splice(Number(removeBtn.dataset.variantRemove), 1);
        state.form.dirty = true;
        renderVariants();
        return;
      }
      const toggle = event.target.closest('[data-v="available"]');
      if (toggle) {
        if (state.saving) return;
        const current = toggle.getAttribute("aria-checked") === "true";
        toggle.setAttribute("aria-checked", current ? "false" : "true");
        syncVariantsFromDom();
        state.form.dirty = true;
      }
    });

    /* -------- configuración -------- */
    el.settingsClose.addEventListener("click", closeSettings);
    el.btnTest.addEventListener("click", testConnection);
    el.btnChangeToken.addEventListener("click", () => {
      const hasToken = Boolean(state.token);
      closeSettings();
      showToken({ canGoBack: hasToken });
    });
    el.btnLogout.addEventListener("click", logout);

    /* -------- confirmación -------- */
    el.confirmOk.addEventListener("click", () => settleConfirm(true));
    el.confirmCancel.addEventListener("click", () => settleConfirm(false));
    el.confirmBackdrop.addEventListener("click", (event) => {
      if (event.target === el.confirmBackdrop) settleConfirm(false);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (state.confirm) {
        settleConfirm(false);
      } else if (state.settingsOpen) {
        closeSettings();
      } else if (state.form) {
        requestCloseForm();
      }
    });

    window.addEventListener("online", updateNetBanner);
    window.addEventListener("offline", updateNetBanner);
  }

  /**
   * Botón «atrás» de Android. Devuelve true si la app ya hizo algo
   * (cerrar un diálogo, una hoja...); false para que Android siga su curso.
   */
  function handleBack() {
    if (state.confirm) {
      settleConfirm(false);
      return true;
    }
    if (state.saving) return true;
    if (state.settingsOpen) {
      closeSettings();
      return true;
    }
    if (state.form) {
      requestCloseForm();
      return true;
    }
    if (!el.tokenScreen.hidden && state.token) {
      showMain();
      if (state.status === "idle") loadProducts();
      return true;
    }
    return false;
  }

  window.__handleBack = handleBack;

  /* --------------------------------- inicio -------------------------------- */

  function init() {
    wireEvents();
    updateNetBanner();

    const saved = readToken();
    if (saved) {
      state.token = saved;
      showMain();
      loadProducts();
    } else {
      showToken();
    }
  }

  init();
})();
