/**
 * Generación del resumen del pedido en PDF con jsPDF (incluido en assets/vendor).
 * El PDF se genera en el propio dispositivo: no se envía nada a ningún servidor.
 * Es un resumen de pedido, no una factura electrónica ni una confirmación de compra.
 */
import { cartCount, computeTotals, formatMoney } from "./store.js";

const PAGE_W = 210;
const PAGE_H = 297;
const M = 15;
const CONTENT_W = PAGE_W - M * 2;
const BOTTOM = PAGE_H - 22;

const BRAND = [96, 13, 49];
const PINK = [222, 15, 83];
const INK = [35, 26, 30];
const MUTED = [111, 99, 104];
const LINE = [230, 221, 217];
const SOFT = [247, 243, 240];

function two(value) {
  return String(value).padStart(2, "0");
}

function stamp(date) {
  return `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}-${two(
    date.getHours(),
  )}${two(date.getMinutes())}`;
}

function prettyDate(date) {
  return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()} · ${two(
    date.getHours(),
  )}:${two(date.getMinutes())}`;
}

function prettyPhone(number) {
  const digits = String(number || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("57")) {
    return `+57 ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`;
  }
  return digits ? `+${digits}` : "";
}

function siteHost(config) {
  return String(config.siteUrl || "")
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
}

function resolveJsPdf(ctor) {
  if (ctor) return ctor;
  if (typeof globalThis !== "undefined" && globalThis.jspdf && globalThis.jspdf.jsPDF) {
    return globalThis.jspdf.jsPDF;
  }
  return null;
}

/**
 * Crea el PDF del pedido.
 * @param {{cart: Array, config: object, date?: Date, logoDataUrl?: string, jsPDFCtor?: Function}} options
 * @returns {{blob: Blob, filename: string, totals: object}}
 */
export function createOrderPdf({
  cart,
  config,
  date = new Date(),
  logoDataUrl = "",
  jsPDFCtor,
} = {}) {
  const JsPDF = resolveJsPdf(jsPDFCtor);
  if (!JsPDF) {
    throw new Error("No se pudo cargar jsPDF (assets/vendor/jspdf.umd.min.js).");
  }
  if (!Array.isArray(cart) || cart.length === 0) {
    throw new Error("El carrito está vacío.");
  }

  const ivaRate = config.showIva ? Number(config.ivaRate) || 0 : 0;
  const totals = computeTotals(cart, ivaRate);
  const units = cartCount(cart);
  const doc = new JsPDF({ unit: "mm", format: "a4", compress: true });
  const money = (value) => formatMoney(value, config);
  const qtyX = 130;
  const unitX = 166;
  const totalX = PAGE_W - M - 1;
  const productWidth = 100;

  let y = 0;
  let tableOpen = false;

  function cover() {
    if (logoDataUrl) {
      // El logo mide 1000 x 530 px.
      doc.addImage(logoDataUrl, "PNG", M, 11, 42, 42 * 0.53);
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.setTextColor(...BRAND);
      doc.text(config.businessName, M, 18);
    }

    doc.setTextColor(...BRAND);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12.5);
    doc.text("RESUMEN DE PEDIDO", PAGE_W - M, 16, { align: "right" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text(`Fecha: ${prettyDate(date)}`, PAGE_W - M, 21.5, { align: "right" });
    doc.text(`Ref. VD-${stamp(date)}`, PAGE_W - M, 26, { align: "right" });

    doc.setDrawColor(...PINK);
    doc.setLineWidth(0.8);
    doc.line(M, 39, PAGE_W - M, 39);

    /* Datos del comercio y de contacto. */
    let leftY = 45;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...BRAND);
    doc.text(config.businessName, M, leftY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(...INK);
    leftY += 4.5;
    if (config.nit) {
      doc.text(`NIT ${config.nit}`, M, leftY);
      leftY += 4.1;
    }
    if (config.address) {
      const addressLines = doc.splitTextToSize(config.address, 104);
      doc.text(addressLines, M, leftY);
      leftY += addressLines.length * 3.9;
    }

    let rightY = 45;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...BRAND);
    doc.text("Contacto", 128, rightY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(...INK);
    rightY += 4.5;
    const phone = prettyPhone(config.whatsappNumber);
    if (phone) {
      doc.text(`WhatsApp ${phone}`, 128, rightY);
      rightY += 4.1;
    }
    if (siteHost(config)) {
      doc.text(siteHost(config), 128, rightY);
      rightY += 4.1;
    }

    const dividerY = Math.max(leftY, rightY) + 1.8;
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.25);
    doc.line(M, dividerY, PAGE_W - M, dividerY);

    /* Aviso: el documento es un resumen, no una factura ni una confirmación. */
    const disclaimer =
      "Este documento es un resumen del pedido armado en el sitio web. No es una factura electrónica, un comprobante de pago ni una confirmación definitiva de compra.";
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(...MUTED);
    const disclaimerLines = doc.splitTextToSize(disclaimer, CONTENT_W);
    doc.text(disclaimerLines, M, dividerY + 4.6);
    y = dividerY + 4.6 + disclaimerLines.length * 3.6 + 4;
  }

  function runningHead(withTable) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    doc.setTextColor(...BRAND);
    doc.text(`${config.businessName} · Resumen de pedido (continuación)`, M, 14);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.3);
    doc.line(M, 17, PAGE_W - M, 17);
    y = 23;
    tableOpen = false;
    if (withTable) tableHead();
  }

  function tableHead() {
    doc.setFillColor(...SOFT);
    doc.rect(M, y, CONTENT_W, 8, "F");
    doc.setTextColor(...MUTED);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.4);
    doc.text("PRODUCTO", M + 2, y + 5.2);
    doc.text("CANT.", qtyX, y + 5.2, { align: "center" });
    doc.text("PRECIO UNIT.", unitX, y + 5.2, { align: "right" });
    doc.text("SUBTOTAL", totalX, y + 5.2, { align: "right" });
    y += 8;
    tableOpen = true;
  }

  function newPage(withTable) {
    doc.addPage();
    runningHead(withTable);
  }

  function ensureSpace(height, keepTable = false) {
    if (y + height <= BOTTOM) return;
    newPage(keepTable);
  }

  function footer() {
    const pages = doc.getNumberOfPages();
    const phone = prettyPhone(config.whatsappNumber);
    const host = siteHost(config);

    for (let page = 1; page <= pages; page += 1) {
      doc.setPage(page);
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.2);
      doc.line(M, PAGE_H - 14, PAGE_W - M, PAGE_H - 14);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.4);
      doc.setTextColor(...MUTED);
      doc.text(
        `${config.businessName}${host ? ` · ${host}` : ""}`,
        M,
        PAGE_H - 9,
      );
      if (phone) {
        doc.text(`WhatsApp ${phone}`, PAGE_W / 2, PAGE_H - 9, { align: "center" });
      }
      doc.text(`Página ${page} de ${pages}`, PAGE_W - M, PAGE_H - 9, {
        align: "right",
      });
    }
  }

  cover();
  tableHead();

  /* Productos. */
  for (const line of cart) {
    const nameLines = doc.splitTextToSize(line.name, productWidth);
    const hasVariant = Boolean(line.variant);
    const variantLines = hasVariant
      ? doc.splitTextToSize(line.variant, productWidth)
      : [];
    const rowHeight = Math.max(
      nameLines.length * 4.2 + variantLines.length * 3.7 + 5.2,
      11.5,
    );

    ensureSpace(rowHeight, true);

    const baseY = y + 5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.2);
    doc.setTextColor(...INK);
    doc.text(nameLines, M + 2, baseY);

    if (hasVariant) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.8);
      doc.setTextColor(...MUTED);
      doc.text(
        variantLines,
        M + 2,
        baseY + nameLines.length * 4.2,
      );
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.2);
    doc.setTextColor(...INK);
    doc.text(String(line.qty), qtyX, baseY, { align: "center" });
    doc.text(money(line.price), unitX, baseY, { align: "right" });

    doc.setFont("helvetica", "bold");
    doc.text(money(line.price * line.qty), totalX, baseY, { align: "right" });

    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.line(M, y + rowHeight, PAGE_W - M, y + rowHeight);
    y += rowHeight;
  }

  /* Totales del resumen. */
  y += 4;
  ensureSpace(34, false);

  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.25);
  doc.line(M, y, PAGE_W - M, y);
  y += 5.5;

  const labelX = 120;
  const summaryRows = [
    {
      label: `Subtotal de productos (${units} ${units === 1 ? "unidad" : "unidades"})`,
      value: money(totals.total),
      strong: true,
    },
  ];

  if (ivaRate > 0) {
    summaryRows.push(
      {
        label: `IVA incluido (${Math.round(ivaRate * 100)}%)`,
        value: money(totals.iva),
      },
      { label: "Base gravable", value: money(totals.base) },
    );
  }

  summaryRows.push(
    { label: "Envío", value: "Por confirmar" },
    { label: "Total", value: "Pendiente de confirmación", strong: true },
  );

  for (const row of summaryRows) {
    ensureSpace(6, false);
    doc.setFont("helvetica", row.strong ? "bold" : "normal");
    doc.setFontSize(row.strong ? 9.4 : 8.8);
    doc.setTextColor(...(row.strong ? INK : MUTED));
    doc.text(row.label, labelX, y, { align: "right" });
    doc.setTextColor(...(row.strong ? BRAND : INK));
    doc.setFont("helvetica", "bold");
    doc.text(row.value, totalX, y, { align: "right" });
    y += 5.4;
  }

  /* Notas y condiciones del pedido. */
  y += 2;
  const notes = [
    config.shippingNote,
    config.paymentNote,
    config.legalNote,
  ].filter(Boolean);

  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.2);
  ensureSpace(6, false);
  doc.line(M, y, PAGE_W - M, y);
  y += 5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(...MUTED);
  for (const note of notes) {
    const lines = doc.splitTextToSize(note, CONTENT_W);
    ensureSpace(lines.length * 3.6 + 2, false);
    doc.text(lines, M, y);
    y += lines.length * 3.6 + 1.8;
  }

  footer();

  return {
    blob: doc.output("blob"),
    filename: `resumen-pedido-${stamp(date)}.pdf`,
    totals,
  };
}
