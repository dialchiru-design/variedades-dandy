import { CONFIG } from "./config.js";
import {
  addToCart,
  availableCategories,
  cartCount,
  categoryExists,
  categoryLabel,
  computeTotals,
  filterProducts,
  formatMoney,
  hydrateCart,
  isWhatsappConfigured,
  normalizeProducts,
  orderMessage,
  setQuantity,
  variantOptions,
  whatsappLink,
} from "./store.js";
import { closeMobileMenu } from "./site.js";
import { createOrderPdf } from "./pdf.js";

const STORAGE_KEY = "vd_cart_v1";
const PLACEHOLDER_IMAGE =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750"><rect width="600" height="750" fill="#f4efec"/><text x="300" y="378" font-family="Arial, sans-serif" font-size="26" fill="#8a7a7f" text-anchor="middle">Sin foto</text></svg>`,
  );

const prefersReducedMotion =
  window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = {
  products: [],
  cart: [],
  category: "all",
  query: "",
  status: "loading",
  errorMessage: "",
};

const el = {
  grid: document.querySelector("#products-grid"),
  status: document.querySelector("#catalog-status"),
  filters: document.querySelector("#category-filters"),
  searchInputs: [...document.querySelectorAll("[data-search-input]")],
  searchForms: [...document.querySelectorAll("[data-search-form]")],
  count: document.querySelector("#catalog-count"),
  clearFilters: document.querySelector("#clear-filters"),
  catalogTitle: document.querySelector("#catalog-title"),
  cartOpen: document.querySelector("#cart-open"),
  cartBadge: document.querySelector("#cart-badge"),
  cartPanel: document.querySelector("#cart-panel"),
  cartBackdrop: document.querySelector("#cart-backdrop"),
  cartClose: document.querySelector("#cart-close"),
  cartHeadCount: document.querySelector("#cart-head-count"),
  cartItems: document.querySelector("#cart-items"),
  cartEmpty: document.querySelector("#cart-empty"),
  cartEmptyAction: document.querySelector("#cart-empty-action"),
  cartSummary: document.querySelector("#cart-summary"),
  cartSubtotal: document.querySelector("#cart-subtotal"),
  cartUnits: document.querySelector("#cart-units"),
  cartUnitsWord: document.querySelector("#cart-units-word"),
  cartIva: document.querySelector("#cart-iva"),
  cartIvaRow: document.querySelector("#cart-iva-row"),
  cartSend: document.querySelector("#cart-send"),
  cartDownload: document.querySelector("#cart-download"),
  cartClear: document.querySelector("#cart-clear"),
  cartNotice: document.querySelector("#cart-notice"),
  dialog: document.querySelector("#product-dialog"),
  dialogBody: document.querySelector("#product-dialog-body"),
  dialogClose: document.querySelector("#product-dialog-close"),
  toast: document.querySelector("#toast"),
  whatsappLink: document.querySelector("#whatsapp-link"),
};

const inertTargets = [...document.querySelectorAll(".topbar, .site-header, main, .site-footer")];

let toastTimer = 0;
let logoDataUrl = "";

/* ------------------------------- utilidades ------------------------------ */

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function money(value) {
  return formatMoney(value, CONFIG);
}

function plural(count, singular, pluralForm) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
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

function readStoredCart() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn("No se pudo leer el carrito guardado:", error);
    return [];
  }
}

function persistCart() {
  try {
    // Solo se guarda lo necesario para recordar el pedido; sin datos personales.
    const plain = state.cart.map(({ name, variant, qty }) => ({ name, variant, qty }));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(plain));
  } catch (error) {
    console.warn("No se pudo guardar el carrito:", error);
  }
}

function syncSearchInputs(source = null) {
  for (const input of el.searchInputs) {
    if (input !== source && input.value !== state.query) input.value = state.query;
  }
}

