/**
 * Navegación compartida por la tienda y la página legal:
 * menú móvil, desplegable de categorías y año del pie de página.
 */
import { CATEGORIES } from "./store.js";

const menuToggle = document.querySelector("#menu-toggle");
const mobileMenu = document.querySelector("#mobile-menu");

function setMenu(open) {
  if (!menuToggle || !mobileMenu) return;
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
  mobileMenu.hidden = !open;
}

export function closeMobileMenu() {
  setMenu(false);
}

/* Categorías: se generan desde una sola lista (store.js). */
for (const container of document.querySelectorAll("[data-category-menu]")) {
  container.innerHTML = CATEGORIES.map(
    (category) =>
      `<a href="./?categoria=${encodeURIComponent(category.value)}#catalogo" data-category-link="${category.value}">${category.label}</a>`,
  ).join("");
}

/* Desplegable de categorías en escritorio. */
for (const details of document.querySelectorAll(".nav-cats")) {
  const summary = details.querySelector("summary");

  document.addEventListener("click", (event) => {
    if (details.open && !details.contains(event.target)) details.open = false;
  });

  details.addEventListener("click", (event) => {
    if (event.target.closest("a")) details.open = false;
  });

  details.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && details.open) {
      details.open = false;
      if (summary) summary.focus();
    }
  });
}

/* Menú móvil. */
if (menuToggle && mobileMenu) {
  menuToggle.addEventListener("click", () => {
    setMenu(mobileMenu.hidden);
  });

  mobileMenu.addEventListener("click", (event) => {
    if (event.target.closest("a")) closeMobileMenu();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menuToggle.getAttribute("aria-expanded") === "true") {
      closeMobileMenu();
      menuToggle.focus();
    }
  });

  document.addEventListener("click", (event) => {
    if (
      menuToggle.getAttribute("aria-expanded") === "true" &&
      !event.target.closest(".site-header")
    ) {
      closeMobileMenu();
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 1080) closeMobileMenu();
  });
}

/* Año del pie de página. */
for (const node of document.querySelectorAll("[data-year]")) {
  node.textContent = String(new Date().getFullYear());
}
