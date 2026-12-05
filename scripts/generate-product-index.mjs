import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const productsDirectory = path.join(projectRoot, "data", "products");
const indexPath = path.join(projectRoot, "data", "products.json");

const allowedCategories = new Set([
  "medias",
  "sudaderas",
  "pantalonetas",
  "camisetas",
  "ropa-interior",
]);

/**
 * Comprueba que un producto tenga la estructura mínima del catálogo.
 * Las reglas internas de las variantes quedan abiertas por ahora.
 */
function validateProduct(product) {
  const errors = [];

  if (product === null || typeof product !== "object" || Array.isArray(product)) {
    return ["el contenido debe ser un objeto JSON"];
  }

  if (typeof product.name !== "string" || product.name.trim() === "") {
    errors.push('el campo "name" debe ser un texto no vacío');
  }

  if (typeof product.description !== "string") {
    errors.push('el campo "description" debe ser texto');
  }

  if (
    typeof product.price !== "number" ||
    !Number.isFinite(product.price) ||
    product.price < 0
  ) {
    errors.push('el campo "price" debe ser un número mayor o igual que 0');
  }

  if (
    typeof product.category !== "string" ||
    !allowedCategories.has(product.category)
  ) {
    errors.push(
      `el campo "category" debe ser una de estas opciones: ${[
        ...allowedCategories,
      ].join(", ")}`,
    );
  }

  if (typeof product.available !== "boolean") {
    errors.push('el campo "available" debe ser booleano');
  }

  if (typeof product.image !== "string" || product.image.trim() === "") {
    errors.push('el campo "image" debe ser un texto no vacío');
  }

  if (product.variants !== undefined) {
    if (!Array.isArray(product.variants)) {
      errors.push('el campo "variants" debe ser una lista de objetos');
    } else if (
      product.variants.some(
        (variant) =>
          variant === null || typeof variant !== "object" || Array.isArray(variant),
      )
    ) {
      errors.push('cada elemento de "variants" debe ser un objeto');
    }
  }

  return errors;
}

/**
 * Lee y valida todos los productos JSON del directorio de origen.
 */
async function readProducts() {
  let entries;

  try {
    entries = await readdir(productsDirectory, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") {
      return { products: [], errors: [] };
    }

    throw error;
  }

  const productFiles = entries
    .filter((entry) => entry.isFile() && path.extname(entry.name) === ".json")
    .sort((first, second) => first.name.localeCompare(second.name));
  const products = [];
  const errors = [];

  for (const entry of productFiles) {
    const filePath = path.join(productsDirectory, entry.name);
    let product;

    try {
      const fileContent = await readFile(filePath, "utf8");
      product = JSON.parse(fileContent);
    } catch (error) {
      const reason = error instanceof SyntaxError ? "JSON no válido" : error.message;
      errors.push(`${entry.name}: ${reason}`);
      continue;
    }

    const validationErrors = validateProduct(product);

    if (validationErrors.length > 0) {
      errors.push(
        `${entry.name}:\n${validationErrors.map((error) => `  - ${error}`).join("\n")}`,
      );
      continue;
    }

    products.push(product);
  }

  return { products, errors };
}

/**
 * Genera el índice JSON legible para el catálogo estático.
 */
async function generateProductIndex() {
  const { products, errors } = await readProducts();

  if (errors.length > 0) {
    console.error("No se generó el índice porque se encontraron productos inválidos:");
    console.error(errors.join("\n"));
    process.exitCode = 1;
    return;
  }

  await mkdir(path.dirname(indexPath), { recursive: true });
  await writeFile(indexPath, `${JSON.stringify(products, null, 2)}\n`, "utf8");

  if (products.length === 0) {
    console.log("No se encontraron productos. Se generó data/products.json con un arreglo vacío.");
    return;
  }

  console.log(`Índice generado correctamente: ${products.length} productos en data/products.json`);
}

try {
  await generateProductIndex();
} catch (error) {
  console.error(`No se pudo generar el índice: ${error.message}`);
  process.exitCode = 1;
}
