---
title: "Ya están aquí Coraza 3.8.2 y 3.9.0"
description: "117 avisos de seguridad en dos versiones, un REQUEST_URI decodificado, anclas de @rx como en ModSecurity y qué revisar antes de actualizar."
date: 2026-12-21
draft: false
images: []
contributors: ["Felipe Zipitria"]
---

Coraza 3.8.2 se publicó el 16 de diciembre y Coraza 3.9.0 el 21 de diciembre. Las dos son versiones de seguridad. La 3.8.2 corrige 99 avisos (4 de severidad alta, 94 media y 1 baja) y la 3.9.0 corrige otros 18 (1 alta y 17 media). La 3.8.2 no tuvo artículo propio, así que este cubre las dos. La 3.9.0 también cambia varias cosas de lo que ven las reglas para que coincidan con ModSecurity.

**Actualiza a la 3.9.0.** Vale para todo el mundo, también para quien siga en la 3.8.1 o anteriores. La mayoría de los problemas que se describen abajo afectan a todas las versiones 3.x.

```sh
go get github.com/corazawaf/coraza/v3@v3.9.0
```

---

## Antes de actualizar

{{< callout context="warning" >}}
**Varios cambios alteran lo que encuentran las reglas existentes.** Los dos que más probablemente afectan a las reglas propias: `REQUEST_URI` ahora se decodifica (percent-decoding) una vez, y `@rx` ancla `^` y `$` al valor completo en lugar de a cada línea. Revisa las reglas propias que buscan texto codificado en `REQUEST_URI` o que cuentan con que `^` y `$` coincidan en un salto de línea interior. Las listas de abajo recogen el resto. CRS pasa su batería de pruebas de regresión con los dos cambios.
{{< /callout >}}

### Si vienes de la 3.8.1 o anteriores

Estos cambios llegaron con la 3.8.2:

