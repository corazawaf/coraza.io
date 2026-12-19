---
title: "Normalización de rutas"
description: "Cómo expone Coraza la ruta de la solicitud a las reglas, por qué REQUEST_FILENAME no detecta variantes no canónicas y cómo lo soluciona t:normalizePath."
lead: "Coraza no normaliza la ruta de la solicitud. Esta página muestra qué contienen las variables de ruta y cómo escribir reglas de ruta que cubran también las variantes no canónicas."
date: 2026-12-19T00:00:00+00:00
lastmod: 2026-12-19T00:00:00+00:00
draft: false
images: []
weight: 350
toc: true
---

## Variables de ruta

| Variable | Contenido |
|----------|-----------|
| `REQUEST_URI` | Ruta y query string tal como se recibieron, sin decodificar las secuencias `%XX`. Un destino en forma absoluta pierde el esquema y el host, y un `#` sin escapar antes de cualquier `?` descarta el fragmento. |
| `REQUEST_URI_RAW` | El destino de la solicitud literal, antes de cualquier análisis. Sirve para las reglas que necesitan el fragmento. |
| `REQUEST_FILENAME` | La ruta sin el query string. Se decodifican las secuencias `%XX` siempre que el URI se analice correctamente. Tras un escape mal formado como `%zz` queda como se recibió y se activa `URI_PARSE_ERROR`. Un `#` sin escapar también activa el indicador y descarta el fragmento, pero la ruta sí se decodifica. No se normaliza. |
| `REQUEST_BASENAME` | La parte de `REQUEST_FILENAME` posterior a la última `/` o `\`, o la ruta completa si termina en una. |

Las barras repetidas y los segmentos `.` y `..` se conservan. Es deliberado.

## Efecto en las reglas

```apache
SecRule REQUEST_FILENAME "@streq /admin/secret" "id:1,phase:1,deny,status:403"
```

Resultados con Coraza v3.8.2 y `SecRuleEngine On`, con rutas sin query string:

| Ruta de la solicitud | Sin transformación | `t:normalizePath` | `t:normalizePathWin` |
|----------------------|--------------------|-------------------|----------------------|
| `/admin/secret` | bloqueada | bloqueada | bloqueada |
| `//admin/secret` | permitida | bloqueada | bloqueada |
| `/admin//secret` | permitida | bloqueada | bloqueada |
| `/./admin/secret` | permitida | bloqueada | bloqueada |
| `/%2e/admin/secret` | permitida | bloqueada | bloqueada |
| `/foo/../admin/secret` | permitida | bloqueada | bloqueada |
| `/admin\secret` | permitida | permitida | bloqueada |

Muchos servidores de aplicación resuelven a `/admin/secret` las variantes no canónicas distintas de `\`. Algunos servidores, sobre todo los orientados a Windows, tratan `\` como separador. `REQUEST_URI` da los mismos resultados, salvo en las variantes con secuencias `%XX` como `/%2e/`. Con query string, `@streq` sobre `REQUEST_URI` nunca coincide con la ruta sola, así que conviene anclar las reglas de ruta a `REQUEST_FILENAME`.

## Transformaciones

- `t:normalizePath` colapsa las barras repetidas, elimina los segmentos `.`, resuelve los segmentos `..` y conserva la barra final.
- `t:normalizePathWin` hace lo mismo después de convertir `\` en `/`. Además elimina los sufijos de flujos de datos alternativos de NTFS y los puntos y espacios finales de cada componente.
- `normalisePath` y `normalisePathWin` son variantes aceptadas de las mismas transformaciones.

`REQUEST_FILENAME` ya llega decodificada salvo que el URI tenga un escape mal formado, así que `t:urlDecode` antes de `t:normalizePath` solo hace falta en las reglas que deban cubrir ese caso, o que protejan un upstream que decodifica por segunda vez: `/%252e/admin/secret` llega a la regla como `/%2e/admin/secret` y solo `t:urlDecode,t:normalizePath` lo bloquea. `t:urlDecode` también convierte un `+` literal en un espacio, así que `/admin+secret` deja de coincidir con `@streq /admin+secret`. Si el upstream conserva el `+`, conviene mantener una regla solo con `t:normalizePath` junto a la decodificada. Conviene añadir `t:normalizePath` a toda regla anclada a una ruta:

```apache
SecRule REQUEST_FILENAME "@streq /admin/secret" "id:2,phase:1,t:normalizePath,deny,status:403"
```

`t:normalizePath` conserva la barra final, y una ruta que termina en `/.` o `/..` acaba en una, así que `@streq /admin/secret` sigue sin coincidir con `/admin/secret/`. Se cubren ambas con `@rx ^/admin/secret/?$`.

Se omite solo cuando la regla busca anomalías en la ruta, como `//` o `/../`. Esa regla necesita el valor sin procesar.

## Por qué el motor no normaliza

- Cambiaría en silencio el significado de todas las reglas existentes.
- Se alejaría de ModSecurity y SecLang, con los que Coraza busca ser compatible.
- Las reglas dejarían de detectar anomalías en la ruta, porque el motor las habría eliminado antes de evaluarlas.

## Despliegue

nginx fusiona las barras por defecto. Envoy no: `normalize_path` y `merge_slashes` valen `false` por defecto (la documentación de Envoy indica que el valor de `normalize_path` puede cambiar), de modo que un conector como `coraza-proxy-wasm` entrega a Coraza la ruta sin cambios. Se configuran en el HTTP connection manager:

```yaml
normalize_path: true
merge_slashes: true
path_with_escaped_slashes_action: UNESCAPE_AND_REDIRECT
```

`path_with_escaped_slashes_action` cubre `%2F` y `%5C`. `UNESCAPE_AND_REDIRECT` redirige la solicitud a la ruta sin escapar y `REJECT_REQUEST` responde con un 400. Envoy rechaza las solicitudes gRPC con estas secuencias con cualquiera de las dos acciones, con el estado gRPC INTERNAL (13), porque los clientes gRPC no siguen redirecciones. En los listeners gRPC conviene usar `REJECT_REQUEST`. Conviene mantener también `t:normalizePath` en las reglas, porque pueden desplegarse en entornos cuyo proxy no se controla.