function updateUrl() {
  try {
    const url = new URL(window.location.href);
    const query = state.query.trim();
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    if (state.category !== "all") url.searchParams.set("categoria", state.category);
    else url.searchParams.delete("categoria");
    window.history.replaceState(null, "", url);
  } catch (error) {
    console.warn("No se pudo actualizar la dirección:", error);
  }
}

function scrollToCatalog({ focus = true } = {}) {
  const target = document.querySelector("#catalogo");
  if (target) {
    target.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
  }
  if (focus && el.catalogTitle) el.catalogTitle.focus({ preventScroll: true });
}

/* -------------------------------- catálogo ------------------------------- */

function productState(product) {
  const variants = variantOptions(product);
  const hasVariants = variants.length > 0;
  const availableVariants = variants.filter((v) => v.available);
  const isOut = !product.available || (hasVariants && availableVariants.length === 0);
  const defaultVariant = availableVariants[0] || (hasVariants ? variants[0] : null);
  const price = defaultVariant ? defaultVariant.price : product.price;
  return { variants, hasVariants, availableVariants, isOut, defaultVariant, price };
}

function variantSelectMarkup(product, info, index, attributes = "") {
  if (!info.hasVariants) return "";
  const name = escapeHtml(product.name);
  return `
    <label class="field">
      <span class="field-label">Variante</span>
      <select class="select" ${attributes} aria-label="Variante de ${name}" ${
        info.isOut ? "disabled" : ""
      }>
        ${info.variants
          .map(
            (variant) =>
              `<option value="${escapeHtml(variant.label)}" data-price="${variant.price}" ${
                variant.available ? "" : "disabled"
              } ${
                variant.label === info.defaultVariant.label ? "selected" : ""
              }>${escapeHtml(variant.label)}${variant.available ? "" : " (agotado)"}</option>`,
          )
          .join("")}
      </select>
    </label>`;
}

function productCard(product, index) {
  const info = productState(product);
  const image = product.image || PLACEHOLDER_IMAGE;
  const loading = index < 4 ? "eager" : "lazy";

  return `
    <article class="card${info.isOut ? " is-out" : ""}">
      <div class="card-media">
        <img src="${escapeHtml(image)}" alt="${escapeHtml(product.name)}" loading="${loading}" decoding="async" data-fallback>
      </div>
      <div class="card-body">
        <div class="card-meta">
          <span class="card-cat">${escapeHtml(categoryLabel(product.category))}</span>
          <span class="card-stock${info.isOut ? " is-out" : ""}">${info.isOut ? "Agotado" : "Disponible"}</span>
        </div>
        <h3 class="card-title">${escapeHtml(product.name)}</h3>
        ${product.description ? `<p class="card-desc">${escapeHtml(product.description)}</p>` : ""}
        <p class="card-price">
          <strong id="price-${index}">${money(info.price)}</strong>
          ${CONFIG.showIva ? '<span class="iva-tag">IVA incluido</span>' : ""}
        </p>
        ${variantSelectMarkup(product, info, index, `data-variant data-price-target="price-${index}"`)}
        <div class="card-actions">
          <button class="btn btn-primary btn-add" type="button" data-add="${index}" ${
            info.isOut ? "disabled" : ""
          }>${info.isOut ? "Agotado" : "Agregar al carrito"}</button>
          <button class="btn btn-text btn-details" type="button" data-details="${index}">Ver detalles</button>
        </div>
      </div>
    </article>`;
}

function renderFilters() {
  if (!el.filters) return;
  const categories = availableCategories(
    state.products,
    state.category === "all" ? "" : state.category,
  );
  const options = [{ value: "all", label: "Todos" }, ...categories];

  el.filters.innerHTML = options
    .map(
      (option) => `
      <button class="chip${state.category === option.value ? " is-active" : ""}" type="button"
        data-category="${escapeHtml(option.value)}" aria-pressed="${state.category === option.value}">
        ${escapeHtml(option.label)}
      </button>`,
    )
    .join("");

  el.filters.hidden = categories.length === 0 && state.category === "all";
}

