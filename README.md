# Variedades Dandy — tienda virtual

Tienda estática publicada con **GitHub Pages** en <https://variedadesdandy.shop>
(dominio comprado en Hostinger, DNS en Cloudflare). No hay servidor ni base de
datos: el catálogo es un archivo JSON y los pedidos se cierran por WhatsApp con
un PDF adjunto.

## Cómo funciona

```
index.html                  Tienda: catálogo, filtros y cesta
legal.html                  Información legal (completar datos)
data/products.json          Lista de productos (lo que edita Pages CMS)
assets/images/products/     Fotografías de productos
assets/js/config.js         Configuración: WhatsApp, IVA, textos
assets/js/store.js          Lógica de precios y cesta
assets/js/pdf.js            Genera el PDF del pedido
assets/js/app.js            Página: catálogo, cesta y envío por WhatsApp
assets/css/styles.css       Estilos
assets/vendor/              jsPDF 2.5.2 (MIT), incluido para no depender de CDN
.pages.yml                  Configuración de Pages CMS
CNAME                       Dominio de GitHub Pages
```

1. La tienda descarga `data/products.json` y muestra los productos
   disponibles (`available: true`).
2. La cesta se guarda en el navegador (`localStorage`), así que no se pierde al
   cerrar la pestaña.
3. Al pulsar **Enviar pedido por WhatsApp** se genera el PDF con productos,
   cantidades, total (IVA incluido) y desglose de IVA:
   - En el móvil (Android/iOS) se abre el menú de compartir con el PDF adjunto:
     elige WhatsApp y se abre el chat con tu número.
   - En el ordenador el PDF se descarga y se abre WhatsApp Web con el mensaje
     escrito; hay que adjuntar el PDF descargado.
4. En la cesta también está **Descargar PDF** por si se quiere enviar a mano.
5. El envío no se cobra en la web: se acuerda por WhatsApp. Los precios de los
   productos se muestran con **IVA incluido**.

## Configurar el número de WhatsApp (obligatorio)

Abre `assets/js/config.js` y rellena `whatsappNumber` con indicativo de país y
sin espacios ni signos, por ejemplo Colombia: `"573001234567"`.

Mientras esté vacío, el botón de enviar aparece desactivado y se avisa en la
cesta. En el mismo archivo se ajustan nombre del negocio, textos de envío/pago y
el IVA:

- `ivaRate: 0.19` y `showIva: true` → muestra «IVA incluido» y el desglose
  (base gravable + IVA) en el PDF.
- Si no eres responsable de IVA: `ivaRate: 0` y `showIva: false`.

## Editar productos desde el teléfono (Pages CMS)

Todo el catálogo está en un solo archivo `data/products.json`, editado como
lista desde [Pages CMS](https://app.pagescms.org):

1. Entrar a <https://app.pagescms.org> e iniciar sesión con GitHub.
2. Abrir el repositorio `dialchiru-design/variedades-dandy`.
3. En **Productos**:
   - **Añadir producto**: botón de añadir y rellenar nombre, descripción,
     precio (COP, IVA incluido), categoría, foto y *Disponible*.
   - **Quitar de la venta sin borrar**: apagar *Disponible*. El producto queda
     como «Agotado» y no se puede añadir a la cesta.
   - **Borrar del todo**: eliminar el elemento de la lista.
   - **Tallas/colores**: campo opcional *Tallas y colores*; cada opción puede
     tener su propio precio y su propio interruptor de disponibilidad.
4. Guardar. Pages CMS hace un commit en `main`; GitHub Pages publica el cambio
   en uno o dos minutos.

Para que tu madre edite desde su teléfono necesita una cuenta de GitHub:
créale una y añádela en GitHub → repo → *Settings → Collaborators → Add people*
con permiso de escritura. Después entra a Pages CMS con esa cuenta.

> Las fotos se suben desde el mismo formulario y se guardan en
> `assets/images/products`. Se recomienda que pesen menos de 1 MB.

## Publicar cambios de código

```bash
cd ~/variedades-dandy
git add -A
git commit -m "Descripción del cambio"
git push origin main
```

GitHub Pages sirve la rama `main` en la raíz del repo. El `CNAME` ya apunta a
`variedadesdandy.shop` y el dominio está detrás de Cloudflare.

## IVA y aspecto legal (Colombia)

- Los precios que se muestran incluyen el IVA del 19 % (Ley 1480 de 2011: el
  precio de venta al público se informa con impuestos incluidos).
- En el PDF se discrimina la base gravable y el IVA incluido en el total.
- Esto supone que estás registrado como **responsable de IVA** con RUT. Si no lo
  estás, no debes cobrar IVA: pon `ivaRate: 0` y `showIva: false` y consulta a un
  contador.
- La obligación de **factura electrónica** ante la DIAN es independiente de esta
  web; infórmate con tu contador o con los servicios gratuitos de la DIAN.
- Antes de publicar, completa los datos reales en `legal.html` (razón social,
  NIT, dirección, teléfono, correo, plazos de cambios y horario de atención).
- No se recogen datos personales en la web: el pedido solo viaja por WhatsApp.

## Notas

- Este proyecto ya no usa `scripts/generate-product-index.mjs` ni
  `data/products/*.json` (el catálogo ahora vive en `data/products.json`). Se
  dejaron en el repo sin tocar por si se quieren usar como referencia o
  eliminarlos más adelante.
- La tienda pide `data/products.json` con un parámetro anti-caché para que los
  cambios de Pages CMS se vean en cuanto GitHub Pages termina de publicar.
