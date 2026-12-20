/**
 * Configuración de la tienda.
 *
 * Este es el ÚNICO archivo que hay que tocar para cambiar el número de
 * WhatsApp, la llave de Bre-B o los textos de la tienda.
 * Después de cambiarlo, haz commit y push (o edítalo desde GitHub).
 */
export const CONFIG = {
  // Identidad de la empresa.
  businessName: "Variedades Dandy",
  nit: "1043870693-3",
  siteUrl: "https://variedadesdandy.shop",

  // WhatsApp del negocio, con indicativo y solo dígitos.
  whatsappNumber: "573132785380",

  // Formato de precios.
  locale: "es-CO",
  currency: "COP",

  // IVA: por ahora NO se muestra ni se discrimina, porque la facturación
  // electrónica está en trámite. Cuando esté lista, pon:
  //   ivaRate: 0.19,
  //   showIva: true,
  // y la tienda y el PDF volverán a mostrar "IVA incluido".
  ivaRate: 0,
  showIva: false,

  // Pago por Bre-B (llave del negocio).
  brebKey: "3102911425",
  brebHolder: "Variedades Dandy",

  // Textos que se muestran en el carrito y en el PDF.
  shippingNote:
    "El costo del envío se acuerda por WhatsApp según la ciudad y el barrio. La disponibilidad y el valor definitivo se confirman antes del pago.",
  paymentNote:
    "Pago por transferencia Bre-B a la llave 3102911425, a nombre de Variedades Dandy. Envía el comprobante por WhatsApp.",
  legalNote:
    "Precios en pesos colombianos (COP). Este documento es un resumen del pedido y no una factura electrónica ni una confirmación de compra.",

  // Datos del negocio.
  city: "Villavicencio",
  address: "Calle 24 A Sur 38-04, Villavicencio (Meta)",
};