function setStatus(html) {
  el.status.innerHTML = html;
  el.status.hidden = false;
}

function clearStatus() {
  el.status.innerHTML = "";
  el.status.hidden = true;
}

function renderCatalog() {
  const hasFilters = state.category !== "all" || state.query.trim() !== "";

  if (state.status === "loading") {
    if (el.clearFilters) el.clearFilters.hidden = true;
    el.grid.innerHTML = "";
    el.grid.hidden = true;
    el.count.textContent = "";
    setStatus('<p class="status">Cargando productos…</p>');
    return;
  }

  if (state.status === "error") {
    if (el.clearFilters) el.clearFilters.hidden = true;
    el.grid.innerHTML = "";
    el.grid.hidden = true;
    el.count.textContent = "";
    setStatus(`
      <div class="status-box">
        <p>No se pudieron cargar los productos.</p>
        <p class="status-detail">${escapeHtml(state.errorMessage)}</p>
        <button class="btn btn-secondary" type="button" data-retry>Reintentar</button>
      </div>`);
    return;
  }

  if (state.products.length === 0) {
    el.grid.innerHTML = "";
    el.grid.hidden = true;
    el.count.textContent = "";
    if (el.clearFilters) el.clearFilters.hidden = true;
    setStatus('<p class="status">Todavía no hay productos publicados.</p>');
    return;
  }

  const visible = filterProducts(state.products, {
    category: state.category,
    query: state.query,
  });

  const total = state.products.length;
  el.count.textContent =
    visible.length === total
      ? plural(total, "producto", "productos")
      : `${visible.length} de ${plural(total, "producto", "productos")}`;
  if (el.clearFilters) el.clearFilters.hidden = !hasFilters || visible.length === 0;

  if (visible.length === 0) {
    el.grid.innerHTML = "";
    el.grid.hidden = true;
    const query = state.query.trim();
    const categoryText = categoryLabel(state.category);
    let message;
    if (query && state.category !== "all") {
      message = `No hay productos en ${escapeHtml(categoryText)} que coincidan con «${escapeHtml(query)}».`;
    } else if (query) {
      message = `No hay productos que coincidan con «${escapeHtml(query)}».`;
    } else {
      message = `Todavía no hay productos en ${escapeHtml(categoryText)}.`;
    }
    setStatus(`
      <div class="status-box">
        <p>${message}</p>
        <button class="btn btn-secondary" type="button" data-reset-filters>Limpiar filtros</button>
      </div>`);
    return;
  }

  clearStatus();
  el.grid.hidden = false;
  el.grid.innerHTML = visible
    .map((product) => productCard(product, state.products.indexOf(product)))
    .join("");
}

function resetFilters() {
  state.category = "all";
  state.query = "";
  syncSearchInputs();
  updateUrl();
  renderFilters();
  renderCatalog();
  if (el.catalogTitle) el.catalogTitle.focus({ preventScroll: true });
}

/* --------------------------- ficha de producto --------------------------- */

function openProductDialog(index) {
  const product = state.products[index];
  if (!product || !el.dialog || !el.dialogBody) return;
  const info = productState(product);
  const image = product.image || PLACEHOLDER_IMAGE;

  el.dialogBody.innerHTML = `
    <figure class="dialog-media">
      <img src="${escapeHtml(image)}" alt="${escapeHtml(product.name)}" data-fallback>
    </figure>
    <div class="dialog-info">
      <p class="card-cat">${escapeHtml(categoryLabel(product.category))}</p>
      <h2 id="product-dialog-title">${escapeHtml(product.name)}</h2>
      <p class="dialog-price">
        <strong id="dialog-price-value">${money(info.price)}</strong>
        ${CONFIG.showIva ? '<span class="iva-tag">IVA incluido</span>' : ""}
      </p>
      <p class="dialog-stock${info.isOut ? " is-out" : ""}">${info.isOut ? "Agotado" : "Disponible"}</p>
      ${
        product.description
          ? `<p class="dialog-desc">${escapeHtml(product.description)}</p>`
          : ""
      }
      ${variantSelectMarkup(product, info, index, 'id="dialog-variant"')}
      <button class="btn btn-primary btn-block" type="button" data-dialog-add="${index}" ${
        info.isOut ? "disabled" : ""
      }>${info.isOut ? "Agotado" : "Agregar al carrito"}</button>
      <p class="dialog-note">La disponibilidad, el costo de envío y el valor definitivo se confirman por WhatsApp antes del pago.</p>
    </div>`;

  if (typeof el.dialog.showModal === "function") {
    if (!el.dialog.open) el.dialog.showModal();
  }
}

