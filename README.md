# Variedades Dandy — tienda virtual + app de inventario

Tienda estática publicada con **GitHub Pages** en <https://variedadesdandy.shop>
(dominio en Hostinger, DNS en Cloudflare). No hay servidor ni base de datos
propia: el catálogo es un archivo JSON en GitHub, los pedidos se cierran por
**WhatsApp** con un **PDF adjunto** y el pago es por **Bre-B**.

La madre de la dueña edita el inventario desde su teléfono con la app
**Dandy Inventario** (APK de Android) o desde el navegador en
<https://variedadesdandy.shop/admin/>.

## Cómo funciona

```
index.html                    Tienda: catálogo, búsqueda, carrito y PDF
legal.html                    Términos, privacidad y política de cambios
data/products.json            Lista de productos (catálogo único)
assets/images/products/       Fotografías de productos
assets/images/                Logo y marca (SVG + PNG para el PDF)
assets/js/config.js           WhatsApp, Bre-B, NIT, textos
assets/js/store.js            Categorías, precios, carrito y mensaje de WhatsApp
assets/js/site.js             Menú móvil y categorías compartidas
assets/js/pdf.js              Resumen del pedido en PDF con el logo
assets/js/app.js              Catálogo, ficha, carrito, Bre-B y WhatsApp
assets/css/styles.css         Estilos de la tienda y de la página legal
assets/vendor/                jsPDF 2.5.2 (MIT), incluido sin CDN
admin/                        App web de inventario (HTML/CSS/JS, sin deps)
apk/                          Proyecto Android (WebView) y script de compilación
apk/variedades-dandy-inventario.apk   APK firmada, lista para instalar
.pages.yml                    Configuración de Pages CMS (opcional)
CNAME                         Dominio de GitHub Pages
```

1. La tienda descarga `data/products.json?v=…` y muestra los productos
   disponibles (`available: true`), con búsqueda, filtros por categoría y
   ficha de producto. La búsqueda y la categoría quedan en la dirección
   (`?q=…&categoria=…`) para poder compartir enlaces.
2. El carrito se guarda en el navegador (`localStorage`); sobrevive al cierre
   de la pestaña. Se pueden ajustar cantidades, quitar productos o vaciarlo
   con confirmación. El resumen muestra unidades, subtotal de productos,
   envío «por confirmar» y total «pendiente de confirmación»: el subtotal no
   es el total definitivo del pedido.
3. Al pulsar **Enviar pedido por WhatsApp** se genera el PDF «Resumen de
   pedido» con logo, fecha, datos del comercio, productos, variantes,
   cantidades, precios y totales pendientes:
   - En el móvil (Android/iOS) se abre el menú de compartir con el PDF
     adjunto y el mensaje escrito.
   - En el ordenador el PDF se descarga y se abre WhatsApp con el mensaje
     escrito; hay que adjuntar el PDF descargado.
   - Abrir WhatsApp no vacía el carrito ni confirma la compra: el
     establecimiento confirma disponibilidad, envío y valor final.
4. **Descargar PDF** también está disponible en el carrito. El documento es
   un resumen de pedido, no una factura electrónica ni una confirmación de
   compra.
5. El envío no se cobra en la web: se acuerda por WhatsApp según la ciudad y
   el barrio. El pago es por **Bre-B** a la llave **3102911425** (a nombre de
   Variedades Dandy), después de confirmar el pedido y el valor; la llave se
   muestra en la tienda, el carrito y el PDF, con botón para copiarla.
6. **IVA:** por ahora los precios se muestran en pesos colombianos (COP) sin
   discriminar IVA (`ivaRate: 0`, `showIva: false`) mientras avanza la
   facturación electrónica. Cuando esté lista, se cambia en `config.js` y la
   tienda y el PDF vuelven a mostrar «IVA incluido» y el desglose.

## Categorías

La lista única está en `assets/js/store.js` (`CATEGORIES`). Al cambiarla hay
que sincronizarla manualmente en `admin/admin.js` y en `.pages.yml`:

