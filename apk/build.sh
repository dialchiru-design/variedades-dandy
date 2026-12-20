#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Variedades Dandy · Inventario — compila y firma la APK sin Gradle.
#
# Requisitos: Android SDK (build-tools 36 + platform android-35) y un JDK 17+.
# Uso:
#   ./apk/build.sh
# Variables opcionales:
#   ANDROID_HOME   ruta del SDK            (por defecto ~/Android/Sdk)
#   VD_JDK         carpeta bin del JDK     (por defecto el JBR de Android Studio)
#   VD_KEYDIR      carpeta de la llave     (por defecto ~/Documentos/Catalogo_Tienda/llaves)
#
# La llave de firma y su contraseña se guardan FUERA del repositorio.
# Si la llave no existe, se crea una vez; no se debe perder porque las
# actualizaciones de la app tienen que firmarse con la misma llave.
# ---------------------------------------------------------------------------
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SDK="${ANDROID_HOME:-$HOME/Android/Sdk}"
BT="${VD_BUILD_TOOLS:-$SDK/build-tools/36.0.0}"
PLATFORM="${VD_PLATFORM:-$SDK/platforms/android-35/android.jar}"
JDK="${VD_JDK:-$HOME/Descargas/android-studio-rabbit3-linux/android-studio/jbr/bin}"
KEYDIR="${VD_KEYDIR:-$HOME/Documentos/Catalogo_Tienda/llaves}"
KS="$KEYDIR/variedades-dandy-inventario.jks"
KS_PASS_FILE="$KEYDIR/variedades-dandy-inventario.pass"
KS_ALIAS="inventario"
OUT="$HERE/variedades-dandy-inventario.apk"
BUILD="$HERE/.build"

for tool in "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" "$JDK/javac" "$JDK/keytool"; do
  if [ ! -x "$tool" ]; then
    echo "Falta la herramienta: $tool" >&2
    exit 1
  fi
done
if [ ! -f "$PLATFORM" ]; then
  echo "Falta android.jar en: $PLATFORM" >&2
  exit 1
fi

# d8 es un script que invoca `java`; nos aseguramos de que lo encuentre.
export PATH="$JDK:$PATH"

# 1. Llave de firma (se crea solo la primera vez).
if [ ! -f "$KS" ] || [ ! -f "$KS_PASS_FILE" ]; then
  mkdir -p "$KEYDIR"
  chmod 700 "$KEYDIR"
  if [ ! -f "$KS_PASS_FILE" ]; then
    { head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24; echo; } > "$KS_PASS_FILE"
    chmod 600 "$KS_PASS_FILE"
  fi
  PASS="$(cat "$KS_PASS_FILE")"
  echo "Creando llave de firma nueva en $KS …"
  "$JDK/keytool" -genkeypair -v \
    -keystore "$KS" -storetype PKCS12 \
    -alias "$KS_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$PASS" -keypass "$PASS" \
    -dname "CN=Variedades Dandy, O=Variedades Dandy, OU=Inventario, L=Villavicencio, ST=Meta, C=CO" \
    >/dev/null 2>&1
  chmod 600 "$KS"
  echo "Guarda una copia de $KEYDIR (llave + contraseña): sin ella no se podrán instalar actualizaciones."
fi

# 2. Limpiar y preparar carpetas de trabajo.
rm -rf "$BUILD"
mkdir -p "$BUILD/gen" "$BUILD/classes" "$BUILD/dex"

# 3. Compilar recursos y enlazarlos con el manifiesto.
"$BT/aapt2" compile --dir "$HERE/src/main/res" -o "$BUILD/res.zip"
"$BT/aapt2" link \
  -o "$BUILD/base.apk" \
  -I "$PLATFORM" \
  --manifest "$HERE/src/main/AndroidManifest.xml" \
  --java "$BUILD/gen" \
  --auto-add-overlay \
  "$BUILD/res.zip"

# 4. Compilar el código Java.
find "$HERE/src/main/java" "$BUILD/gen" -name '*.java' > "$BUILD/sources.txt"
"$JDK/javac" --release 17 -encoding UTF-8 -Xlint:-options \
  -classpath "$PLATFORM" -d "$BUILD/classes" @"$BUILD/sources.txt"

# 5. Convertir a DEX.
find "$BUILD/classes" -name '*.class' > "$BUILD/classes.txt"
"$BT/d8" --release --lib "$PLATFORM" --min-api 24 --output "$BUILD/dex" @"$BUILD/classes.txt"

# 6. Empaquetar, alinear y firmar.
cp "$BUILD/base.apk" "$BUILD/unsigned.apk"
(cd "$BUILD/dex" && zip -q -X "$BUILD/unsigned.apk" classes.dex)
"$BT/zipalign" -f -p 4 "$BUILD/unsigned.apk" "$BUILD/aligned.apk"
KS_VALUE="$(cat "$KS_PASS_FILE")"
export VD_KS_PASS="$KS_VALUE"
"$BT/apksigner" sign \
  --ks "$KS" --ks-key-alias "$KS_ALIAS" \
  --ks-pass env:VD_KS_PASS --key-pass env:VD_KS_PASS \
  --v1-signing-enabled true --v2-signing-enabled true --v4-signing-enabled false \
  --out "$OUT" "$BUILD/aligned.apk"
"$BT/apksigner" verify --verbose "$OUT" | head -4
"$BT/aapt" dump badging "$OUT" | grep -E "^(package|application-label|sdkVersion|targetSdkVersion|launchable-activity):" || true

echo "APK lista: $OUT ($(du -h "$OUT" | cut -f1))"