/* -------------------------------- carrito -------------------------------- */

function renderCart() {
  const count = cartCount(state.cart);
  el.cartBadge.textContent = String(count);
  el.cartBadge.hidden = count === 0;
  el.cartOpen.setAttribute(
    "aria-label",
    count === 0
      ? "Abrir carrito de compras"
      : `Abrir carrito de compras, ${plural(count, "unidad", "unidades")}`,
  );
  if (el.cartHeadCount) {
    el.cartHeadCount.textContent =
      count === 0 ? "Sin productos" : plural(count, "unidad", "unidades");
  }

  if (state.cart.length === 0) {
    el.cartItems.innerHTML = "";
    el.cartEmpty.hidden = false;
    el.cartSummary.hidden = true;
    return;
  }

  el.cartEmpty.hidden = true;
  el.cartSummary.hidden = false;

  el.cartItems.innerHTML = state.cart
    .map((line, index) => {
      const name = escapeHtml(line.name);
      return `
      <li class="cart-line">
        <img class="cart-thumb" src="${escapeHtml(line.image || PLACEHOLDER_IMAGE)}" alt="" loading="lazy" data-fallback>
        <div class="cart-line-body">
          <p class="cart-line-title">${name}</p>
          ${line.variant ? `<p class="cart-line-variant">${escapeHtml(line.variant)}</p>` : ""}
          <p class="cart-line-price">${money(line.price)} c/u</p>
          <div class="qty" role="group" aria-label="Cantidad de ${name}">
            <button class="qty-btn" type="button" data-action="dec" data-index="${index}" aria-label="Quitar una unidad de ${name}">−</button>
            <span class="qty-value">${line.qty}</span>
            <button class="qty-btn" type="button" data-action="inc" data-index="${index}" aria-label="Agregar una unidad de ${name}" ${
              line.qty >= 99 ? "disabled" : ""
            }>+</button>
          </div>
        </div>
        <div class="cart-line-side">
          <strong class="cart-line-subtotal">${money(line.price * line.qty)}</strong>
          <button class="link-btn" type="button" data-action="remove" data-index="${index}" aria-label="Quitar ${name} del carrito">Quitar</button>
        </div>
      </li>`;
    })
    .join("");

  const totals = computeTotals(state.cart, CONFIG.showIva ? CONFIG.ivaRate : 0);
  if (el.cartSubtotal) el.cartSubtotal.textContent = money(totals.total);
  if (el.cartUnits) el.cartUnits.textContent = String(count);
  if (el.cartUnitsWord) el.cartUnitsWord.textContent = count === 1 ? "unidad" : "unidades";

  const showIva = CONFIG.showIva && totals.iva > 0;
  if (el.cartIvaRow) el.cartIvaRow.hidden = !showIva;
  if (showIva && el.cartIva) {
    el.cartIva.textContent = `${money(totals.iva)} (${Math.round(totals.ivaRate * 100)}%)`;
  }

  const configured = isWhatsappConfigured(CONFIG.whatsappNumber);
  el.cartSend.disabled = !configured;
  el.cartNotice.hidden = configured;
  el.cartNotice.textContent = configured
    ? ""
    : "Falta configurar el número de WhatsApp en assets/js/config.js.";
}

function setBackgroundInert(value) {
  for (const node of inertTargets) node.inert = value;
}