- Ropa para dama (`ropa-dama`)
- Ropa para caballero (`ropa-caballero`)
- Ropa para niños (`ropa-ninos`)
- Ropa interior (`ropa-interior`)
- Medias (`medias`)
- Camisetas (`camisetas`)
- Sudaderas (`sudaderas`)
- Pantalonetas (`pantalonetas`)
- Artículos para el hogar (`hogar`)
- Productos de plástico (`plasticos`)
- Vasos y recipientes (`vasos`)
- Artículos de belleza (`belleza`)
- Accesorios para mascotas (`mascotas`)
- Materas y almohadas (`materas-almohadas`)
- Otros productos (`otros`)

Los filtros visibles solo muestran las categorías que tienen productos
publicados (o la categoría seleccionada en la dirección). Un producto con una
categoría desconocida se agrupa en «Otros productos».

## Configuración (`assets/js/config.js`)

- `whatsappNumber`: WhatsApp del negocio, con indicativo y solo dígitos
  (`"573132785380"`).
- `businessName`, `nit`, `siteUrl`, `city`, `address`: datos del comercio que
  aparecen en la tienda, la página legal y el PDF.
- `brebKey` / `brebHolder`: llave Bre-B y titular que se muestran en la tienda,
  el carrito y el PDF.
- `ivaRate` y `showIva`: `0` / `false` mientras no se discrimina IVA. Para
  mostrarlo: `ivaRate: 0.19`, `showIva: true`.
- `shippingNote`, `paymentNote`, `legalNote`: textos del carrito y del PDF.

## App de inventario «Dandy Inventario»

### Qué permite hacer

- Ver todos los productos, buscar y filtrar por categoría.
- **Prender o apagar** un producto en la lista (disponible / agotado) con un
  interruptor, sin entrar a editarlo.
- **Crear, editar y eliminar** productos: nombre, descripción, precio (COP),
  categoría, disponibilidad, foto y opciones de talla/color con precio y
  disponibilidad propios.
- **Elegir la foto desde el teléfono** (galería): la app la reduce a 1280 px
  como máximo y la convierte a JPG antes de subirla a
  `assets/images/products/`.
- Cada guardado es un **commit** directo en `main`; GitHub Pages publica el
  cambio en **1–2 minutos**. Si hay un conflicto con otro guardado, la app
  reintenta sola con la versión más reciente.
- Todo se guarda con el formato del catálogo:
  `{name, description, price, category, available, image, variants?}`.

### Código de acceso (token de GitHub)

La app no tiene contraseña propia: usa un **token fino (fine-grained PAT)** de
GitHub que se guarda solo en el teléfono (`localStorage`, clave
`vd_admin_token`). La primera vez hay que crearlo y pegarlo en la pantalla de
inicio; la propia app trae las instrucciones paso a paso. Resumen:

1. Entrar a <https://github.com> con la cuenta dueña del repositorio
   `dialchiru-design/variedades-dandy`.
2. **Settings → Developer settings → Personal access tokens → Fine-grained
   tokens → Generate new token**.
3. Nombre: *Inventario Dandy*; expiración: *No expiration*.
4. **Repository access:** *Only select repositories* → `variedades-dandy`.
5. **Repository permissions → Contents:** *Read and write*.
6. Generar, copiar el código (`github_pat_…`) y pegarlo en la app con
   **Conectar**.
7. Se puede comprobar o borrar el código en **⚙ Configuración** dentro de la
   app, o revocarlo en GitHub.

### Instalar la APK en el teléfono

- Descargar <https://variedadesdandy.shop/apk/variedades-dandy-inventario.apk>
  desde el navegador del Android, o enviarla por WhatsApp/almacenamiento.
- Al abrirla, Android pedirá permitir «instalar apps desconocidas» para el
  navegador o la app de archivos. Aceptar e instalar.
- La app se llama **Dandy Inventario**, pesa ~170 KB y abre
  `https://variedadesdandy.shop/admin/` dentro de un WebView propio:
  - solo las direcciones `/admin/…` se quedan dentro; otros enlaces (la
    tienda, WhatsApp, etc.) se abren en el navegador;
  - el botón **atrás** de Android primero cierra el formulario, la hoja de
    configuración o el diálogo de confirmación que esté abierto;
  - muestra barra de progreso, pantalla de marca al abrir y aviso con
    «Reintentar» si no hay internet;
  - pide la foto desde la galería del teléfono.
