/**
 * Configuración de la tienda.
 *
 * Este es el ÚNICO archivo que hay que tocar para cambiar el número de
 * WhatsApp, el nombre del negocio o los datos del IVA.
 * Después de cambiarlo, haz commit y push (o edítalo desde GitHub).
 */
export const CONFIG = {
  // Nombre que aparece en la cabecera, en el PDF y en el mensaje de WhatsApp.
  businessName: "Variedades Dandy",

  // Web pública (se usa en el PDF y en los metadatos).
  siteUrl: "https://variedadesdandy.shop",

  // ⚠️ CAMBIAR: número de WhatsApp con indicativo de país, solo dígitos.
  // Ejemplo Colombia: "573001234567" (57 + número sin el 0 inicial).
  whatsappNumber: "",

  // Formato de precios.
  locale: "es-CO",
  currency: "COP",

  // IVA. Los precios que se muestran ya lo incluyen.
  // Si no eres responsable de IVA, pon ivaRate: 0 y showIva: false.
  ivaRate: 0.19,
  showIva: true,

  // Textos que se muestran en la cesta y en el PDF.
  shippingNote:
    "El valor del envío se acuerda por WhatsApp según la ciudad y el barrio.",
  paymentNote:
    "El pago y la entrega se coordinan directamente por WhatsApp.",
  legalNote: "Precios en pesos colombianos (COP).",

  // Datos de contacto (opcional, se muestran en la página de información legal).
  contactEmail: "",
  contactCity: "",
};