function openCart() {
  if (!el.cartPanel) return;
  el.cartPanel.inert = false;
  el.cartPanel.classList.add("is-open");
  el.cartPanel.setAttribute("aria-hidden", "false");
  el.cartBackdrop.hidden = false;
  document.body.classList.add("cart-open");
  setBackgroundInert(true);
  el.cartClose.focus({ preventScroll: true });
}

function closeCart({ returnFocus = true } = {}) {
  if (!el.cartPanel) return;
  el.cartPanel.classList.remove("is-open");
  el.cartPanel.inert = true;
  el.cartPanel.setAttribute("aria-hidden", "true");
  el.cartBackdrop.hidden = true;
  document.body.classList.remove("cart-open");
  setBackgroundInert(false);
  if (returnFocus && el.cartOpen) el.cartOpen.focus({ preventScroll: true });
}

function addProduct(index, variantLabel) {
  const product = state.products[index];
  if (!product) return;

  const info = productState(product);
  if (info.isOut) return;

  state.cart = addToCart(state.cart, product, variantLabel || "");
  persistCart();
  renderCart();
  toast(`${product.name} se agregó al carrito`);
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function canShareFiles(file) {
  try {
    return (
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [file] })
    );
  } catch (error) {
    return false;
  }
}

function buildPdf() {
  const { blob, filename, totals } = createOrderPdf({
    cart: state.cart,
    config: CONFIG,
    logoDataUrl,
  });
  return { blob, filename, totals };
}

/** Carga el logo como data URL para incrustarlo en el PDF. */
function loadLogo() {
  fetch("assets/images/logo-variedades-dandy.png")
    .then((response) => {
      if (!response.ok) throw new Error(`Logo: ${response.status}`);
      return response.blob();
    })
    .then(
      (blob) =>
        new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        }),
    )
    .then((dataUrl) => {
      if (dataUrl.startsWith("data:image/")) logoDataUrl = dataUrl;
    })
    .catch((error) => {
      console.warn("No se pudo cargar el logo para el PDF:", error);
    });
}

/** Copia la llave de Bre-B al portapapeles. */
async function copyBrebKey() {
  const key = String(CONFIG.brebKey || "");
  if (!key) return;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(key);
    } else {
      const input = document.createElement("textarea");
      input.value = key;
      input.setAttribute("readonly", "");
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      const ok = document.execCommand && document.execCommand("copy");
      input.remove();
      if (ok === false) throw new Error("No se pudo copiar");
    }
    toast(`Llave Bre-B copiada: ${key}`);
  } catch (error) {
    toast(`Llave Bre-B: ${key}`, 5000);
  }
}

