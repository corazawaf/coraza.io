---
title: "Ya está aquí Coraza 3.9.0"
description: "Dieciocho avisos de seguridad, un REQUEST_URI decodificado, anclas de @rx que se comportan como en ModSecurity, un parser multipart que señala lo que otros parsers leen de otra forma y los cambios de comportamiento que conviene revisar antes de actualizar."
date: 2026-12-21
draft: false
images: []
contributors: ["Felipe Zipitria"]
---

Coraza 3.9.0 se publicó el 21 de diciembre. Es una versión de seguridad: corrige 18 avisos, uno de ellos de severidad alta, y cambia varias cosas de lo que ven las reglas para que coincidan con ModSecurity.

**Actualiza a la 3.9.0.** Vale para todo el mundo. La mayoría de los problemas que se describen abajo afectan a todas las versiones 3.x hasta la 3.8.2 incluida.

```sh
go get github.com/corazawaf/coraza/v3@v3.9.0
```

---

## Antes de actualizar

{{< callout context="warning" >}}
**Dos cambios alteran lo que encuentran las reglas existentes.** `REQUEST_URI` ahora se decodifica (percent-decoding) una vez, y `@rx` ancla `^` y `$` al valor completo en lugar de a cada línea. Revisa las reglas propias que buscan texto codificado en `REQUEST_URI` o que cuentan con que `^` y `$` coincidan en un salto de línea interior. CRS pasa su batería de pruebas de regresión con los dos cambios.
{{< /callout >}}

