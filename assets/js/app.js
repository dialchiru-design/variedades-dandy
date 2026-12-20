import { CONFIG } from "./config.js";
import {
  addToCart,
  availableCategories,
  cartCount,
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
import { createOrderPdf } from "./pdf.js";

const STORAGE_KEY = "vd_cart_v1";
const PLACEHOLDER_IMAGE =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750"><rect width="600" height="750" fill="#f9ebf0"/><text x="300" y="375" font-family="Arial, sans-serif" font-size="28" fill="#b58a9a" text-anchor="middle">Sin foto</text></svg>`,
  );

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
  search: document.querySelector("#product-search"),
  count: document.querySelector("#catalog-count"),
  cartOpen: document.querySelector("#cart-open"),
  cartBadge: document.querySelector("#cart-badge"),
  cartPanel: document.querySelector("#cart-panel"),
  cartBackdrop: document.querySelector("#cart-backdrop"),
  cartClose: document.querySelector("#cart-close"),
  cartItems: document.querySelector("#cart-items"),
  cartEmpty: document.querySelector("#cart-empty"),
  cartSummary: document.querySelector("#cart-summary"),
  cartTotal: document.querySelector("#cart-total"),
  cartIva: document.querySelector("#cart-iva"),
  cartIvaRow: document.querySelector("#cart-iva-row"),
  cartSend: document.querySelector("#cart-send"),
  cartDownload: document.querySelector("#cart-download"),
  cartClear: document.querySelector("#cart-clear"),
  cartNotice: document.querySelector("#cart-notice"),
  toast: document.querySelector("#toast"),
  whatsappLink: document.querySelector("#whatsapp-link"),
  year: document.querySelector("#year"),
};

let toastTimer = 0;
let logoDataUrl = "";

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
    console.warn("No se pudo leer la cesta guardada:", error);
    return [];
  }
}

function persistCart() {
  try {
    const plain = state.cart.map(({ name, variant, qty }) => ({ name, variant, qty }));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(plain));
  } catch (error) {
    console.warn("No se pudo guardar la cesta:", error);
  }
}

/* ------------------------------- catálogo ------------------------------- */

function productCard(product, index) {
  const variants = variantOptions(product);
  const hasVariants = variants.length > 0;
  const availableVariants = variants.filter((v) => v.available);
  const isOut = !product.available || (hasVariants && availableVariants.length === 0);
  const defaultVariant = availableVariants[0] || variants[0];
  const price = hasVariants && defaultVariant ? defaultVariant.price : product.price;

  const image = product.image || PLACEHOLDER_IMAGE;

  const variantSelect = hasVariants
    ? `<label class="field">
         <span class="field-label">Opción</span>
         <select class="select" data-variant data-price-target="price-${index}">
           ${variants
             .map(
               (variant) =>
                 `<option value="${escapeHtml(variant.label)}" data-price="${variant.price}" ${
                   variant.available ? "" : "disabled"
                 } ${variant.label === (defaultVariant && defaultVariant.label) ? "selected" : ""}>${escapeHtml(
                   variant.label,
                 )}${variant.available ? "" : " (agotado)"}</option>`,
             )
             .join("")}
         </select>
       </label>`
    : "";

  return `
    <article class="card${isOut ? " is-out" : ""}">
      <div class="card-media">
        <img src="${escapeHtml(image)}" alt="${escapeHtml(product.name)}" loading="lazy" decoding="async">
        ${isOut ? '<span class="badge badge-out">Agotado</span>' : ""}
      </div>
      <div class="card-body">
        <p class="card-cat">${escapeHtml(categoryLabel(product.category))}</p>
        <h3 class="card-title">${escapeHtml(product.name)}</h3>
        ${product.description ? `<p class="card-desc">${escapeHtml(product.description)}</p>` : ""}
        <p class="card-price">
          <strong id="price-${index}">${money(price)}</strong>
          ${CONFIG.showIva ? '<span class="iva-tag">IVA incluido</span>' : ""}
        </p>
        ${variantSelect}
        <button class="btn btn-primary btn-add" type="button" data-add="${index}" ${
          isOut ? "disabled" : ""
        }>${isOut ? "Agotado" : "Añadir a la cesta"}</button>
      </div>
    </article>`;
}

function renderFilters() {
  const categories = availableCategories(state.products);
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

  el.filters.hidden = categories.length === 0;
}