function openExternal(url) {
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

async function sendOrder() {
  if (state.cart.length === 0) return;

  if (!isWhatsappConfigured(CONFIG.whatsappNumber)) {
    toast("Configura el número de WhatsApp en assets/js/config.js");
    return;
  }

  const label = el.cartSend.textContent;
  el.cartSend.disabled = true;
  el.cartSend.textContent = "Preparando pedido…";

  try {
    const { blob, filename, totals } = buildPdf();
    const message = orderMessage(CONFIG, state.cart, totals);
    const file = new File([blob], filename, { type: "application/pdf" });

    if (canShareFiles(file)) {
      try {
        await navigator.share({
          files: [file],
          title: `Resumen de pedido · ${CONFIG.businessName}`,
          text: message,
        });
        toast(
          "Resumen compartido. El pedido queda pendiente de confirmación por el establecimiento.",
          5000,
        );
        return;
      } catch (error) {
        if (error && error.name === "AbortError") return;
        console.warn("No se pudo compartir el archivo; se descargará el PDF.", error);
      }
    }

    download(blob, filename);
    const url = whatsappLink(CONFIG.whatsappNumber, message);
    if (url) openExternal(url);
    toast("PDF descargado. Adjúntalo en el chat de WhatsApp que se abrió.", 7000);
  } catch (error) {
    console.error(error);
    toast(`No se pudo preparar el pedido: ${error.message}`, 6000);
  } finally {
    el.cartSend.textContent = label;
    el.cartSend.disabled = !isWhatsappConfigured(CONFIG.whatsappNumber);
  }
}

function downloadOrder() {
  if (state.cart.length === 0) return;
  try {
    const { blob, filename } = buildPdf();
    download(blob, filename);
    toast("Resumen del pedido descargado en PDF.");
  } catch (error) {
    console.error(error);
    toast(`No se pudo preparar el PDF: ${error.message}`, 6000);
  }
}

/* -------------------------------- eventos -------------------------------- */

function wireEvents() {
  el.filters.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-category]");
    if (!chip) return;
    state.category = chip.dataset.category;
    updateUrl();
    renderFilters();
    renderCatalog();
  });

  for (const input of el.searchInputs) {
    input.addEventListener("input", () => {
      state.query = input.value;
      syncSearchInputs(input);
      updateUrl();
      renderCatalog();
    });
  }

  for (const form of el.searchForms) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = form.querySelector("[data-search-input]");
      if (input) {
        state.query = input.value;
        syncSearchInputs(input);
      }
      updateUrl();
      renderCatalog();
      closeMobileMenu();
      for (const details of document.querySelectorAll(".nav-cats")) details.open = false;
      scrollToCatalog();
    });
  }

  document.addEventListener("click", (event) => {
    const categoryLink = event.target.closest("a[data-category-link]");
    if (!categoryLink) return;
    const value = categoryLink.dataset.categoryLink;
    if (!categoryExists(value)) return;
    event.preventDefault();
    state.category = value;
    updateUrl();
    renderFilters();
    renderCatalog();
    closeMobileMenu();
    for (const details of document.querySelectorAll(".nav-cats")) details.open = false;
    scrollToCatalog();
  });

  if (el.clearFilters) el.clearFilters.addEventListener("click", resetFilters);

  el.status.addEventListener("click", (event) => {
    if (event.target.closest("[data-reset-filters]")) resetFilters();
    if (event.target.closest("[data-retry]")) loadProducts();
  });

  el.grid.addEventListener("click", (event) => {
    const detailsButton = event.target.closest("[data-details]");
    if (detailsButton) {
      openProductDialog(Number(detailsButton.dataset.details));
      return;
    }

    const button = event.target.closest("[data-add]");
    if (!button) return;
    const index = Number(button.dataset.add);
    const card = button.closest(".card");
    const select = card ? card.querySelector("[data-variant]") : null;
    addProduct(index, select ? select.value : "");
  });

  el.grid.addEventListener("change", (event) => {
    const select = event.target.closest("[data-variant]");
    if (!select) return;
    const target = document.getElementById(select.dataset.priceTarget);
    const option = select.selectedOptions[0];
    if (target && option) target.textContent = money(Number(option.dataset.price));
  });

  // Imágenes rotas o renombradas desde el CMS.
  document.addEventListener(
    "error",
    (event) => {
      const img = event.target;
      if (
        img instanceof HTMLImageElement &&
        img.dataset.fallback !== undefined &&
        img.src !== PLACEHOLDER_IMAGE
      ) {
        img.src = PLACEHOLDER_IMAGE;
        img.classList.add("is-placeholder");
      }
    },
    true,
  );

  if (el.dialog && el.dialogBody) {
    el.dialogBody.addEventListener("change", (event) => {
      const select = event.target.closest("#dialog-variant");
      if (!select) return;
      const option = select.selectedOptions[0];
      const target = el.dialogBody.querySelector("#dialog-price-value");
      if (target && option) target.textContent = money(Number(option.dataset.price));
    });

    el.dialogBody.addEventListener("click", (event) => {
      const button = event.target.closest("[data-dialog-add]");
      if (!button) return;
      const index = Number(button.dataset.dialogAdd);
      const select = el.dialogBody.querySelector("#dialog-variant");
      addProduct(index, select ? select.value : "");
      el.dialog.close();
    });

    el.dialogClose.addEventListener("click", () => el.dialog.close());

    el.dialog.addEventListener("click", (event) => {
      if (event.target === el.dialog) el.dialog.close();
    });
  }

  el.cartOpen.addEventListener("click", openCart);
  el.cartClose.addEventListener("click", () => closeCart());
  el.cartBackdrop.addEventListener("click", () => closeCart());

  el.cartPanel.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const focusables = [
      ...el.cartPanel.querySelectorAll(
        'button:not([disabled]), a[href], input, select, [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((node) => node.getClientRects().length > 0);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  el.cartItems.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const index = Number(button.dataset.index);
    const action = button.dataset.action;
    const line = state.cart[index];
    if (!line) return;

    if (action === "inc") {
      state.cart = setQuantity(state.cart, line.key, line.qty + 1);
    } else if (action === "dec") {
      state.cart = setQuantity(state.cart, line.key, line.qty - 1);
    } else if (action === "remove") {
      state.cart = setQuantity(state.cart, line.key, 0);
    }

    persistCart();
    renderCart();

    if (action === "remove") {
      el.cartClose.focus({ preventScroll: true });
    } else {
      const again = el.cartItems.querySelector(
        `[data-action="${action}"][data-index="${index}"]`,
      );
      if (again && !again.disabled) again.focus({ preventScroll: true });
      else el.cartClose.focus({ preventScroll: true });
    }
  });

  el.cartEmptyAction.addEventListener("click", () => {
    closeCart({ returnFocus: false });
    scrollToCatalog();
  });

  el.cartClear.addEventListener("click", () => {
    if (state.cart.length === 0) return;
    if (!window.confirm("¿Vaciar el carrito de compras?")) return;
    state.cart = [];
    persistCart();
    renderCart();
    toast("Carrito vaciado.");
  });

  el.cartSend.addEventListener("click", sendOrder);
  el.cartDownload.addEventListener("click", downloadOrder);

  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-copy-key]")) copyBrebKey();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && el.cartPanel.classList.contains("is-open")) {
      closeCart();
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    const { cart } = hydrateCart(readStoredCart(), state.products);
    state.cart = cart;
    renderCart();
  });
}

