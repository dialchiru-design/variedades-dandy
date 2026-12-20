/**
 * Lógica pura de la tienda: formato de precios, catálogo y cesta.
 * No toca el DOM ni el almacenamiento, para poder probarla por separado.
 */

export const CATEGORIES = [
  { value: "medias", label: "Medias" },
  { value: "sudaderas", label: "Sudaderas" },
  { value: "pantalonetas", label: "Pantalonetas" },
  { value: "camisetas", label: "Camisetas" },
  { value: "ropa-interior", label: "Ropa interior" },
];

const CATEGORY_LABELS = new Map(CATEGORIES.map((c) => [c.value, c.label]));

export function categoryLabel(value) {
  return CATEGORY_LABELS.get(value) || "Otros";
}

/** Formatea un importe en la moneda configurada (sin decimales para COP). */
export function formatMoney(amount, config = {}) {
  const { locale = "es-CO", currency = "COP" } = config;
  const value = Number(amount);
  const safe = Number.isFinite(value) ? value : 0;
  const text = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
  // Intl usa espacios duros en es-CO; los normalizamos para el PDF y el HTML.
  return text.replace(/[\u00a0\u202f]/g, " ");
}

function asText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function asPrice(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : 0;
}

/**
 * Convierte lo que haya en data/products.json en una lista limpia.
 * Acepta un array o un objeto { products: [...] }.
 */
export function normalizeProducts(raw) {
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(raw && raw.products)
      ? raw.products
      : [];

  return list
    .filter((item) => item && typeof item === "object" && asText(item.name))
    .map((item) => {
      const variants = Array.isArray(item.variants)
        ? item.variants
            .filter((v) => v && typeof v === "object")
            .map((v) => ({
              size: asText(v.size),
              color: asText(v.color),
              price: asPrice(v.price) || asPrice(item.price),
              available: v.available !== false,
            }))
            .filter((v) => v.size || v.color)
        : [];

      return {
        name: asText(item.name),
        description: asText(item.description),
        price: asPrice(item.price),
        category: asText(item.category),
        available: item.available !== false,
        image: asText(item.image),
        variants,
      };
    });
}

/** Opciones compradas (tallas/colores) listas para mostrar en el select. */
export function variantOptions(product) {
  return product.variants.map((variant) => ({
    label: [variant.size, variant.color].filter(Boolean).join(" · "),
    price: variant.price,
    available: variant.available && product.available,
  }));
}

export function lineKey(name, variantLabel) {
  return variantLabel ? `${name}||${variantLabel}` : name;
}

/** Filtra el catálogo por categoría y texto de búsqueda. */
export function filterProducts(products, { category = "all", query = "" } = {}) {
  const needle = query.trim().toLowerCase();
  return products.filter((product) => {
    if (category !== "all" && product.category !== category) return false;
    if (!needle) return true;
    return `${product.name} ${product.description}`
      .toLowerCase()
      .includes(needle);
  });
}

/** Categorías que realmente tienen productos, en el orden de CATEGORIES. */
export function availableCategories(products) {
  const used = new Set(products.map((p) => p.category));
  return CATEGORIES.filter((c) => used.has(c.value));
}

/** Añade (o suma) una unidad de un producto/variante a la cesta. */
export function addToCart(cart, product, variantLabel = "") {
  const variant = product.variants.find(
    (v) => [v.size, v.color].filter(Boolean).join(" · ") === variantLabel,
  );
  const key = lineKey(product.name, variantLabel);
  const price = variant ? variant.price : product.price;
  const existing = cart.find((line) => line.key === key);

  if (existing) {
    return cart.map((line) =>
      line.key === key ? { ...line, qty: Math.min(line.qty + 1, 99) } : line,
    );
  }

  return [
    ...cart,
    {
      key,
      name: product.name,
      variant: variantLabel,
      price,
      image: product.image,
      qty: 1,
    },
  ];
}

export function setQuantity(cart, key, qty) {
  if (qty <= 0) return cart.filter((line) => line.key !== key);
  return cart.map((line) =>
    line.key === key ? { ...line, qty: Math.min(qty, 99) } : line,
  );
}

export function cartCount(cart) {
  return cart.reduce((total, line) => total + line.qty, 0);
}

/**
 * Totales. Los precios ya incluyen IVA, así que el total es la suma y el IVA
 * es la parte que va dentro de ese total (no se suma aparte).
 */
export function computeTotals(cart, ivaRate = 0) {
  const total = cart.reduce((sum, line) => sum + line.price * line.qty, 0);
  const rate = Number(ivaRate) > 0 ? Number(ivaRate) : 0;
  const iva = rate > 0 ? total - total / (1 + rate) : 0;

  return {
    total: Math.round(total),
    iva: Math.round(iva),
    base: Math.round(total) - Math.round(iva),
    ivaRate: rate,
  };
}

/**
 * Reconstruye la cesta guardada contra el catálogo actual.
 * Descarta líneas de productos borrados, agotados o con precio nuevo.
 */
export function hydrateCart(stored, products) {
  if (!Array.isArray(stored)) return { cart: [], removed: 0 };

  let removed = 0;
  const cart = [];

  for (const line of stored) {
    if (!line || typeof line !== "object") {
      removed += 1;
      continue;
    }

    const product = products.find((p) => p.name === line.name);
    if (!product || !product.available) {
      removed += 1;
      continue;
    }

    const variantLabel = asText(line.variant);
    const variant = variantLabel
      ? product.variants.find(
          (v) =>
            [v.size, v.color].filter(Boolean).join(" · ") === variantLabel,
        )
      : undefined;

    if (variantLabel && (!variant || !variant.available)) {
      removed += 1;
      continue;
    }

    const qty = Math.min(Math.max(Math.floor(Number(line.qty) || 0), 1), 99);

    cart.push({
      key: lineKey(product.name, variantLabel),
      name: product.name,
      variant: variantLabel,
      price: variant ? variant.price : product.price,
      image: product.image,
      qty,
    });
  }

  return { cart, removed };
}

/** Enlace de WhatsApp con el texto del pedido ya escrito. */
export function whatsappLink(number, message) {
  const digits = String(number || "").replace(/\D/g, "");
  const text = encodeURIComponent(message || "");
  return digits ? `https://wa.me/${digits}?text=${text}` : "";
}

export function isWhatsappConfigured(number) {
  return String(number || "").replace(/\D/g, "").length >= 10;
}

/** Texto que acompaña al PDF al compartirlo por WhatsApp. */
export function orderMessage(config, totals) {
  const lines = [
    `Hola ${config.businessName}, quiero hacer este pedido:`,
    `Total de productos: ${formatMoney(totals.total, config)}.`,
  ];

  if (config.brebKey) {
    lines.push(`Pago por Bre-B a la llave ${config.brebKey}.`);
  }

  lines.push(
    "Adjunto el PDF con el detalle.",
    "Mi nombre: ",
    "Mi ciudad y dirección: ",
  );

  return lines.join("\n");
}