function renderCatalog() {
  if (state.status === "loading") {
    el.grid.innerHTML = "";
    el.grid.hidden = true;
    el.status.hidden = false;
    el.status.innerHTML = '<p class="status">Cargando productos…</p>';
    return;
  }

  if (state.status === "error") {
    el.grid.innerHTML = "";
    el.grid.hidden = true;
    el.status.hidden = false;
    el.status.innerHTML = `
      <div class="status status-error">
        <p>No se pudieron cargar los productos.</p>
        <p class="status-detail">${escapeHtml(state.errorMessage)}</p>
        <button class="btn btn-primary" type="button" id="retry">Reintentar</button>
      </div>`;
    const retry = document.querySelector("#retry");
    if (retry) retry.addEventListener("click", loadProducts);
    return;
  }

  const visible = filterProducts(state.products, {
    category: state.category,
    query: state.query,
  });

  if (state.products.length === 0) {
    el.grid.innerHTML = "";
    el.grid.hidden = true;
    el.status.hidden = false;
    el.status.innerHTML =
      '<p class="status">Todavía no hay productos publicados. Vuelve pronto.</p>';
    el.count.textContent = "";
    return;
  }

  el.status.hidden = true;
  el.grid.hidden = false;
  el.grid.innerHTML = visible
    .map((product) => productCard(product, state.products.indexOf(product)))
    .join("");

  el.count.textContent = visible.length
    ? `${visible.length} ${visible.length === 1 ? "producto" : "productos"}`
    : "";

  if (visible.length === 0) {
    el.grid.innerHTML =
      '<p class="status status-inline">No hay productos que coincidan con la búsqueda.</p>';
  }
}

/* --------------------------------- cesta -------------------------------- */

function renderCart() {
  const count = cartCount(state.cart);
  el.cartBadge.textContent = String(count);
  el.cartBadge.hidden = count === 0;
  el.cartOpen.setAttribute(
    "aria-label",
    count === 0 ? "Abrir la cesta" : `Abrir la cesta, ${count} productos`,
  );

  if (state.cart.length === 0) {
    el.cartItems.innerHTML = "";
    el.cartEmpty.hidden = false;
    el.cartSummary.hidden = true;
    return;
  }

  el.cartEmpty.hidden = true;
  el.cartSummary.hidden = false;

  el.cartItems.innerHTML = state.cart
    .map(
      (line, index) => `
      <li class="cart-line">
        <img class="cart-thumb" src="${escapeHtml(line.image || PLACEHOLDER_IMAGE)}" alt="" loading="lazy">
        <div class="cart-line-body">
          <p class="cart-line-title">${escapeHtml(line.name)}</p>
          ${line.variant ? `<p class="cart-line-variant">${escapeHtml(line.variant)}</p>` : ""}
          <p class="cart-line-price">${money(line.price)} c/u</p>
          <div class="qty" role="group" aria-label="Cantidad de ${escapeHtml(line.name)}">
            <button class="qty-btn" type="button" data-action="dec" data-index="${index}" aria-label="Quitar una unidad">−</button>
            <span class="qty-value">${line.qty}</span>
            <button class="qty-btn" type="button" data-action="inc" data-index="${index}" aria-label="Añadir una unidad">+</button>
          </div>
        </div>
        <div class="cart-line-side">
          <strong>${money(line.price * line.qty)}</strong>
          <button class="link-btn" type="button" data-action="remove" data-index="${index}">Quitar</button>
        </div>
      </li>`,
    )
    .join("");

  const totals = computeTotals(state.cart, CONFIG.showIva ? CONFIG.ivaRate : 0);
  el.cartTotal.textContent = money(totals.total);

  const showIva = CONFIG.showIva && totals.iva > 0;
  el.cartIvaRow.hidden = !showIva;
  if (showIva) {
    el.cartIva.textContent = `${money(totals.iva)} (${Math.round(totals.ivaRate * 100)}%)`;
  }

  const configured = isWhatsappConfigured(CONFIG.whatsappNumber);
  el.cartSend.disabled = !configured;
  el.cartNotice.hidden = configured;
  el.cartNotice.textContent = configured
    ? ""
    : "Falta configurar el número de WhatsApp en assets/js/config.js.";
}

function openCart() {
  el.cartPanel.inert = false;
  el.cartPanel.classList.add("is-open");
  el.cartPanel.setAttribute("aria-hidden", "false");
  el.cartBackdrop.hidden = false;
  document.body.classList.add("cart-open");
  el.cartClose.focus({ preventScroll: true });
}

