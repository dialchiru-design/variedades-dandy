/**
 * Generación del PDF del pedido con jsPDF (incluido en assets/vendor).
 * El PDF se genera en el propio dispositivo: no se envía nada a ningún servidor.
 */
import { computeTotals, formatMoney } from "./store.js";

const PAGE_W = 210;
const PAGE_H = 297;
const M = 15;
const CONTENT_W = PAGE_W - M * 2;

const BRAND = [96, 13, 49];
const PINK = [222, 15, 83];
const MUTED = [108, 90, 98];
const LINE = [236, 223, 229];
const SOFT = [250, 240, 244];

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
    throw new Error("La cesta está vacía.");
  }

  const ivaRate = config.showIva ? Number(config.ivaRate) || 0 : 0;
  const totals = computeTotals(cart, ivaRate);
  const doc = new JsPDF({ unit: "mm", format: "a4", compress: true });
  let y = 0;

  const money = (value) => formatMoney(value, config);

  function cover() {
    if (logoDataUrl) {
      // El logo mide 1000 x 530 px.
      doc.addImage(logoDataUrl, "PNG", M, 11, 44, 44 * 0.53);
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(17);
      doc.setTextColor(...BRAND);
      doc.text(config.businessName, M, 18);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...MUTED);
      doc.text(String(config.siteUrl).replace(/^https?:\/\//, ""), M, 24.5);
    }

    doc.setTextColor(...BRAND);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("PEDIDO", PAGE_W - M, 15, { align: "right" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text(prettyDate(date), PAGE_W - M, 20.5, { align: "right" });
    doc.text(`Ref. VD-${stamp(date)}`, PAGE_W - M, 25, { align: "right" });

    doc.setDrawColor(...PINK);
    doc.setLineWidth(0.8);
    doc.line(M, 41, PAGE_W - M, 41);

    y = 49;
  }

  function runningHead() {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...BRAND);
    doc.text(`${config.businessName} · Pedido (continuación)`, M, 14);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.3);
    doc.line(M, 17, PAGE_W - M, 17);
    y = 23;
  }

  function tableHead() {
    doc.setFillColor(...SOFT);
    doc.rect(M, y, CONTENT_W, 8, "F");
    doc.setTextColor(...MUTED);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.text("PRODUCTO", M + 2, y + 5.2);
    doc.text("CANT.", 128, y + 5.2, { align: "center" });
    doc.text("PRECIO", 160, y + 5.2, { align: "right" });
    doc.text("SUBTOTAL", PAGE_W - M - 1, y + 5.2, { align: "right" });
    y += 8;
  }

  function ensureSpace(height) {
    if (y + height > PAGE_H - 26) {
      doc.addPage();
      runningHead();
      tableHead();
    }
  }

  function footer() {
    const pages = doc.getNumberOfPages();
    const phone = prettyPhone(config.whatsappNumber);

    for (let page = 1; page <= pages; page += 1) {
      doc.setPage(page);
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.2);
      doc.line(M, PAGE_H - 14, PAGE_W - M, PAGE_H - 14);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text(
        `${config.businessName} · ${String(config.siteUrl).replace(/^https?:\/\//, "")}`,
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

  for (const line of cart) {
    const nameLines = doc.splitTextToSize(line.name, 96);
    const hasVariant = Boolean(line.variant);
    const rowHeight = Math.max(
      nameLines.length * 4.4 + (hasVariant ? 4 : 0) + 6,
      12,
    );

    ensureSpace(rowHeight);

    doc.setTextColor(...BRAND);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text(nameLines, M + 2, y + 5.5);

    if (hasVariant) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text(line.variant, M + 2, y + 5.5 + nameLines.length * 4.4);
    }

    doc.setTextColor(...BRAND);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text(String(line.qty), 128, y + 5.5, { align: "center" });
    doc.text(money(line.price), 160, y + 5.5, { align: "right" });

    doc.setFont("helvetica", "bold");
    doc.text(money(line.price * line.qty), PAGE_W - M - 1, y + 5.5, {
      align: "right",
    });

    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.line(M, y + rowHeight, PAGE_W - M, y + rowHeight);
    y += rowHeight;
  }

  ensureSpace(46);
  y += 6;

  const labelX = 152;
  const valueX = PAGE_W - M - 1;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...BRAND);
  doc.text("Total productos", labelX, y, { align: "right" });
  doc.text(money(totals.total), valueX, y, { align: "right" });

  if (ivaRate > 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text(
      `IVA incluido (${Math.round(ivaRate * 100)}%)`,
      labelX,
      y + 5.5,
      { align: "right" },
    );
    doc.text(money(totals.iva), valueX, y + 5.5, { align: "right" });
    doc.text("Base gravable", labelX, y + 10, { align: "right" });
    doc.text(money(totals.base), valueX, y + 10, { align: "right" });
    y += 10;
  }

  y += 10;

  const notes = [
    config.shippingNote,
    config.paymentNote,
    config.showIva
      ? `Los precios incluyen IVA (${Math.round(ivaRate * 100)}%). ${config.legalNote || ""}`.trim()
      : config.legalNote,
  ].filter(Boolean);

  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.2);
  doc.line(M, y - 4, PAGE_W - M, y - 4);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);

  for (const note of notes) {
    const lines = doc.splitTextToSize(note, CONTENT_W);
    ensureSpace(lines.length * 3.8 + 2);
    doc.text(lines, M, y);
    y += lines.length * 3.8 + 1.5;
  }

  footer();

  return {
    blob: doc.output("blob"),
    filename: `pedido-${stamp(date)}.pdf`,
    totals,
  };
}