/* --------------------------------- carga -------------------------------- */

async function loadProducts() {
  state.status = "loading";
  renderCatalog();

  try {
    const response = await fetch(`data/products.json?v=${Date.now()}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`El servidor respondió ${response.status}`);
    }

    const data = await response.json();
    state.products = normalizeProducts(data);
    state.status = "ready";

    const { cart, removed } = hydrateCart(readStoredCart(), state.products);
    state.cart = cart;
    persistCart();

    renderFilters();
    renderCatalog();
    renderCart();

    if (removed > 0) {
      toast(
        "Se quitaron del carrito productos que ya no están disponibles.",
        5000,
      );
    }
  } catch (error) {
    console.error(error);
    state.status = "error";
    state.errorMessage = error.message;
    renderCatalog();
  }
}

function init() {
  const params = new URLSearchParams(window.location.search);
  const category = params.get("categoria");
  if (category && categoryExists(category)) state.category = category;
  state.query = params.get("q") || "";
  syncSearchInputs();

  if (el.whatsappLink && isWhatsappConfigured(CONFIG.whatsappNumber)) {
    el.whatsappLink.href = whatsappLink(
      CONFIG.whatsappNumber,
      `Hola ${CONFIG.businessName}, quiero información sobre los productos.`,
    );
  }

  if (CONFIG.brebKey) {
    document.querySelectorAll("[data-breb-key]").forEach((node) => {
      node.textContent = CONFIG.brebKey;
    });
  }
  const shippingNote = document.querySelector("#cart-shipping-note");
  if (shippingNote && CONFIG.shippingNote) {
    shippingNote.textContent = CONFIG.shippingNote;
  }

  wireEvents();
  renderCart();
  loadLogo();
  loadProducts();
}

init();