- **`REQUEST_URI` se decodifica una vez** ([#1915](https://github.com/corazawaf/coraza/pull/1915)). Las reglas que buscan texto codificado (`@contains %2e%2e`, `@validateUrlEncoding`) deben pasar a `REQUEST_URI_RAW`. Las reglas que aplican `t:urlDecode` a `REQUEST_URI` ahora decodifican dos veces: quita la transformación o pasa la regla a `REQUEST_URI_RAW`.
- **`@rx` ancla `^` y `$` al valor completo** ([#1922](https://github.com/corazawaf/coraza/pull/1922)). Escribe `(?m)` en el patrón donde quieras anclas por línea, o compila con la etiqueta `coraza.rule.regex_multiline` para recuperar el comportamiento anterior.
- **Más cuerpos multipart reciben un 400 de la regla 200003.** La lista está más abajo, en [Multipart](#multipart-un-cuerpo-una-sola-lectura).
- **Nueva regla 200016** en `coraza.conf-recommended`: rechaza un `name` entre comillas que contiene un parámetro `filename=`.
- **`SecUploadFileLimit 100`** ya viene fijado en `coraza.conf-recommended`, y ahora se aplica.
- **`SecArgumentsLimit` cubre más partes del cuerpo de la request:** las partes multipart que Go lee como campos y los valores XML. Un argumento del cuerpo descartado por el límite también activa `REQBODY_ERROR` ([#1804](https://github.com/corazawaf/coraza/pull/1804)), así que la regla 200002 lo rechaza incluso en configuraciones sin las reglas 200004 y 200005.
- **Las colecciones de ficheros subidos** (`FILES`, `FILES_NAMES`, `FILES_SIZES`, `FILES_TMPNAMES`) usan como clave el nombre del campo del formulario, así que los targets con clave, como `FILES:upload`, ahora coinciden. `FILES_SIZES` usaba antes como clave el nombre del fichero: las reglas que lo filtran por nombre de fichero deben usar el nombre del campo.
- **`SERVER_NAME`** se normaliza: en minúsculas, sin puerto y sin punto final. Un literal IPv6 conserva los corchetes.
- **`FULL_REQUEST`** sigue el formato de ModSecurity v2: la línea de la request, una línea en blanco, los headers, una línea en blanco y después el body ([#1927](https://github.com/corazawaf/coraza/pull/1927)).
- **Audit log:** con `SecAuditEngine RelevantOnly`, una transacción marcada por una regla `log` o `auditlog` que ha coincidido se registra ahora sea cual sea su estado ([#1824](https://github.com/corazawaf/coraza/pull/1824)). Con CRS esto genera más registros. Las partes por defecto son `ABCFHZ` ([#1859](https://github.com/corazawaf/coraza/pull/1859)).

---

## Avisos de seguridad

Los 18 avisos están publicados en la [página de Security Advisories del repositorio](https://github.com/corazawaf/coraza/security/advisories). Cada uno incluye todos los detalles y las versiones afectadas.

| Aviso | Severidad | Afectadas | Resumen |
| --- | --- | --- | --- |
| [GHSA-3v33-7v5w-rmcf](https://github.com/corazawaf/coraza/security/advisories/GHSA-3v33-7v5w-rmcf) | Alta | ≤ 3.8.2 | El procesador de cuerpos XML guardaba en memoria todos los valores de texto sin límite de elementos, así que unas pocas requests XML válidas por debajo del límite de tamaño podían agotar la memoria y tumbar el proceso. Los valores XML cuentan ahora para `SecArgumentsLimit`. |
| [GHSA-q5vr-wvcf-w8cg](https://github.com/corazawaf/coraza/security/advisories/GHSA-q5vr-wvcf-w8cg) | Media | 3.0.0 – 3.8.2 | Una parte multipart con `filename*` y sin `filename` se trataba como fichero, así que su valor nunca llegaba a `ARGS_POST`. |
| [GHSA-jgq8-436j-7rvc](https://github.com/corazawaf/coraza/security/advisories/GHSA-jgq8-436j-7rvc) | Media | ≤ 3.8.2 | El procesador multipart ignoraba `SecArgumentsLimit`, así que `ARGS_POST` podía crecer sin límite. |
| [GHSA-j4wj-cxgv-hhv8](https://github.com/corazawaf/coraza/security/advisories/GHSA-j4wj-cxgv-hhv8) | Media | 3.0.0 – 3.8.2 | Otros parsers leían de otra forma un boundary multipart con un apóstrofo, lo que podía ocultar campos del formulario a las reglas. |
| [GHSA-gpvw-99g6-jxmq](https://github.com/corazawaf/coraza/security/advisories/GHSA-gpvw-99g6-jxmq) | Media | 3.0.0 – 3.8.2 | Otros parsers leían de otra forma una barra invertida en el nombre entre comillas de una parte multipart, y no se activaba `MULTIPART_STRICT_ERROR`. |
| [GHSA-7cq8-xvrv-qg93](https://github.com/corazawaf/coraza/security/advisories/GHSA-7cq8-xvrv-qg93) | Media | 3.0.0 – 3.8.2 | Otros parsers leían de otra forma un `name` o `filename` multipart sin comillas que contenía llaves o un asterisco, y no se activaba `MULTIPART_STRICT_ERROR`. |
| [GHSA-4xj6-mv25-3f4c](https://github.com/corazawaf/coraza/security/advisories/GHSA-4xj6-mv25-3f4c) | Media | 3.0.0 – 3.8.2 | Una barra invertida en un nombre de fichero multipart entre comillas podía ocultar la extensión con la que lo guarda un backend que interpreta quoted-pairs. |
| [GHSA-5vmv-4mmm-v8qh](https://github.com/corazawaf/coraza/security/advisories/GHSA-5vmv-4mmm-v8qh) | Media | ≤ 3.8.2 | Los targets de ficheros subidos con clave, como `FILES:upload`, no coincidían nunca. |
| [GHSA-vcxm-4mjc-j679](https://github.com/corazawaf/coraza/security/advisories/GHSA-vcxm-4mjc-j679) | Media | 3.0.0 – 3.8.2 | El procesador de cuerpos JSON descartaba las claves cuyo valor era un objeto o un array vacío. |
| [GHSA-fxfj-x3w2-w4rq](https://github.com/corazawaf/coraza/security/advisories/GHSA-fxfj-x3w2-w4rq) | Media | 3.0.0 – 3.8.2 | `@pmFromFile` y `@strmatch` trataban la notación `\|hex\|` como texto literal. |
| [GHSA-pj3h-fm8r-q9rg](https://github.com/corazawaf/coraza/security/advisories/GHSA-pj3h-fm8r-q9rg) | Media | 3.2.0 – 3.8.2 | `t:base64DecodeExt` dejaba de decodificar en el primer `=`. |
| [GHSA-hpj3-cgmv-2vg7](https://github.com/corazawaf/coraza/security/advisories/GHSA-hpj3-cgmv-2vg7) | Media | 3.0.0 – 3.8.2 | `t:base64Decode` se detenía en el primer byte fuera del alfabeto Base64, así que un solo byte suelto ocultaba el payload. |
| [GHSA-jcgr-2q8v-ffw2](https://github.com/corazawaf/coraza/security/advisories/GHSA-jcgr-2q8v-ffw2) | Media | 3.8.0 – 3.8.2 | `t:jsDecode` no decodificaba los escapes de code point con más de seis dígitos hexadecimales. |
| [GHSA-6h5w-jg32-29jh](https://github.com/corazawaf/coraza/security/advisories/GHSA-6h5w-jg32-29jh) | Media | 3.0.0 – 3.8.2 | `t:jsDecode` decodificaba `\a` como BEL en lugar de como la letra `a`. |
| [GHSA-wg8m-wxc5-83f4](https://github.com/corazawaf/coraza/security/advisories/GHSA-wg8m-wxc5-83f4) | Media | 3.0.0 – 3.8.2 | `t:htmlEntityDecode` no indicaba ningún cambio cuando el valor decodificado tenía la misma longitud, así que `multiMatch` lo saltaba. |
| [GHSA-xw42-fxgp-mrxq](https://github.com/corazawaf/coraza/security/advisories/GHSA-xw42-fxgp-mrxq) | Media | 3.0.0 – 3.8.2 | `SERVER_NAME` conservaba las mayúsculas, el puerto y el punto final del header Host, así que podían saltarse reglas ligadas a un host. |
| [GHSA-2qv6-f8fr-pqwg](https://github.com/corazawaf/coraza/security/advisories/GHSA-2qv6-f8fr-pqwg) | Media | 3.8.2 | `skipAfter` se saltaba el resto de la fase cuando su regla de destino se eliminaba al cargar la configuración. |
| [GHSA-vf74-3w22-p5v9](https://github.com/corazawaf/coraza/security/advisories/GHSA-vf74-3w22-p5v9) | Media | 3.0.0 – 3.8.2 | El escritor concurrente del audit log perdía un registro cuando el ID de transacción era largo o se repetía. |

La mayoría se encontraron con el Anthropic OSS Scanner (Claude). Gracias a @M4tteoP, que revisó todas las correcciones y encontró GHSA-4xj6-mv25-3f4c, a @ThejasRajamoney y @kylekkkk61 por sus reportes, y a @claude.

Si encuentras un problema de seguridad en Coraza, repórtalo siguiendo el proceso de [SECURITY.md](https://github.com/corazawaf/coraza/blob/main/SECURITY.md) en lugar de abrir un issue público.

---

## `REQUEST_URI` se decodifica

[PR #1915](https://github.com/corazawaf/coraza/pull/1915), [ADR-0075](https://github.com/corazawaf/coraza/blob/main/docs/adr/0075-request-uri-percent-decoded.md).

Hasta ahora `REQUEST_FILENAME` y `REQUEST_BASENAME` se decodificaban y `REQUEST_URI` no, así que `/a%2Fb` se leía de forma distinta en cada una. `REQUEST_URI` se decodifica ahora una vez, de la misma manera: cada `%XX` pasa a ser su byte. `+`, los escapes no válidos y `%u` se dejan tal cual llegan, así que no equivale a `t:urlDecode`. `REQUEST_URI_RAW` conserva el target exactamente como se envió.

| Enviado | `REQUEST_URI` en la 3.8.2 | `REQUEST_URI` en la 3.9.0 |
| --- | --- | --- |
| `/d%20x/f%41+b.php?q=%41+b&r=%2526` | tal cual | `/d x/fA+b.php?q=A+b&r=%26` |
| `/a%2Fb?c=%2F` | tal cual | `/a/b?c=/` |
| `http://host/p?y=%41` | `/p?y=%41` | `/p?y=A` |
| `http:/admin?x=1` | `http:/admin?x=1` | `/admin?x=1` |

Así se comportan libmodsecurity v3 y la [especificación de SecLang](https://github.com/seclang-org/seclang-spec/blob/main/adr/0038-uri-variables-percent-decoded.md). Las reglas ven ahora `\` y `%5C`, o `..` y `%2e%2e`, como el mismo texto. Hay una consecuencia para las exclusiones: una que dependa de la parte de query de `REQUEST_URI` (por ejemplo `&action=heartbeat`) puede cumplirse ahora con un `%26action%3Dheartbeat` dentro de otro parámetro. Basa esas exclusiones en `ARGS_GET` o `QUERY_STRING`.

Un target CONNECT que no nombra ningún host (`""`, `:`, `@`) activa `URI_PARSE_ERROR`, así que la regla 200009 lo sigue rechazando ([#1931](https://github.com/corazawaf/coraza/pull/1931)).

## Las anclas de `@rx` se comportan como en ModSecurity

[PR #1922](https://github.com/corazawaf/coraza/pull/1922), [ADR-0076](https://github.com/corazawaf/coraza/blob/main/docs/adr/0076-rx-anchors-whole-value.md).

`@rx` compilaba todos los patrones como `(?sm)…`, así que `^` y `$` coincidían en cada salto de línea. ModSecurity v2 compila sin el modo multilínea, y CRS escribe `(?m)` donde quiere anclas por línea. Desde la 3.8.2, la forma negada `!@rx` ya anclaba al valor completo, así que un mismo patrón significaba cosas distintas en `@rx` y en `!@rx`.

Ahora los patrones se compilan como `(?s)…`. Desde [#876](https://github.com/corazawaf/coraza/pull/876), el README anunciaba este cambio para la próxima versión mayor. Llega antes, en la 3.9.0, porque `@rx` y `!@rx` ya anclaban de forma distinta. La nueva etiqueta de compilación `coraza.rule.regex_multiline` recupera el comportamiento anterior. La antigua etiqueta `coraza.rule.no_regex_multiline` pasa a ser el comportamiento por defecto y ya no tiene efecto.

## Multipart: un cuerpo, una sola lectura

Siete de los 18 avisos están en el parser multipart, y cinco de ellos tienen la misma causa. Si Coraza interpreta un cuerpo de una manera y el backend de otra, un campo o un fichero puede llegar a la aplicación sin que nadie lo inspeccione. El `mime/multipart` de Go, PHP, `email` y `multipart` de Python, Werkzeug, busboy, formidable y otros discrepan en muchos casos límite. Coraza no puede coincidir con todos a la vez.

La 3.9.0 sigue leyendo el cuerpo como lo hace Go. Cuando otro parser habitual lo leería de otra forma, Coraza activa ahora `MULTIPART_STRICT_ERROR` (y, en los problemas de comillas, `MULTIPART_INVALID_QUOTING`), y la regla 200003 rechaza la request con un 400. Estos casos se señalan ahora:

- Un boundary sin comillas con caracteres que no son letras, dígitos ni `+ _ - .`, como `boundary=''AB`.
- Un `name`, `filename` o `filename*` de una parte, sin comillas, que contiene `{`, `}` o `*`, como `name=a{b}`.
- Un boundary enviado en la forma de RFC 2231 (`boundary*0=`, `boundary*=`). Los navegadores nunca lo envían así.
- Una barra invertida en un `name` entre comillas.
- Una parte nombrada solo con `filename*`, sin `filename` normal. Coraza la lee ahora como campo de formulario, igual que PHP y python-multipart.

La regla 200016 es nueva y cubre un caso relacionado: un `name` entre comillas que contiene un parámetro `filename=`, como `name="a; filename=shell.php; "`. Los parsers que parten el header por `;` sin respetar las comillas ven ahí una subida de fichero.

Ni los navegadores ni las librerías cliente HTTP habituales generan estos cuerpos. La línea de log de la regla 200003 muestra `MULTIPART_DUPLICATE_PART_HEADER`, `MULTIPART_INVALID_QUOTING` y `MULTIPART_FILE_LIMIT_EXCEEDED`. Algunos de los casos anteriores solo activan `MULTIPART_STRICT_ERROR`, así que las tres pueden valer 0. Si tras actualizar se rechaza a un cliente legítimo, abre un issue con los headers de las partes que envió.

## Limitaciones conocidas de la 3.8, resueltas

El artículo de la 3.8 listaba dos limitaciones. Las dos están corregidas:

- **Los campos de formulario multipart cuentan para `SecArgumentsLimit`**, incluidas las partes que Go lee como campos. Los valores XML también cuentan ([GHSA-jgq8-436j-7rvc](https://github.com/corazawaf/coraza/security/advisories/GHSA-jgq8-436j-7rvc), [GHSA-3v33-7v5w-rmcf](https://github.com/corazawaf/coraza/security/advisories/GHSA-3v33-7v5w-rmcf)).
- **`SecUploadFileLimit` se aplica.** Pasado el límite, las partes de fichero se listan pero no se escriben en disco, y `MULTIPART_FILE_LIMIT_EXCEEDED` activa `MULTIPART_STRICT_ERROR`. `coraza.conf-recommended` lo fija en 100. Con 0 se desactiva.

## Otras correcciones

- `SecRuleUpdateActionById` y `SecRuleUpdateTargetById` se aplican a todos los IDs y rangos de la lista, no solo al primero ([#1873](https://github.com/corazawaf/coraza/pull/1873)). `SecRuleUpdateActionById` también rechaza una lista de acciones con comillas sin cerrar o con texto después del cierre ([#1920](https://github.com/corazawaf/coraza/pull/1920)).
- Las partes del audit log fijadas desde la API de Go deben empezar por `A` y terminar en `Z` ([#1862](https://github.com/corazawaf/coraza/pull/1862)). Los destinos syslog `host:port` se conectan por TCP en lugar de fallar al arrancar ([#1870](https://github.com/corazawaf/coraza/pull/1870)).
- `@inspectFile` rechaza al cargar la regla un programa que no se puede ejecutar, en lugar de no coincidir nunca ([#1916](https://github.com/corazawaf/coraza/pull/1916)).
- `t:hexDecode` decodifica par a par, como ModSecurity ([#1914](https://github.com/corazawaf/coraza/pull/1914)). `t:cssDecode` trata CR, CRLF y FF como continuaciones de línea ([#1677](https://github.com/corazawaf/coraza/pull/1677)).
- Los nombres y valores de las cookies se indexan también sin el espacio en blanco Unicode de los extremos ([#1919](https://github.com/corazawaf/coraza/pull/1919)).
- El presupuesto de aplanado JSON tiene un mínimo de 64 KiB, así que los arrays cortos bajo claves largas ya no provocan un error de cuerpo de request ([#1930](https://github.com/corazawaf/coraza/pull/1930)).
- El log de depuración ya no hace panic en `With`, y los loggers derivados ya no comparten los campos por defecto ([#1866](https://github.com/corazawaf/coraza/pull/1866), [#1780](https://github.com/corazawaf/coraza/pull/1780)).

Gracias a @segflaunt, @jenshu, @liangzaihuanyv, @tonycoder-hub, @jay23606, @RytterMohn, @jayhemnani9910 y @UlikGames por sus contribuciones.

---

Changelog completo: [3.9.0](https://github.com/corazawaf/coraza/releases/tag/v3.9.0).