function closeCart() {
  el.cartPanel.classList.remove("is-open");
  el.cartPanel.inert = true;
  el.cartPanel.setAttribute("aria-hidden", "true");
  el.cartBackdrop.hidden = true;
  document.body.classList.remove("cart-open");
  el.cartOpen.focus({ preventScroll: true });
}

function addProduct(index, variantLabel) {
  const product = state.products[index];
  if (!product) return;

  state.cart = addToCart(state.cart, product, variantLabel);
  persistCart();
  renderCart();
  toast(`${product.name} añadido a la cesta`);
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

async function sendOrder() {
  if (state.cart.length === 0) return;

  if (!isWhatsappConfigured(CONFIG.whatsappNumber)) {
    toast("Configura el número de WhatsApp en assets/js/config.js");
    return;
  }

  const label = el.cartSend.textContent;
  el.cartSend.disabled = true;
  el.cartSend.textContent = "Generando PDF…";

  try {
    const { blob, filename, totals } = buildPdf();
    const message = orderMessage(CONFIG, totals);
    const file = new File([blob], filename, { type: "application/pdf" });

    if (canShareFiles(file)) {
      try {
        await navigator.share({
          files: [file],
          title: `Pedido de ${CONFIG.businessName}`,
          text: message,
        });
        toast("Pedido compartido. Elige WhatsApp si no se abrió solo.");
      } catch (error) {
        if (error && error.name === "AbortError") return;
        throw error;
      }
    } else {
      download(blob, filename);
      const url = whatsappLink(CONFIG.whatsappNumber, message);
      if (url) window.open(url, "_blank", "noopener");
      toast("PDF descargado. Adjúntalo en el chat de WhatsApp que se abrió.", 7000);
    }
  } catch (error) {
    console.error(error);
    toast(`No se pudo generar el PDF: ${error.message}`, 6000);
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
    toast("PDF del pedido descargado.");
  } catch (error) {
    console.error(error);
    toast(`No se pudo generar el PDF: ${error.message}`, 6000);
  }
}

/* -------------------------------- eventos ------------------------------- */

function wireEvents() {
  el.filters.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-category]");
    if (!chip) return;
    state.category = chip.dataset.category;
    renderFilters();
    renderCatalog();
  });

  el.search.addEventListener("input", (event) => {
    state.query = event.target.value;
    renderCatalog();
  });

  el.grid.addEventListener("click", (event) => {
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
  el.grid.addEventListener(
    "error",
    (event) => {
      const img = event.target;
      if (img instanceof HTMLImageElement && img.src !== PLACEHOLDER_IMAGE) {
        img.src = PLACEHOLDER_IMAGE;
        img.classList.add("is-placeholder");
      }
    },
    true,
  );

  el.cartOpen.addEventListener("click", openCart);
  el.cartClose.addEventListener("click", closeCart);
  el.cartBackdrop.addEventListener("click", closeCart);

  el.cartItems.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const index = Number(button.dataset.index);
    const line = state.cart[index];
    if (!line) return;

    if (button.dataset.action === "inc") {
      state.cart = setQuantity(state.cart, line.key, line.qty + 1);
    } else if (button.dataset.action === "dec") {
      state.cart = setQuantity(state.cart, line.key, line.qty - 1);
    } else if (button.dataset.action === "remove") {
      state.cart = setQuantity(state.cart, line.key, 0);
    }

    persistCart();
    renderCart();
  });

  el.cartClear.addEventListener("click", () => {
    if (state.cart.length === 0) return;
    if (!window.confirm("¿Vaciar la cesta?")) return;
    state.cart = [];
    persistCart();
    renderCart();
  });

  el.cartSend.addEventListener("click", sendOrder);
  el.cartDownload.addEventListener("click", downloadOrder);

  document.querySelectorAll("[data-copy-key]").forEach((button) => {
    button.addEventListener("click", copyBrebKey);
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
        "Se quitaron de la cesta productos que ya no están disponibles.",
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
  if (el.year) el.year.textContent = String(new Date().getFullYear());

  if (el.whatsappLink) {
    if (isWhatsappConfigured(CONFIG.whatsappNumber)) {
      el.whatsappLink.href = whatsappLink(
        CONFIG.whatsappNumber,
        `Hola ${CONFIG.businessName}, quiero información sobre los productos.`,
      );
    } else {
      el.whatsappLink.hidden = true;
    }
  }

  // Datos de la empresa que vienen de config.js.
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