- Requiere **Android 7.0 o superior** (`minSdk 24`). También se puede usar el
  panel desde el navegador en <https://variedadesdandy.shop/admin/>.

### Recompilar la APK

La APK se compila sin Gradle (solo SDK + JDK), desde la raíz del repo:

```bash
./apk/build.sh
```

- Usa `ANDROID_HOME` (por defecto `~/Android/Sdk`), build-tools 36 y
  platform `android-35`; el JDK por defecto es el de Android Studio (se puede
  cambiar con `VD_JDK`).
- Código fuente: `apk/src/main/java/shop/variedadesdandy/inventario/MainActivity.java`,
  `apk/src/main/AndroidManifest.xml` y recursos en `apk/src/main/res/`.
- La **llave de firma y su contraseña viven fuera del repo**, en
  `~/Documentos/Catalogo_Tienda/llaves/` (`variedades-dandy-inventario.jks` y
  `.pass`). Si se pierden, las actualizaciones no se podrán instalar encima de
  la app existente: hay que respaldarlas. El script crea la llave solo si no
  existe, así que conviene no borrar esa carpeta.
- Salida: `apk/variedades-dandy-inventario.apk` (firmada con v2/v3).

### Alternativa: Pages CMS

El catálogo sigue siendo compatible con [Pages CMS](https://app.pagescms.org)
(`.pages.yml`): entrar con GitHub, abrir `dialchiru-design/variedades-dandy` y
editar la lista **Productos**. Para que otra persona lo use necesita cuenta de
GitHub añadida como colaboradora del repo. La app de inventario no necesita
cuenta de GitHub propia ni colaboradores: solo el token fino.

## Publicar cambios de código

```bash
cd ~/variedades-dandy
git add -A
git commit -m "Descripción del cambio"
git push origin main
```

GitHub Pages sirve la rama `main` en la raíz del repo. El `CNAME` ya apunta a
`variedadesdandy.shop` y el dominio está detrás de Cloudflare.

## Datos del negocio y aspectos legales (Colombia)

- **Variedades Dandy** — Calle 24 A Sur 38-04, Villavicencio (Meta).
- Contacto: solo por **WhatsApp +57 313 278 5380** (no se publica correo).
- **NIT:** `1043870693-3`, publicado en `legal.html` como NIT del comercio.
  No se incluyen otros datos de identificación personal.
- **Precios:** en pesos colombianos (COP). Por ahora **sin IVA discriminado**
  (`ivaRate: 0`, `showIva: false`) mientras se tramita la facturación
  electrónica ante la DIAN; cuando esté lista, activar IVA en `config.js`.
- **Pago:** por **Bre-B** a la llave **3102911425**; el comprobante se envía
  por WhatsApp.
- **Envíos:** se acuerdan por WhatsApp según ciudad y barrio.
- **Cambios y devoluciones:** no se ofrecen cambios voluntarios. Solo aplican
  el derecho de retracto (5 días hábiles) y la garantía legal. No se aceptan
  cambios ni devoluciones de prendas íntimas (medias, panties, boxers,
  sostenes) por higiene, salvo defecto de fábrica cubierto por la garantía.
  El detalle está en `legal.html`.
- La tienda no recoge datos personales en servidores propios: el pedido viaja
  solo por WhatsApp. El detalle del tratamiento de datos está en `legal.html`.
- Antes de publicar cambios legales, revisar `legal.html` y el texto de
  `assets/js/config.js`.

## Notas

- `scripts/generate-product-index.mjs` y `data/products/*.json` son legado de
  una versión anterior; no se usan y se dejaron sin tocar por si acaso.
- El catálogo se pide con un parámetro anti-caché (`?v=…`) para que los
  cambios se vean apenas GitHub Pages termina de publicar.
- Archivos de prueba (`admin/_stub.js`, `admin/_test.js`, `admin/_test.html`,
  `_pdftest.html`, `_test.html`, `_shot.html`) no forman parte de la tienda y
  no deben publicarse.
- La cabecera y el pie son iguales en `index.html` y `legal.html`; el menú
  móvil y el año del pie se cargan con `assets/js/site.js`.