- **`REQUEST_URI`** contiene el request target tal como llega, sin el esquema ni el host de un target en forma absoluta ([#1903](https://github.com/corazawaf/coraza/pull/1903)). La 3.9.0 además lo decodifica, como se explica más abajo.
- **`TX:0` a `TX:10`** solo existen después de que una captura los rellene.
- **Los valores de los headers de la request** se recortan: se elimina el espacio en blanco inicial y final.
- **Más cuerpos multipart y XML mal formados** activan `MULTIPART_STRICT_ERROR` o `REQBODY_ERROR`. CRS los bloquea por defecto.
- **`(?i)` en `@rx`** solo iguala mayúsculas y minúsculas en las letras ASCII, como PCRE sin el modo UTF.
- **Los patrones de `@rx` expanden las macros**, como `%{tx.var}`.
- **`t:lowercase`, `t:uppercase` y `t:utf8toUnicode`** conservan los bytes no ASCII y los UTF-8 no válidos en lugar de reescribirlos.
- **`skipAfter`** termina con su fase cuando no se alcanza el marcador.
- **`RULE:severity`** contiene el número (`2`) en lugar del nombre (`critical`), y no se define para una regla sin acción `severity`, como en ModSecurity.
- **La versión mínima de Go es la 1.26.**

### Si vienes de la 3.8.2

- **`REQUEST_URI` se decodifica una vez** ([#1915](https://github.com/corazawaf/coraza/pull/1915)). Las reglas que buscan texto codificado (`@contains %2e%2e`, `@validateUrlEncoding`) deben pasar a `REQUEST_URI_RAW`. `REQUEST_URI_RAW` es el target exactamente como se envió, así que con un target en forma absoluta (`GET http://host/path`) empieza por el esquema y el host, y una regla anclada en `^/` hay que ajustarla. Las reglas que aplican `t:urlDecode` a `REQUEST_URI` ahora decodifican dos veces. Quita la transformación solo si la regla no cuenta con que `+` se convierta en un espacio: la nueva decodificación deja `+` tal cual. Si no, pasa la regla a `REQUEST_URI_RAW` y mantén `t:urlDecode`.
- **`@rx` ancla `^` y `$` al valor completo** ([#1922](https://github.com/corazawaf/coraza/pull/1922)). Escribe `(?m)` en el patrón donde quieras anclas por línea, o compila con la etiqueta `coraza.rule.regex_multiline` para recuperar el comportamiento anterior.
- **Más cuerpos multipart reciben un 400 de la regla 200003.** La lista está más abajo, en [Multipart](#multipart-un-cuerpo-una-sola-lectura).
- **Nueva regla 200016** en `coraza.conf-recommended`: rechaza un `name` entre comillas que contiene un parámetro `filename=`.
- **`SecUploadFileLimit 100`** ya viene fijado en `coraza.conf-recommended`, y ahora se aplica.
- **`SecArgumentsLimit` cubre más partes del cuerpo de la request:** las partes multipart que Go lee como campos y los valores XML. Un argumento del cuerpo descartado por el límite también activa `REQBODY_ERROR` ([#1804](https://github.com/corazawaf/coraza/pull/1804)), así que la regla 200002 lo rechaza incluso en configuraciones sin las reglas 200004 y 200005.
- **Las colecciones de ficheros subidos** (`FILES`, `FILES_NAMES`, `FILES_SIZES`, `FILES_TMPNAMES`) usan como clave el nombre del campo del formulario, así que los targets con clave, como `FILES:upload`, ahora coinciden. `FILES_SIZES` usaba antes como clave el nombre del fichero: las reglas que lo filtran por nombre de fichero deben usar el nombre del campo.
- **`SERVER_NAME`** se normaliza: en minúsculas, sin puerto y sin punto final. Un literal IPv6 conserva los corchetes.
- **`FULL_REQUEST`** sigue el formato de ModSecurity v2: la línea de la request, una línea en blanco, los headers, una línea en blanco y después el body ([#1927](https://github.com/corazawaf/coraza/pull/1927)).
- **Las transformaciones decodifican más.** `t:base64Decode` decodifica el valor completo y se salta los bytes fuera del alfabeto. `t:base64DecodeExt` se salta un `=` suelto en lugar de detenerse. `t:jsDecode` decodifica `\a` como `a` e ignora los ceros a la izquierda al contar los dígitos de `\u{…}`. `t:htmlEntityDecode` indica un cambio cuando el valor decodificado tiene la misma longitud, así que `multiMatch` ahora lo ve.
- **La notación `|hex|` se decodifica** en los datos de `@pmFromFile`, `@pmFromDataset` y `@strmatch`, como ya ocurría en `@pm`. Los ficheros de datos con un `|` literal alrededor de dígitos hexadecimales coinciden ahora con los bytes decodificados.
- **Audit log:** con `SecAuditEngine RelevantOnly`, una transacción marcada por una regla `log` o `auditlog` que ha coincidido se registra ahora sea cual sea su estado ([#1824](https://github.com/corazawaf/coraza/pull/1824)). Con CRS esto genera más registros. Las partes por defecto son `ABCFHZ` ([#1859](https://github.com/corazawaf/coraza/pull/1859)).

---

## Avisos de seguridad

Los 117 avisos están publicados en la [página de Security Advisories del repositorio](https://github.com/corazawaf/coraza/security/advisories). Cada uno incluye todos los detalles y las versiones afectadas.

### Corregidos en la 3.9.0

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

### Corregidos en la 3.8.2

Los cuatro avisos de severidad alta tienen que ver con el consumo de recursos: costes cuadráticos o por coincidencia que una request puede disparar, y una fuga de memoria.

| Aviso | Severidad | Afectadas | Resumen |
| --- | --- | --- | --- |
| [GHSA-h6jr-ffqg-x3gx](https://github.com/corazawaf/coraza/security/advisories/GHSA-h6jr-ffqg-x3gx) | Alta | 3.0.0 – 3.8.1 | El procesador de cuerpos JSON copia las rutas de las claves con coste cuadrático |
| [GHSA-9833-hx75-8r3x](https://github.com/corazawaf/coraza/security/advisories/GHSA-9833-hx75-8r3x) | Alta | 3.0.0 – 3.8.1 | El nombre de una parte multipart se pasa a minúsculas una vez por cada header de la parte, con coste de CPU cuadrático |
| [GHSA-269p-8pf3-v476](https://github.com/corazawaf/coraza/security/advisories/GHSA-269p-8pf3-v476) | Alta | 3.0.0 – 3.8.1 | MatchVariable guarda una copia de una clave de variable larga por cada valor que coincide |
| [GHSA-w2wg-wch9-gm79](https://github.com/corazawaf/coraza/security/advisories/GHSA-w2wg-wch9-gm79) | Alta | 3.0.0 – 3.8.1 | setenv con un valor de la request pierde memoria del heap de C en cada coincidencia |

Despliega un área para ver su lista completa:

<details>
<summary>Procesadores de cuerpo: JSON y XML (8)</summary>

| Aviso | Severidad | Afectadas | Resumen |
| --- | --- | --- | --- |
| [GHSA-h6jr-ffqg-x3gx](https://github.com/corazawaf/coraza/security/advisories/GHSA-h6jr-ffqg-x3gx) | Alta | 3.0.0 – 3.8.1 | El procesador de cuerpos JSON copia las rutas de las claves con coste cuadrático |
| [GHSA-gf8v-w523-3m8g](https://github.com/corazawaf/coraza/security/advisories/GHSA-gf8v-w523-3m8g) | Media | 3.0.0 – 3.8.1 | El procesador de cuerpos JSON vuelve a recorrer los valores anidados una vez por cada nivel que los contiene |
| [GHSA-8r4w-h428-g8g3](https://github.com/corazawaf/coraza/security/advisories/GHSA-8r4w-h428-g8g3) | Media | 3.0.0 – 3.8.1 | El texto XML partido por comentarios o CDATA no se une para inspeccionarlo |
| [GHSA-2ch7-3w32-hp44](https://github.com/corazawaf/coraza/security/advisories/GHSA-2ch7-3w32-hp44) | Media | 3.0.0 – 3.8.1 | El procesador de cuerpos XML no normaliza el espacio en blanco de los valores de atributo |
| [GHSA-xr5r-w5hm-xvh5](https://github.com/corazawaf/coraza/security/advisories/GHSA-xr5r-w5hm-xvh5) | Media | 3.0.0 – 3.8.1 | No se detecta una declaración de codificación XML con espacios alrededor del '=' |
| [GHSA-x956-5g5f-3c6r](https://github.com/corazawaf/coraza/security/advisories/GHSA-x956-5g5f-3c6r) | Media | 3.4.0 – 3.8.1 | Un cuerpo XML que termina antes de cerrar su elemento raíz se acepta sin REQBODY_ERROR |
| [GHSA-hr3f-35xh-wv3h](https://github.com/corazawaf/coraza/security/advisories/GHSA-hr3f-35xh-wv3h) | Media | 3.0.0 – 3.8.1 | El procesador de cuerpos XML elimina los saltos de línea iniciales de los valores de texto |
| [GHSA-cj6x-9248-qp4j](https://github.com/corazawaf/coraza/security/advisories/GHSA-cj6x-9248-qp4j) | Media | 3.0.0 – 3.8.1 | El procesador de cuerpos XML acepta referencias a entidades no declaradas sin error de parseo |

</details>

<details>
<summary>Procesadores de cuerpo: multipart y selección del procesador (17)</summary>

| Aviso | Severidad | Afectadas | Resumen |
| --- | --- | --- | --- |
| [GHSA-9833-hx75-8r3x](https://github.com/corazawaf/coraza/security/advisories/GHSA-9833-hx75-8r3x) | Alta | 3.0.0 – 3.8.1 | El nombre de una parte multipart se pasa a minúsculas una vez por cada header de la parte, con coste de CPU cuadrático |
| [GHSA-6x9j-3xrj-6429](https://github.com/corazawaf/coraza/security/advisories/GHSA-6x9j-3xrj-6429) | Media | 3.0.0 – 3.8.1 | El procesador multipart interpreta mal los nombres y los tipos de los parámetros de Content-Disposition |
| [GHSA-f4pr-472q-gvj5](https://github.com/corazawaf/coraza/security/advisories/GHSA-f4pr-472q-gvj5) | Media | 3.0.0 – 3.8.1 | No se señala un parámetro boundary multipart que otros parsers leen de otra forma |
| [GHSA-8cw8-7vc3-56pv](https://github.com/corazawaf/coraza/security/advisories/GHSA-8cw8-7vc3-56pv) | Media | 3.0.0 – 3.8.1 | Las comillas simples en el Content-Disposition multipart hacen que Coraza y PHP discrepen sobre si la parte es un campo o un fichero |
| [GHSA-cg77-q7qh-7w58](https://github.com/corazawaf/coraza/security/advisories/GHSA-cg77-q7qh-7w58) | Media | 3.0.0 – 3.8.1 | No se señala el texto del boundary multipart cuando aparece dentro de una línea |
| [GHSA-6qxq-vj9m-fwjv](https://github.com/corazawaf/coraza/security/advisories/GHSA-6qxq-vj9m-fwjv) | Media | 3.0.0 – 3.8.1 | Un nombre de header de parte multipart con un espacio no activa MULTIPART_STRICT_ERROR |
| [GHSA-j6rf-42cg-5962](https://github.com/corazawaf/coraza/security/advisories/GHSA-j6rf-42cg-5962) | Media | 3.0.0 – 3.8.1 | No se señala una línea larga de header de parte multipart |
| [GHSA-6mcm-5v9h-vh74](https://github.com/corazawaf/coraza/security/advisories/GHSA-6mcm-5v9h-vh74) | Media | 3.0.0 – 3.8.1 | No se señalan las líneas de header de parte multipart terminadas en un LF suelto |
| [GHSA-8j8m-6h6g-rfcc](https://github.com/corazawaf/coraza/security/advisories/GHSA-8j8m-6h6g-rfcc) | Media | 3.0.0 – 3.8.1 | No se señala un parámetro filename multipart con un espaciado no estándar |
| [GHSA-6qr9-75qr-2cxg](https://github.com/corazawaf/coraza/security/advisories/GHSA-6qr9-75qr-2cxg) | Media | 3.0.0 – 3.8.1 | Las líneas plegadas de header de parte multipart no activan MULTIPART_STRICT_ERROR |
| [GHSA-gvqj-wf68-gqjj](https://github.com/corazawaf/coraza/security/advisories/GHSA-gvqj-wf68-gqjj) | Media | 3.8.0 – 3.8.1 | Una parte multipart con filename* se trata como fichero, mientras que net/http de Go la lee como campo de formulario |
| [GHSA-7734-j387-57m9](https://github.com/corazawaf/coraza/security/advisories/GHSA-7734-j387-57m9) | Media | 3.0.0 – 3.8.1 | Las reglas de selección del procesador de cuerpo no detectan un Content-Type que empieza con espacio en blanco Unicode |
| [GHSA-r64r-wccr-rx49](https://github.com/corazawaf/coraza/security/advisories/GHSA-r64r-wccr-rx49) | Media | 3.8.0 – 3.8.1 | No se señala un parámetro multipart filename* con un charset que no es compatible con ASCII |
| [GHSA-jw4w-cm73-8xmp](https://github.com/corazawaf/coraza/security/advisories/GHSA-jw4w-cm73-8xmp) | Media | 3.0.0 – 3.8.1 | Los cuerpos multipart/mixed no se procesan como multipart |
| [GHSA-3pmc-j95f-gx8g](https://github.com/corazawaf/coraza/security/advisories/GHSA-3pmc-j95f-gx8g) | Media | 3.0.0 – 3.8.1 | No se señala un cuerpo multipart que termina dentro del bloque de headers de una parte |
| [GHSA-5jw3-qm44-qcxx](https://github.com/corazawaf/coraza/security/advisories/GHSA-5jw3-qm44-qcxx) | Media | 3.0.0 – 3.8.1 | El procesador urlencoded descarta un argumento cuyo nombre solo se diferencia de otro en mayúsculas y minúsculas |
| [GHSA-7xrh-q7wf-g6rf](https://github.com/corazawaf/coraza/security/advisories/GHSA-7xrh-q7wf-g6rf) | Media | 3.0.0 – 3.8.1 | FILES_SIZES de multipart se sobrescribe con un segundo fichero del mismo nombre |

</details>

<details>
<summary>Middleware HTTP (8)</summary>

| Aviso | Severidad | Afectadas | Resumen |
| --- | --- | --- | --- |
| [GHSA-4hh9-mcr9-r7qf](https://github.com/corazawaf/coraza/security/advisories/GHSA-4hh9-mcr9-r7qf) | Media | 3.1.0 – 3.8.1 | El middleware HTTP envía headers de respuesta que la fase 3 no ha inspeccionado |
| [GHSA-476w-rjr7-28gj](https://github.com/corazawaf/coraza/security/advisories/GHSA-476w-rjr7-28gj) | Media | 3.2.0 – 3.8.1 | El middleware HTTP deja en su sitio headers de respuesta con claves no canónicas tras una interrupción |
| [GHSA-rw83-ff5q-hfqg](https://github.com/corazawaf/coraza/security/advisories/GHSA-rw83-ff5q-hfqg) | Media | 3.0.0 – 3.8.1 | WrapHandler puede enviar el body de la respuesta tras un deny en la fase 3 con un WriteHeader implícito |
| [GHSA-8xm8-jx8h-fq66](https://github.com/corazawaf/coraza/security/advisories/GHSA-8xm8-jx8h-fq66) | Media | 3.0.0 – 3.8.1 | El middleware HTTP deja vacíos SERVER_ADDR y SERVER_PORT |
| [GHSA-5cfh-hv76-qvwv](https://github.com/corazawaf/coraza/security/advisories/GHSA-5cfh-hv76-qvwv) | Media | 3.0.0 – 3.8.1 | El middleware HTTP reconstruye como URI absoluta un request-target que empieza por // |
| [GHSA-9275-h9m8-p6rh](https://github.com/corazawaf/coraza/security/advisories/GHSA-9275-h9m8-p6rh) | Media | 3.0.0 – 3.8.1 | El middleware HTTP pasa al handler trailers de la request sin inspeccionar |
| [GHSA-7325-r9vj-cgpp](https://github.com/corazawaf/coraza/security/advisories/GHSA-7325-r9vj-cgpp) | Media | 3.0.0 – 3.8.1 | El middleware HTTP deja Host fuera de REQUEST_HEADERS cuando su valor está vacío |
| [GHSA-j2rx-6h9q-w52p](https://github.com/corazawaf/coraza/security/advisories/GHSA-j2rx-6h9q-w52p) | Baja | 3.4.0 – 3.8.1 | El middleware HTTP vuelve a copiar el body de respuesta del búfer en cada escritura tras una copia fallida |

</details>

<details>
<summary>Variables, colecciones y exclusiones (17)</summary>

| Aviso | Severidad | Afectadas | Resumen |
| --- | --- | --- | --- |
| [GHSA-pj62-v432-f9q3](https://github.com/corazawaf/coraza/security/advisories/GHSA-pj62-v432-f9q3) | Media | 3.2.0 – 3.8.1 | Con case_sensitive_args_keys, las claves de las macros se pasan a minúsculas y no encuentran los argumentos que mezclan mayúsculas y minúsculas |
| [GHSA-wfgm-rqhm-7g2r](https://github.com/corazawaf/coraza/security/advisories/GHSA-wfgm-rqhm-7g2r) | Media | 3.0.0 – 3.8.1 | Los selectores de ARGS por nombre no encuentran los nombres de argumento que PHP convierte en otro nombre |
| [GHSA-99wj-4rm8-hm5q](https://github.com/corazawaf/coraza/security/advisories/GHSA-99wj-4rm8-hm5q) | Media | 3.0.0 – 3.8.1 | Las claves de colección que no son UTF-8 válido se convierten en la misma clave en minúsculas |
| [GHSA-3vxq-gfx4-w82x](https://github.com/corazawaf/coraza/security/advisories/GHSA-3vxq-gfx4-w82x) | Media | 3.8.0 – 3.8.1 | El parser de cookies elimina un espacio inicial que net/http conserva en el valor de la cookie |
| [GHSA-m6g7-h3h5-f8m9](https://github.com/corazawaf/coraza/security/advisories/GHSA-m6g7-h3h5-f8m9) | Media | 3.0.0 – 3.8.1 | Las exclusiones de targets en tiempo de ejecución se filtran entre transacciones concurrentes |
| [GHSA-77g8-6c73-226c](https://github.com/corazawaf/coraza/security/advisories/GHSA-77g8-6c73-226c) | Media | 3.0.0 – 3.8.1 | TX:0 a TX:10 existen antes de cualquier captura, así que una regla que cuenta una captura ausente nunca coincide |
| [GHSA-4346-9327-m44c](https://github.com/corazawaf/coraza/security/advisories/GHSA-4346-9327-m44c) | Media | 3.2.0 – 3.8.1 | Las exclusiones de targets ignoran mayúsculas y minúsculas en las compilaciones con claves de argumento sensibles a mayúsculas |
| [GHSA-wqrv-943h-j5c6](https://github.com/corazawaf/coraza/security/advisories/GHSA-wqrv-943h-j5c6) | Media | 3.0.0 – 3.8.1 | FULL_REQUEST_LENGTH vale siempre 0, así que las reglas de tamaño sobre ella nunca coinciden |
| [GHSA-79xr-gp55-gvjv](https://github.com/corazawaf/coraza/security/advisories/GHSA-79xr-gp55-gvjv) | Media | 3.0.0 – 3.8.1 | FULL_REQUEST, AUTH_TYPE y PATH_INFO no se rellenan nunca |
| [GHSA-3c8f-9qqq-84pv](https://github.com/corazawaf/coraza/security/advisories/GHSA-3c8f-9qqq-84pv) | Media | 3.0.0 – 3.8.1 | ARGS_COMBINED_SIZE no cuenta los valores de ARGS_PATH |
| [GHSA-jm7g-xc3j-9mh6](https://github.com/corazawaf/coraza/security/advisories/GHSA-jm7g-xc3j-9mh6) | Media | 3.0.0 – 3.8.1 | Los valores de los headers de la request conservan el espacio en blanco inicial y final |
| [GHSA-9qv4-x33h-8gwq](https://github.com/corazawaf/coraza/security/advisories/GHSA-9qv4-x33h-8gwq) | Media | 3.0.0 – 3.8.1 | Un # sin codificar en el request target oculta la query string a las reglas |
| [GHSA-27h8-q3p9-wx4g](https://github.com/corazawaf/coraza/security/advisories/GHSA-27h8-q3p9-wx4g) | Media | 3.0.0 – 3.8.1 | MATCHED_VAR_NAME indica REQUEST_XML para una coincidencia a través de XML |
| [GHSA-g553-2pgc-rw6v](https://github.com/corazawaf/coraza/security/advisories/GHSA-g553-2pgc-rw6v) | Media | 3.0.0 – 3.8.1 | Un request target opaco deja vacío REQUEST_FILENAME y no activa ningún error de parseo |
| [GHSA-m45q-9cg6-r8j8](https://github.com/corazawaf/coraza/security/advisories/GHSA-m45q-9cg6-r8j8) | Media | 3.0.0 – 3.8.1 | Las claves regex sobre ARGS con mayúsculas nunca coinciden, y los escapes en mayúsculas de otras claves regex se invierten |
| [GHSA-f93x-hc58-5f9r](https://github.com/corazawaf/coraza/security/advisories/GHSA-f93x-hc58-5f9r) | Media | 3.0.0 – 3.8.1 | REQUEST_URI conserva el esquema y el host de un request target en forma absoluta |
| [GHSA-vxff-vvgh-c3c4](https://github.com/corazawaf/coraza/security/advisories/GHSA-vxff-vvgh-c3c4) | Media | 3.0.0 – 3.8.1 | MATCHED_VAR_NAME no lleva dos puntos para un elemento de colección con clave vacía |

</details>

<details>
<summary>Operadores (15)</summary>

| Aviso | Severidad | Afectadas | Resumen |
| --- | --- | --- | --- |
| [GHSA-269p-8pf3-v476](https://github.com/corazawaf/coraza/security/advisories/GHSA-269p-8pf3-v476) | Alta | 3.0.0 – 3.8.1 | MatchVariable guarda una copia de una clave de variable larga por cada valor que coincide |
| [GHSA-44c3-hgxx-vp28](https://github.com/corazawaf/coraza/security/advisories/GHSA-44c3-hgxx-vp28) | Media | 3.4.0 – 3.8.1 | @validateSchema valida documentos JSON de anchura ilimitada |
| [GHSA-mx2h-372h-vvhr](https://github.com/corazawaf/coraza/security/advisories/GHSA-mx2h-372h-vvhr) | Media | 3.3.1 – 3.8.1 | @restpath sobre REQUEST_FILENAME corta un parámetro de ruta en un signo de interrogación codificado |
| [GHSA-3h53-cwpg-pcm8](https://github.com/corazawaf/coraza/security/advisories/GHSA-3h53-cwpg-pcm8) | Media | 3.3.3 – 3.8.1 | @inspectFile trata un estado de salida distinto de cero como ausencia de coincidencia |
| [GHSA-rxjg-vxh2-gw26](https://github.com/corazawaf/coraza/security/advisories/GHSA-rxjg-vxh2-gw26) | Media | 3.0.0 – 3.8.1 | @restpath interpreta los metacaracteres de expresiones regulares de la plantilla |
| [GHSA-2vq9-cx49-g4gr](https://github.com/corazawaf/coraza/security/advisories/GHSA-2vq9-cx49-g4gr) | Media | 3.0.0 – 3.8.1 | @restpath busca su plantilla de ruta en cualquier parte del valor, no desde el principio |
| [GHSA-r9vm-gpmh-3366](https://github.com/corazawaf/coraza/security/advisories/GHSA-r9vm-gpmh-3366) | Media | 3.0.0 – 3.8.1 | @restpath conserva solo el último valor cuando varios targets rellenan el mismo nombre de ARGS_PATH |
| [GHSA-f668-j86x-788r](https://github.com/corazawaf/coraza/security/advisories/GHSA-f668-j86x-788r) | Media | 3.7.0 – 3.8.1 | @rx envía al matcher de bytes los patrones con escapes de code point entre llaves |
| [GHSA-gj8p-9j3j-m438](https://github.com/corazawaf/coraza/security/advisories/GHSA-gj8p-9j3j-m438) | Media | 3.0.0 – 3.8.1 | Los patrones de @rx con escapes de bytes no UTF-8 se compilan sin los flags dotall y multiline |
| [GHSA-c7fr-6q72-h2xw](https://github.com/corazawaf/coraza/security/advisories/GHSA-c7fr-6q72-h2xw) | Media | 3.0.0 – 3.8.1 | @rx no expande las macros de su patrón |
| [GHSA-j7x2-x46f-qhcq](https://github.com/corazawaf/coraza/security/advisories/GHSA-j7x2-x46f-qhcq) | Media | 3.0.0 – 3.8.1 | El operador @rx nunca rellena el noveno grupo de captura, TX:9 |
| [GHSA-8f8p-rc9h-jxfx](https://github.com/corazawaf/coraza/security/advisories/GHSA-8f8p-rc9h-jxfx) | Media | 3.4.0 – 3.8.1 | @validateSchema comparte un esquema compilado entre transacciones sin bloqueo |
| [GHSA-hxv9-gx4h-hpw4](https://github.com/corazawaf/coraza/security/advisories/GHSA-hxv9-gx4h-hpw4) | Media | 3.0.0 – 3.8.1 | Los operadores de cadenas expanden un argumento de macro con varios tokens una vez por cada valor inspeccionado |
| [GHSA-3mv2-px53-9pfm](https://github.com/corazawaf/coraza/security/advisories/GHSA-3mv2-px53-9pfm) | Media | 3.0.0 – 3.8.1 | @validateNid se detiene tras diez candidatos y numera su captura por candidato |
| [GHSA-3jc2-52pg-prmc](https://github.com/corazawaf/coraza/security/advisories/GHSA-3jc2-52pg-prmc) | Media | 3.4.0 – 3.8.1 | @validateSchema valida el cuerpo de la request ya procesado en lugar de la variable de la regla |

</details>

<details>
<summary>Transformaciones (9)</summary>

| Aviso | Severidad | Afectadas | Resumen |
| --- | --- | --- | --- |
| [GHSA-cg23-cv27-838v](https://github.com/corazawaf/coraza/security/advisories/GHSA-cg23-cv27-838v) | Media | 3.0.0 – 3.8.1 | t:lowercase y t:uppercase reescriben los bytes no ASCII y los UTF-8 no válidos |
| [GHSA-jmf7-m387-vqrx](https://github.com/corazawaf/coraza/security/advisories/GHSA-jmf7-m387-vqrx) | Media | 3.0.0 – 3.8.1 | t:normalizePath elimina la barra final tras un segmento de punto final |
| [GHSA-6vgf-w5jm-c73f](https://github.com/corazawaf/coraza/security/advisories/GHSA-6vgf-w5jm-c73f) | Media | 3.8.0 – 3.8.1 | t:normalizePathWin elimina la referencia al directorio padre de una ruta relativa a una unidad |
| [GHSA-r8gj-8pmq-7c8v](https://github.com/corazawaf/coraza/security/advisories/GHSA-r8gj-8pmq-7c8v) | Media | 3.8.0 – 3.8.1 | NormalizePathWin elimina un blanco y una barra iniciales de la ruta |
| [GHSA-crm5-pjpw-px82](https://github.com/corazawaf/coraza/security/advisories/GHSA-crm5-pjpw-px82) | Media | 3.0.0 – 3.8.1 | t:removeComments no elimina un comentario que empieza justo después de otro |
| [GHSA-77r9-6fg8-qc32](https://github.com/corazawaf/coraza/security/advisories/GHSA-77r9-6fg8-qc32) | Media | 3.0.0 – 3.8.1 | t:removeComments termina un comentario de estilo C en un terminador de comentario HTML |
| [GHSA-q2jg-g3f5-w2fg](https://github.com/corazawaf/coraza/security/advisories/GHSA-q2jg-g3f5-w2fg) | Media | 3.0.0 – 3.8.1 | t:removeWhitespace conserva un byte 0xA0 suelto y lo reescribe como U+FFFD |
| [GHSA-f4rm-534x-hp48](https://github.com/corazawaf/coraza/security/advisories/GHSA-f4rm-534x-hp48) | Media | 3.0.0 – 3.8.1 | Utf8toUnicode sustituye los bytes UTF-8 no válidos y sobrelargos por U+FFFD |
| [GHSA-hc79-f2w8-647r](https://github.com/corazawaf/coraza/security/advisories/GHSA-hc79-f2w8-647r) | Media | 3.0.0 – 3.8.1 | t:utf8toUnicode sustituye los bytes UTF-8 no válidos por un carácter de sustitución en lugar de conservarlos |

</details>

<details>
<summary>Acciones y control de flujo (7)</summary>

| Aviso | Severidad | Afectadas | Resumen |
| --- | --- | --- | --- |
| [GHSA-w2wg-wch9-gm79](https://github.com/corazawaf/coraza/security/advisories/GHSA-w2wg-wch9-gm79) | Alta | 3.0.0 – 3.8.1 | setenv con un valor de la request pierde memoria del heap de C en cada coincidencia |
| [GHSA-3mq2-3vv7-mcf8](https://github.com/corazawaf/coraza/security/advisories/GHSA-3mq2-3vv7-mcf8) | Media | 3.0.0 – 3.8.1 | setenv no expande las macros del nombre de la variable |
| [GHSA-46hp-fr95-c3w9](https://github.com/corazawaf/coraza/security/advisories/GHSA-46hp-fr95-c3w9) | Media | 3.0.0 – 3.8.1 | Un setvar relativo desborda un contador de TX al superar el máximo entero |
| [GHSA-h3h6-2x2h-533p](https://github.com/corazawaf/coraza/security/advisories/GHSA-h3h6-2x2h-533p) | Media | 3.0.0 – 3.8.1 | skip salta a la regla siguiente cuando una regla de su ventana se ha eliminado en tiempo de ejecución |
| [GHSA-v8r9-2qm7-5prq](https://github.com/corazawaf/coraza/security/advisories/GHSA-v8r9-2qm7-5prq) | Media | 3.0.0 – 3.8.1 | skipAfter con un ID de regla como destino nunca reanuda la evaluación |
| [GHSA-r67q-cf5h-r4j9](https://github.com/corazawaf/coraza/security/advisories/GHSA-r67q-cf5h-r4j9) | Media | 3.0.0 – 3.8.1 | skipAfter sigue activo al terminar la fase si no se alcanza su marcador |
| [GHSA-g7hv-f99m-66cc](https://github.com/corazawaf/coraza/security/advisories/GHSA-g7hv-f99m-66cc) | Media | 3.0.0 – 3.8.1 | Un allow sin argumentos también salta las reglas de la fase de logging |

</details>

<details>
<summary>Evaluación multifase (coraza.rule.multiphase_evaluation) (11)</summary>

| Aviso | Severidad | Afectadas | Resumen |
| --- | --- | --- | --- |
| [GHSA-h7vp-j6r6-8762](https://github.com/corazawaf/coraza/security/advisories/GHSA-h7vp-j6r6-8762) | Media | 3.0.0 – 3.8.1 | La evaluación multifase indica las mitades separadas de ARGS como nombre de la variable que coincide |
| [GHSA-g26p-w5j7-2g8j](https://github.com/corazawaf/coraza/security/advisories/GHSA-g26p-w5j7-2g8j) | Media | 3.0.0 – 3.8.1 | La compilación multifase cuenta &ARGS y &ARGS_NAMES por origen en lugar de en total |
| [GHSA-jpfr-2qr5-gw54](https://github.com/corazawaf/coraza/security/advisories/GHSA-jpfr-2qr5-gw54) | Media | 3.0.0 – 3.8.1 | La evaluación multifase ignora los targets añadidos con SecRuleUpdateTargetById |
| [GHSA-3gxj-xf5g-hxv4](https://github.com/corazawaf/coraza/security/advisories/GHSA-3gxj-xf5g-hxv4) | Media | 3.0.0 – 3.8.1 | La evaluación multifase ejecuta reglas antes de que se definan las variables de sus macros |
| [GHSA-hc98-vpwq-5cjf](https://github.com/corazawaf/coraza/security/advisories/GHSA-hc98-vpwq-5cjf) | Media | 3.2.0 – 3.8.1 | La evaluación multifase aplica las exclusiones de ARGS_NAMES a ARGS y al revés |
| [GHSA-2pff-7gg5-xxqp](https://github.com/corazawaf/coraza/security/advisories/GHSA-2pff-7gg5-xxqp) | Media | 3.0.0 – 3.8.1 | La evaluación multifase se salta las acciones de la última regla de una cadena cuando la cadena se vuelve a evaluar |
| [GHSA-3hrg-2gr4-m5mx](https://github.com/corazawaf/coraza/security/advisories/GHSA-3hrg-2gr4-m5mx) | Media | 3.0.0 – 3.8.1 | La evaluación multifase elimina ARGS_PATH de las reglas cuyo target es ARGS |
| [GHSA-w545-p4p4-58r5](https://github.com/corazawaf/coraza/security/advisories/GHSA-w545-p4p4-58r5) | Media | 3.0.0 – 3.8.1 | La comprobación de doble evaluación multifase tiene un coste ilimitado en las reglas encadenadas |
| [GHSA-5jrw-38v3-xj72](https://github.com/corazawaf/coraza/security/advisories/GHSA-5jrw-38v3-xj72) | Media | 3.0.0 – 3.8.1 | La evaluación multifase se salta los targets encadenados que se rellenan después de la primera fase de la cadena |
| [GHSA-r77c-m3hp-c874](https://github.com/corazawaf/coraza/security/advisories/GHSA-r77c-m3hp-c874) | Media | 3.0.0 – 3.8.1 | La deduplicación de cadenas en la evaluación multifase ignora la clave y descarta coincidencias |
| [GHSA-v873-m98r-x44r](https://github.com/corazawaf/coraza/security/advisories/GHSA-v873-m98r-x44r) | Media | 3.0.0 – 3.8.1 | La evaluación multifase solo lee ARGS_COMBINED_SIZE y ENV en la fase 1 |

</details>

<details>
<summary>Parser de SecLang (4)</summary>

| Aviso | Severidad | Afectadas | Resumen |
| --- | --- | --- | --- |
| [GHSA-r9cg-63p5-63x3](https://github.com/corazawaf/coraza/security/advisories/GHSA-r9cg-63p5-63x3) | Media | 3.0.0 – 3.8.1 | El parser de SecLang se detiene sin error en una línea de configuración de 64 KiB o más |
| [GHSA-wxqm-h544-5x9f](https://github.com/corazawaf/coraza/security/advisories/GHSA-wxqm-h544-5x9f) | Media | 3.0.0 – 3.8.1 | Una continuación de línea antes de una línea en blanco o del final de la entrada descarta una directiva |
| [GHSA-92h4-p5g8-m828](https://github.com/corazawaf/coraza/security/advisories/GHSA-92h4-p5g8-m828) | Media | 3.0.0 – 3.8.1 | Una barra invertida al final de un valor de acción entre comillas oculta las acciones que la siguen |
| [GHSA-f765-73xr-67p8](https://github.com/corazawaf/coraza/security/advisories/GHSA-f765-73xr-67p8) | Media | 3.0.0 – 3.8.1 | El parser de reglas elimina un blanco final de los argumentos del operador |

</details>

<details>
<summary>Logging y audit log (3)</summary>

| Aviso | Severidad | Afectadas | Resumen |
| --- | --- | --- | --- |
| [GHSA-p5vx-cfhh-3x39](https://github.com/corazawaf/coraza/security/advisories/GHSA-p5vx-cfhh-3x39) | Media | 3.4.0 – 3.8.1 | El escritor de audit log syslog sobre TCP permite que el contenido de la request forme un mensaje syslog aparte |
| [GHSA-wfr5-mhjf-78rv](https://github.com/corazawaf/coraza/security/advisories/GHSA-wfr5-mhjf-78rv) | Media | 3.0.0 – 3.8.1 | MatchedRule.ErrorLog escribe el mensaje de la regla sin escapar |
| [GHSA-94qx-v882-xgh3](https://github.com/corazawaf/coraza/security/advisories/GHSA-94qx-v882-xgh3) | Media | 3.4.0 – 3.8.1 | El formateador OCSF del audit log desreferencia datos de coincidencia que no existen |

</details>

### Créditos

**Un enorme agradecimiento a Ervin Hegedüs (@airween)** por la coordinación con ModSecurity y las correcciones que hay detrás de estas versiones, y **a Juan Pablo Tosso (@jptosso)** por publicar la versión 3.8.2.

La mayoría se encontraron con el Anthropic OSS Scanner (Claude). @fzipi registró y coordinó los reportes del scanner y desarrolló las correcciones de seguridad de la 3.9.0. Gracias también a:

- @M4tteoP, que revisó las correcciones de la 3.9.0, aportó la decodificación de `REQUEST_URI` ([#1915](https://github.com/corazawaf/coraza/pull/1915), [#1931](https://github.com/corazawaf/coraza/pull/1931)), encontró GHSA-4xj6-mv25-3f4c y reportó GHSA-7xrh-q7wf-g6rf y GHSA-m6g7-h3h5-f8m9.
- @ThejasRajamoney, que reportó GHSA-3v33-7v5w-rmcf, y @kylekkkk61, que reportó GHSA-q5vr-wvcf-w8cg.
- @JMak-Security y @yourpwnguy, que reportaron GHSA-5jw3-qm44-qcxx.
- @WalTeR-RE, @mamgad y @aelmosalamy, que reportaron GHSA-gvqj-wf68-gqjj, y @shehab910 y @RanaEzzat, que desarrollaron su corrección.
- @Yanchon918s, que reportó GHSA-6x9j-3xrj-6429.
- @claude.

Si encuentras un problema de seguridad en Coraza, repórtalo siguiendo el proceso de [SECURITY.md](https://github.com/corazawaf/coraza/blob/main/SECURITY.md) en lugar de abrir un issue público.

---

## La 3.8.2 en resumen

La mayoría de los 99 avisos corregidos en la 3.8.2 entran en unos pocos grupos:

- **Diferencias entre parsers.** 25 están en los procesadores de cuerpo: cuerpos multipart, XML, JSON y urlencoded que Coraza leía de forma distinta al backend, o cuerpos mal formados que aceptaba sin activar `MULTIPART_STRICT_ERROR` ni `REQBODY_ERROR`. La 3.9.0 sigue con este trabajo, como se ve en [Multipart](#multipart-un-cuerpo-una-sola-lectura).
- **El middleware de `net/http`.** Podía enviar headers o un body de respuesta que la fase 3 no había inspeccionado, y pasaba al handler los trailers de la request sin inspeccionar.
- **Variables y exclusiones.** `FULL_REQUEST`, `FULL_REQUEST_LENGTH`, `AUTH_TYPE`, `PATH_INFO`, `SERVER_ADDR` y `SERVER_PORT` estaban vacías o eran incorrectas. Las exclusiones de targets en tiempo de ejecución se filtraban entre transacciones concurrentes.
- **Operadores y control de flujo.** `@restpath`, `@validateSchema`, `skip`, `skipAfter` y `allow` tenían errores que saltaban reglas o les daban un alcance equivocado.
- **Evaluación multifase.** Once correcciones solo afectan a las compilaciones con la etiqueta `coraza.rule.multiphase_evaluation`.

La 3.8.2 también detiene el procesador de cuerpos XML en el límite de recursión del cuerpo de la request y activa `REQBODY_ERROR` ([#1905](https://github.com/corazawaf/coraza/pull/1905)).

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

Changelogs completos: [3.8.2](https://github.com/corazawaf/coraza/releases/tag/v3.8.2) y [3.9.0](https://github.com/corazawaf/coraza/releases/tag/v3.9.0).
