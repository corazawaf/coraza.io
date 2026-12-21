---
title: "Coraza 3.8.2 and 3.9.0 Are Out"
description: "117 security advisories across two releases, a percent-decoded REQUEST_URI, @rx anchors that match ModSecurity, and what to check before you upgrade."
date: 2026-12-21
draft: false
images: []
contributors: ["Felipe Zipitria"]
---

Coraza 3.8.2 shipped on 16 December and Coraza 3.9.0 on 21 December. Both are security releases. 3.8.2 fixes 99 advisories (4 high, 94 medium, 1 low) and 3.9.0 fixes 18 more (1 high, 17 medium). 3.8.2 did not get a post of its own, so this one covers both. 3.9.0 also changes several things that rules see so that they match ModSecurity.

**Upgrade to 3.9.0.** This applies to everyone, including users still on 3.8.1 or earlier. Most of the issues below affect every 3.x release.

```sh
go get github.com/corazawaf/coraza/v3@v3.9.0
```

---

## Before you upgrade

{{< callout context="warning" >}}
**Several changes alter what existing rules match.** The two most likely to affect custom rules: `REQUEST_URI` is now percent-decoded once, and `@rx` anchors `^` and `$` to the whole value instead of to each line. Custom rules that match encoded text in `REQUEST_URI`, or that rely on `^` and `$` matching at an inner line break, need checking. The lists below have the rest. CRS passes its regression suite with both changes.
{{< /callout >}}

### Coming from 3.8.1 or earlier

These changes arrived in 3.8.2:

- **`REQUEST_URI`** holds the request target as received, without the scheme and host of an absolute-form target ([#1903](https://github.com/corazawaf/coraza/pull/1903)). 3.9.0 then percent-decodes it, see below.
- **`TX:0` to `TX:10`** exist only after a capture sets them.
- **Request header values** are trimmed of leading and trailing white space.
- **More malformed multipart and XML bodies** set `MULTIPART_STRICT_ERROR` or `REQBODY_ERROR`. CRS blocks on these by default.
- **`(?i)` in `@rx`** folds ASCII letters only, as PCRE does without UTF mode.
- **`@rx` patterns expand macros** such as `%{tx.var}`.
- **`t:lowercase`, `t:uppercase` and `t:utf8toUnicode`** keep non-ASCII and invalid UTF-8 bytes instead of rewriting them.
- **`skipAfter`** ends with its phase when the marker is not reached.
- **`RULE:severity`** holds the number (`2`) instead of the name (`critical`), and is unset for a rule without a `severity` action, as in ModSecurity.
- **The minimum Go version is 1.26.**

### Coming from 3.8.2

- **`REQUEST_URI` is percent-decoded once** ([#1915](https://github.com/corazawaf/coraza/pull/1915)). Move rules that match encoded text (`@contains %2e%2e`, `@validateUrlEncoding`) to `REQUEST_URI_RAW`. `REQUEST_URI_RAW` is the target exactly as sent, so for an absolute-form target (`GET http://host/path`) it starts with the scheme and host, and a rule anchored at `^/` needs adjusting. Rules that apply `t:urlDecode` to `REQUEST_URI` now decode twice. Drop the transformation only if the rule doesn't rely on `+` becoming a space: the new decoding keeps `+` as sent. Otherwise move the rule to `REQUEST_URI_RAW` and keep `t:urlDecode`.
- **`@rx` anchors `^` and `$` to the whole value** ([#1922](https://github.com/corazawaf/coraza/pull/1922)). Write `(?m)` in the pattern where you want per-line anchors, or build with the `coraza.rule.regex_multiline` tag to restore the old default.
- **More multipart bodies get a 400 from rule 200003.** See [Multipart](#multipart-one-body-one-reading) below for the list.
- **New rule 200016** in `coraza.conf-recommended` denies a quoted part `name` that contains a `filename=` parameter.
- **`SecUploadFileLimit 100`** is now set in `coraza.conf-recommended`, and it is enforced.
- **`SecArgumentsLimit` covers more of the request body:** multipart parts that Go reads as fields, and XML values. A request body argument dropped by the limit also sets `REQBODY_ERROR` ([#1804](https://github.com/corazawaf/coraza/pull/1804)), so rule 200002 rejects it even in configurations without rules 200004 and 200005.
- **Uploaded-file collections** (`FILES`, `FILES_NAMES`, `FILES_SIZES`, `FILES_TMPNAMES`) are keyed by form field name, so keyed targets such as `FILES:upload` match. `FILES_SIZES` used to be keyed by file name: rules that key it on a file name need the field name instead.
- **`SERVER_NAME`** is normalised: lower case, no port, no trailing dot. An IPv6 literal keeps its brackets.
- **`FULL_REQUEST`** follows ModSecurity v2's layout: request line, a blank line, the headers, one blank line, then the body ([#1927](https://github.com/corazawaf/coraza/pull/1927)).
- **Transformations decode more.** `t:base64Decode` decodes the whole value and skips bytes outside the alphabet. `t:base64DecodeExt` skips a stray `=` instead of stopping. `t:jsDecode` decodes `\a` as `a` and ignores leading zeros when it counts the digits of `\u{…}`. `t:htmlEntityDecode` reports a change when the decoded value has the same length, so `multiMatch` now sees it.
- **The `|hex|` notation is decoded** in `@pmFromFile`, `@pmFromDataset` and `@strmatch` data, as it already was in `@pm`. Data files with a literal `|` around hex digits now match the decoded bytes.
- **Audit log:** with `SecAuditEngine RelevantOnly`, a transaction marked by a matched `log` or `auditlog` rule is now logged whatever its status ([#1824](https://github.com/corazawaf/coraza/pull/1824)). This writes more records with CRS. The default parts are `ABCFHZ` ([#1859](https://github.com/corazawaf/coraza/pull/1859)).

---

## Security advisories

All 117 advisories are published on the [repository's Security Advisories page](https://github.com/corazawaf/coraza/security/advisories). Each one has the full details and affected versions.

### Fixed in 3.9.0

| Advisory | Severity | Affected | Summary |
| --- | --- | --- | --- |
| [GHSA-3v33-7v5w-rmcf](https://github.com/corazawaf/coraza/security/advisories/GHSA-3v33-7v5w-rmcf) | High | ≤ 3.8.2 | The XML body processor kept every text value in memory with no item limit, so a few valid XML requests under the body limit could exhaust memory and crash the process. XML values now count against `SecArgumentsLimit`. |
| [GHSA-q5vr-wvcf-w8cg](https://github.com/corazawaf/coraza/security/advisories/GHSA-q5vr-wvcf-w8cg) | Medium | 3.0.0 – 3.8.2 | A multipart part with `filename*` and no `filename` was treated as a file, so its value never reached `ARGS_POST`. |
| [GHSA-jgq8-436j-7rvc](https://github.com/corazawaf/coraza/security/advisories/GHSA-jgq8-436j-7rvc) | Medium | ≤ 3.8.2 | The multipart body processor ignored `SecArgumentsLimit`, so `ARGS_POST` could grow without bound. |
| [GHSA-j4wj-cxgv-hhv8](https://github.com/corazawaf/coraza/security/advisories/GHSA-j4wj-cxgv-hhv8) | Medium | 3.0.0 – 3.8.2 | A multipart boundary with an apostrophe was read differently by other parsers, which could hide form fields from rules. |
| [GHSA-gpvw-99g6-jxmq](https://github.com/corazawaf/coraza/security/advisories/GHSA-gpvw-99g6-jxmq) | Medium | 3.0.0 – 3.8.2 | A backslash in a quoted multipart part name was read differently by other parsers and raised no `MULTIPART_STRICT_ERROR`. |
| [GHSA-7cq8-xvrv-qg93](https://github.com/corazawaf/coraza/security/advisories/GHSA-7cq8-xvrv-qg93) | Medium | 3.0.0 – 3.8.2 | An unquoted multipart `name` or `filename` with braces or an asterisk was read differently by other parsers and raised no `MULTIPART_STRICT_ERROR`. |
| [GHSA-4xj6-mv25-3f4c](https://github.com/corazawaf/coraza/security/advisories/GHSA-4xj6-mv25-3f4c) | Medium | 3.0.0 – 3.8.2 | A backslash in a quoted multipart filename could hide the extension that a quoted-pair backend stores. |
| [GHSA-5vmv-4mmm-v8qh](https://github.com/corazawaf/coraza/security/advisories/GHSA-5vmv-4mmm-v8qh) | Medium | ≤ 3.8.2 | Keyed uploaded-file targets such as `FILES:upload` never matched. |
| [GHSA-vcxm-4mjc-j679](https://github.com/corazawaf/coraza/security/advisories/GHSA-vcxm-4mjc-j679) | Medium | 3.0.0 – 3.8.2 | The JSON body processor dropped keys whose value was an empty object or array. |
| [GHSA-fxfj-x3w2-w4rq](https://github.com/corazawaf/coraza/security/advisories/GHSA-fxfj-x3w2-w4rq) | Medium | 3.0.0 – 3.8.2 | `@pmFromFile` and `@strmatch` matched the `\|hex\|` content notation as literal text. |
| [GHSA-pj3h-fm8r-q9rg](https://github.com/corazawaf/coraza/security/advisories/GHSA-pj3h-fm8r-q9rg) | Medium | 3.2.0 – 3.8.2 | `t:base64DecodeExt` stopped decoding at the first `=`. |
| [GHSA-hpj3-cgmv-2vg7](https://github.com/corazawaf/coraza/security/advisories/GHSA-hpj3-cgmv-2vg7) | Medium | 3.0.0 – 3.8.2 | `t:base64Decode` stopped at the first byte outside the Base64 alphabet, so one stray byte hid the payload. |
| [GHSA-jcgr-2q8v-ffw2](https://github.com/corazawaf/coraza/security/advisories/GHSA-jcgr-2q8v-ffw2) | Medium | 3.8.0 – 3.8.2 | `t:jsDecode` left code point escapes with more than six hex digits undecoded. |
| [GHSA-6h5w-jg32-29jh](https://github.com/corazawaf/coraza/security/advisories/GHSA-6h5w-jg32-29jh) | Medium | 3.0.0 – 3.8.2 | `t:jsDecode` decoded `\a` as BEL instead of the letter `a`. |
| [GHSA-wg8m-wxc5-83f4](https://github.com/corazawaf/coraza/security/advisories/GHSA-wg8m-wxc5-83f4) | Medium | 3.0.0 – 3.8.2 | `t:htmlEntityDecode` reported no change when the decoded value had the same length, so `multiMatch` skipped it. |
| [GHSA-xw42-fxgp-mrxq](https://github.com/corazawaf/coraza/security/advisories/GHSA-xw42-fxgp-mrxq) | Medium | 3.0.0 – 3.8.2 | `SERVER_NAME` kept the Host header's letter case, port and trailing dot, so host-scoped rules could be skipped. |
| [GHSA-2qv6-f8fr-pqwg](https://github.com/corazawaf/coraza/security/advisories/GHSA-2qv6-f8fr-pqwg) | Medium | 3.8.2 | `skipAfter` skipped the rest of the phase when its target rule was removed at load time. |
| [GHSA-vf74-3w22-p5v9](https://github.com/corazawaf/coraza/security/advisories/GHSA-vf74-3w22-p5v9) | Medium | 3.0.0 – 3.8.2 | The concurrent audit log writer lost a record for a long or repeated transaction ID. |

### Fixed in 3.8.2

The four high-severity advisories are all resource use: quadratic or per-match costs that a request can drive, and a memory leak.

| Advisory | Severity | Affected | Summary |
| --- | --- | --- | --- |
| [GHSA-h6jr-ffqg-x3gx](https://github.com/corazawaf/coraza/security/advisories/GHSA-h6jr-ffqg-x3gx) | High | 3.0.0 – 3.8.1 | JSON body processor copies key paths with quadratic cost |
| [GHSA-9833-hx75-8r3x](https://github.com/corazawaf/coraza/security/advisories/GHSA-9833-hx75-8r3x) | High | 3.0.0 – 3.8.1 | Multipart part name is lower-cased once per part header, giving quadratic CPU cost |
| [GHSA-269p-8pf3-v476](https://github.com/corazawaf/coraza/security/advisories/GHSA-269p-8pf3-v476) | High | 3.0.0 – 3.8.1 | MatchVariable keeps one copy of a long variable key per matched value |
| [GHSA-w2wg-wch9-gm79](https://github.com/corazawaf/coraza/security/advisories/GHSA-w2wg-wch9-gm79) | High | 3.0.0 – 3.8.1 | Setenv with a request value leaks C-heap memory on every match |

Expand an area for its full list:

<details>
<summary>Body processors: JSON and XML (8)</summary>

| Advisory | Severity | Affected | Summary |
| --- | --- | --- | --- |
| [GHSA-h6jr-ffqg-x3gx](https://github.com/corazawaf/coraza/security/advisories/GHSA-h6jr-ffqg-x3gx) | High | 3.0.0 – 3.8.1 | JSON body processor copies key paths with quadratic cost |
| [GHSA-gf8v-w523-3m8g](https://github.com/corazawaf/coraza/security/advisories/GHSA-gf8v-w523-3m8g) | Medium | 3.0.0 – 3.8.1 | JSON body processor rescans nested values once per enclosing level |
| [GHSA-8r4w-h428-g8g3](https://github.com/corazawaf/coraza/security/advisories/GHSA-8r4w-h428-g8g3) | Medium | 3.0.0 – 3.8.1 | XML text split by comments or CDATA is not joined for inspection |
| [GHSA-2ch7-3w32-hp44](https://github.com/corazawaf/coraza/security/advisories/GHSA-2ch7-3w32-hp44) | Medium | 3.0.0 – 3.8.1 | XML body processor does not normalise whitespace in attribute values |
| [GHSA-xr5r-w5hm-xvh5](https://github.com/corazawaf/coraza/security/advisories/GHSA-xr5r-w5hm-xvh5) | Medium | 3.0.0 – 3.8.1 | XML encoding declaration with spaces around '=' is not detected |
| [GHSA-x956-5g5f-3c6r](https://github.com/corazawaf/coraza/security/advisories/GHSA-x956-5g5f-3c6r) | Medium | 3.4.0 – 3.8.1 | XML body that ends before its root element closes is accepted without REQBODY_ERROR |
| [GHSA-hr3f-35xh-wv3h](https://github.com/corazawaf/coraza/security/advisories/GHSA-hr3f-35xh-wv3h) | Medium | 3.0.0 – 3.8.1 | XML body processor removes leading line breaks from text values |
| [GHSA-cj6x-9248-qp4j](https://github.com/corazawaf/coraza/security/advisories/GHSA-cj6x-9248-qp4j) | Medium | 3.0.0 – 3.8.1 | XML body processor accepts undeclared entity references without a parse error |

</details>

<details>
<summary>Body processors: multipart and body selection (17)</summary>

| Advisory | Severity | Affected | Summary |
| --- | --- | --- | --- |
| [GHSA-9833-hx75-8r3x](https://github.com/corazawaf/coraza/security/advisories/GHSA-9833-hx75-8r3x) | High | 3.0.0 – 3.8.1 | Multipart part name is lower-cased once per part header, giving quadratic CPU cost |
| [GHSA-6x9j-3xrj-6429](https://github.com/corazawaf/coraza/security/advisories/GHSA-6x9j-3xrj-6429) | Medium | 3.0.0 – 3.8.1 | Multipart processor misreads Content-Disposition parameter names and types |
| [GHSA-f4pr-472q-gvj5](https://github.com/corazawaf/coraza/security/advisories/GHSA-f4pr-472q-gvj5) | Medium | 3.0.0 – 3.8.1 | Multipart boundary parameter read differently by other parsers is not flagged |
| [GHSA-8cw8-7vc3-56pv](https://github.com/corazawaf/coraza/security/advisories/GHSA-8cw8-7vc3-56pv) | Medium | 3.0.0 – 3.8.1 | Single quotes in multipart Content-Disposition make Coraza and PHP disagree on field or file |
| [GHSA-cg77-q7qh-7w58](https://github.com/corazawaf/coraza/security/advisories/GHSA-cg77-q7qh-7w58) | Medium | 3.0.0 – 3.8.1 | Multipart boundary text inside a line is not flagged |
| [GHSA-6qxq-vj9m-fwjv](https://github.com/corazawaf/coraza/security/advisories/GHSA-6qxq-vj9m-fwjv) | Medium | 3.0.0 – 3.8.1 | Multipart part header name containing a space raises no MULTIPART_STRICT_ERROR |
| [GHSA-j6rf-42cg-5962](https://github.com/corazawaf/coraza/security/advisories/GHSA-j6rf-42cg-5962) | Medium | 3.0.0 – 3.8.1 | Long multipart part-header line is not flagged |
| [GHSA-6mcm-5v9h-vh74](https://github.com/corazawaf/coraza/security/advisories/GHSA-6mcm-5v9h-vh74) | Medium | 3.0.0 – 3.8.1 | Multipart part-header lines ended by a bare LF are not flagged |
| [GHSA-8j8m-6h6g-rfcc](https://github.com/corazawaf/coraza/security/advisories/GHSA-8j8m-6h6g-rfcc) | Medium | 3.0.0 – 3.8.1 | Multipart filename parameter with non-standard spacing is not flagged |
| [GHSA-6qr9-75qr-2cxg](https://github.com/corazawaf/coraza/security/advisories/GHSA-6qr9-75qr-2cxg) | Medium | 3.0.0 – 3.8.1 | Folded multipart part header lines do not set MULTIPART_STRICT_ERROR |
| [GHSA-gvqj-wf68-gqjj](https://github.com/corazawaf/coraza/security/advisories/GHSA-gvqj-wf68-gqjj) | Medium | 3.8.0 – 3.8.1 | Multipart part with filename* is filed as a file while Go net/http reads it as a form field |
| [GHSA-7734-j387-57m9](https://github.com/corazawaf/coraza/security/advisories/GHSA-7734-j387-57m9) | Medium | 3.0.0 – 3.8.1 | Body processor selection rules miss a Content-Type with leading Unicode white space |
| [GHSA-r64r-wccr-rx49](https://github.com/corazawaf/coraza/security/advisories/GHSA-r64r-wccr-rx49) | Medium | 3.8.0 – 3.8.1 | Multipart filename* parameter with a non-ASCII-compatible charset is not flagged |
| [GHSA-jw4w-cm73-8xmp](https://github.com/corazawaf/coraza/security/advisories/GHSA-jw4w-cm73-8xmp) | Medium | 3.0.0 – 3.8.1 | Multipart/mixed request bodies are not parsed as multipart |
| [GHSA-3pmc-j95f-gx8g](https://github.com/corazawaf/coraza/security/advisories/GHSA-3pmc-j95f-gx8g) | Medium | 3.0.0 – 3.8.1 | Multipart body that ends inside a part header block is not flagged |
| [GHSA-5jw3-qm44-qcxx](https://github.com/corazawaf/coraza/security/advisories/GHSA-5jw3-qm44-qcxx) | Medium | 3.0.0 – 3.8.1 | urlencoded body processor drops an argument whose name differs from another only in letter case |
| [GHSA-7xrh-q7wf-g6rf](https://github.com/corazawaf/coraza/security/advisories/GHSA-7xrh-q7wf-g6rf) | Medium | 3.0.0 – 3.8.1 | Multipart FILES_SIZES is overwritten by a second file with the same name |

</details>

<details>
<summary>HTTP middleware (8)</summary>

| Advisory | Severity | Affected | Summary |
| --- | --- | --- | --- |
| [GHSA-4hh9-mcr9-r7qf](https://github.com/corazawaf/coraza/security/advisories/GHSA-4hh9-mcr9-r7qf) | Medium | 3.1.0 – 3.8.1 | HTTP middleware sends response headers that phase 3 did not inspect |
| [GHSA-476w-rjr7-28gj](https://github.com/corazawaf/coraza/security/advisories/GHSA-476w-rjr7-28gj) | Medium | 3.2.0 – 3.8.1 | http middleware leaves response headers with non-canonical keys in place after an interruption |
| [GHSA-rw83-ff5q-hfqg](https://github.com/corazawaf/coraza/security/advisories/GHSA-rw83-ff5q-hfqg) | Medium | 3.0.0 – 3.8.1 | WrapHandler can send the response body after a phase 3 deny in an implicit WriteHeader |
| [GHSA-8xm8-jx8h-fq66](https://github.com/corazawaf/coraza/security/advisories/GHSA-8xm8-jx8h-fq66) | Medium | 3.0.0 – 3.8.1 | HTTP middleware leaves SERVER_ADDR and SERVER_PORT empty |
| [GHSA-5cfh-hv76-qvwv](https://github.com/corazawaf/coraza/security/advisories/GHSA-5cfh-hv76-qvwv) | Medium | 3.0.0 – 3.8.1 | HTTP middleware rebuilds a request-target that starts with // as an absolute URI |
| [GHSA-9275-h9m8-p6rh](https://github.com/corazawaf/coraza/security/advisories/GHSA-9275-h9m8-p6rh) | Medium | 3.0.0 – 3.8.1 | HTTP middleware passes uninspected request trailers to the handler |
| [GHSA-7325-r9vj-cgpp](https://github.com/corazawaf/coraza/security/advisories/GHSA-7325-r9vj-cgpp) | Medium | 3.0.0 – 3.8.1 | HTTP middleware leaves Host out of REQUEST_HEADERS when its value is empty |
| [GHSA-j2rx-6h9q-w52p](https://github.com/corazawaf/coraza/security/advisories/GHSA-j2rx-6h9q-w52p) | Low | 3.4.0 – 3.8.1 | http middleware copies the buffered response body again on every write after a failed copy |

</details>

<details>
<summary>Variables, collections and exclusions (17)</summary>

| Advisory | Severity | Affected | Summary |
| --- | --- | --- | --- |
| [GHSA-pj62-v432-f9q3](https://github.com/corazawaf/coraza/security/advisories/GHSA-pj62-v432-f9q3) | Medium | 3.2.0 – 3.8.1 | Macro keys are lower-cased under case_sensitive_args_keys and miss mixed-case arguments |
| [GHSA-wfgm-rqhm-7g2r](https://github.com/corazawaf/coraza/security/advisories/GHSA-wfgm-rqhm-7g2r) | Medium | 3.0.0 – 3.8.1 | Argument names that PHP folds to another name are not matched by named ARGS selectors |
| [GHSA-99wj-4rm8-hm5q](https://github.com/corazawaf/coraza/security/advisories/GHSA-99wj-4rm8-hm5q) | Medium | 3.0.0 – 3.8.1 | Collection keys that are not valid UTF-8 fold to the same lowercase key |
| [GHSA-3vxq-gfx4-w82x](https://github.com/corazawaf/coraza/security/advisories/GHSA-3vxq-gfx4-w82x) | Medium | 3.8.0 – 3.8.1 | Cookie parser trims a leading space that net/http keeps in the cookie value |
| [GHSA-m6g7-h3h5-f8m9](https://github.com/corazawaf/coraza/security/advisories/GHSA-m6g7-h3h5-f8m9) | Medium | 3.0.0 – 3.8.1 | Run-time target exclusions leak between concurrent transactions |
| [GHSA-77g8-6c73-226c](https://github.com/corazawaf/coraza/security/advisories/GHSA-77g8-6c73-226c) | Medium | 3.0.0 – 3.8.1 | TX:0 to TX:10 exist before any capture, so a rule counting a missing capture never matches |
| [GHSA-4346-9327-m44c](https://github.com/corazawaf/coraza/security/advisories/GHSA-4346-9327-m44c) | Medium | 3.2.0 – 3.8.1 | Target exclusions ignore case in builds with case-sensitive argument keys |
| [GHSA-wqrv-943h-j5c6](https://github.com/corazawaf/coraza/security/advisories/GHSA-wqrv-943h-j5c6) | Medium | 3.0.0 – 3.8.1 | FULL_REQUEST_LENGTH is always 0, so size rules on it never match |
| [GHSA-79xr-gp55-gvjv](https://github.com/corazawaf/coraza/security/advisories/GHSA-79xr-gp55-gvjv) | Medium | 3.0.0 – 3.8.1 | FULL_REQUEST, AUTH_TYPE and PATH_INFO are never populated |
| [GHSA-3c8f-9qqq-84pv](https://github.com/corazawaf/coraza/security/advisories/GHSA-3c8f-9qqq-84pv) | Medium | 3.0.0 – 3.8.1 | ARGS_COMBINED_SIZE does not count the values in ARGS_PATH |
| [GHSA-jm7g-xc3j-9mh6](https://github.com/corazawaf/coraza/security/advisories/GHSA-jm7g-xc3j-9mh6) | Medium | 3.0.0 – 3.8.1 | Request header values keep leading and trailing white space |
| [GHSA-9qv4-x33h-8gwq](https://github.com/corazawaf/coraza/security/advisories/GHSA-9qv4-x33h-8gwq) | Medium | 3.0.0 – 3.8.1 | A raw # in the request target hides the query string from rules |
| [GHSA-27h8-q3p9-wx4g](https://github.com/corazawaf/coraza/security/advisories/GHSA-27h8-q3p9-wx4g) | Medium | 3.0.0 – 3.8.1 | MATCHED_VAR_NAME reports REQUEST_XML for a match through XML |
| [GHSA-g553-2pgc-rw6v](https://github.com/corazawaf/coraza/security/advisories/GHSA-g553-2pgc-rw6v) | Medium | 3.0.0 – 3.8.1 | Opaque request target leaves REQUEST_FILENAME empty and sets no parse error |
| [GHSA-m45q-9cg6-r8j8](https://github.com/corazawaf/coraza/security/advisories/GHSA-m45q-9cg6-r8j8) | Medium | 3.0.0 – 3.8.1 | Regex keys on ARGS with capitals never match, and upper-case escapes in other regex keys are inverted |
| [GHSA-f93x-hc58-5f9r](https://github.com/corazawaf/coraza/security/advisories/GHSA-f93x-hc58-5f9r) | Medium | 3.0.0 – 3.8.1 | REQUEST_URI keeps the scheme and host of an absolute-form request target |
| [GHSA-vxff-vvgh-c3c4](https://github.com/corazawaf/coraza/security/advisories/GHSA-vxff-vvgh-c3c4) | Medium | 3.0.0 – 3.8.1 | MATCHED_VAR_NAME has no colon for a collection element with an empty key |

</details>

<details>
<summary>Operators (15)</summary>

| Advisory | Severity | Affected | Summary |
| --- | --- | --- | --- |
| [GHSA-269p-8pf3-v476](https://github.com/corazawaf/coraza/security/advisories/GHSA-269p-8pf3-v476) | High | 3.0.0 – 3.8.1 | MatchVariable keeps one copy of a long variable key per matched value |
| [GHSA-44c3-hgxx-vp28](https://github.com/corazawaf/coraza/security/advisories/GHSA-44c3-hgxx-vp28) | Medium | 3.4.0 – 3.8.1 | @validateSchema validates JSON documents of unbounded width |
| [GHSA-mx2h-372h-vvhr](https://github.com/corazawaf/coraza/security/advisories/GHSA-mx2h-372h-vvhr) | Medium | 3.3.1 – 3.8.1 | @restpath on REQUEST_FILENAME cuts a path parameter at an encoded question mark |
| [GHSA-3h53-cwpg-pcm8](https://github.com/corazawaf/coraza/security/advisories/GHSA-3h53-cwpg-pcm8) | Medium | 3.3.3 – 3.8.1 | @inspectFile treats a non-zero exit status as no match |
| [GHSA-rxjg-vxh2-gw26](https://github.com/corazawaf/coraza/security/advisories/GHSA-rxjg-vxh2-gw26) | Medium | 3.0.0 – 3.8.1 | @restpath reads regular expression metacharacters in the template |
| [GHSA-2vq9-cx49-g4gr](https://github.com/corazawaf/coraza/security/advisories/GHSA-2vq9-cx49-g4gr) | Medium | 3.0.0 – 3.8.1 | @restpath matches its path template anywhere in the value, not from the start |
| [GHSA-r9vm-gpmh-3366](https://github.com/corazawaf/coraza/security/advisories/GHSA-r9vm-gpmh-3366) | Medium | 3.0.0 – 3.8.1 | @restpath keeps only the last value when several targets fill the same ARGS_PATH name |
| [GHSA-f668-j86x-788r](https://github.com/corazawaf/coraza/security/advisories/GHSA-f668-j86x-788r) | Medium | 3.7.0 – 3.8.1 | @rx sends patterns with braced code-point escapes to the byte matcher |
| [GHSA-gj8p-9j3j-m438](https://github.com/corazawaf/coraza/security/advisories/GHSA-gj8p-9j3j-m438) | Medium | 3.0.0 – 3.8.1 | @rx patterns with non-UTF-8 byte escapes are compiled without the dotall and multiline flags |
| [GHSA-c7fr-6q72-h2xw](https://github.com/corazawaf/coraza/security/advisories/GHSA-c7fr-6q72-h2xw) | Medium | 3.0.0 – 3.8.1 | @rx does not expand macros in its pattern |
| [GHSA-j7x2-x46f-qhcq](https://github.com/corazawaf/coraza/security/advisories/GHSA-j7x2-x46f-qhcq) | Medium | 3.0.0 – 3.8.1 | The @rx operator never sets the ninth capture group TX:9 |
| [GHSA-8f8p-rc9h-jxfx](https://github.com/corazawaf/coraza/security/advisories/GHSA-8f8p-rc9h-jxfx) | Medium | 3.4.0 – 3.8.1 | @validateSchema shares a compiled schema across transactions without locking |
| [GHSA-hxv9-gx4h-hpw4](https://github.com/corazawaf/coraza/security/advisories/GHSA-hxv9-gx4h-hpw4) | Medium | 3.0.0 – 3.8.1 | String operators expand a multi-token macro argument once per inspected value |
| [GHSA-3mv2-px53-9pfm](https://github.com/corazawaf/coraza/security/advisories/GHSA-3mv2-px53-9pfm) | Medium | 3.0.0 – 3.8.1 | @validateNid stops after ten candidates and numbers its capture by candidate |
| [GHSA-3jc2-52pg-prmc](https://github.com/corazawaf/coraza/security/advisories/GHSA-3jc2-52pg-prmc) | Medium | 3.4.0 – 3.8.1 | @validateSchema validates the parsed request body instead of the rule's variable |

</details>

<details>
<summary>Transformations (9)</summary>

| Advisory | Severity | Affected | Summary |
| --- | --- | --- | --- |
| [GHSA-cg23-cv27-838v](https://github.com/corazawaf/coraza/security/advisories/GHSA-cg23-cv27-838v) | Medium | 3.0.0 – 3.8.1 | t:lowercase and t:uppercase rewrite non-ASCII and invalid UTF-8 bytes |
| [GHSA-jmf7-m387-vqrx](https://github.com/corazawaf/coraza/security/advisories/GHSA-jmf7-m387-vqrx) | Medium | 3.0.0 – 3.8.1 | t:normalizePath drops the trailing slash after a final dot segment |
| [GHSA-6vgf-w5jm-c73f](https://github.com/corazawaf/coraza/security/advisories/GHSA-6vgf-w5jm-c73f) | Medium | 3.8.0 – 3.8.1 | t:normalizePathWin drops the parent reference of a drive-relative path |
| [GHSA-r8gj-8pmq-7c8v](https://github.com/corazawaf/coraza/security/advisories/GHSA-r8gj-8pmq-7c8v) | Medium | 3.8.0 – 3.8.1 | NormalizePathWin drops a leading blank and slash from the path |
| [GHSA-crm5-pjpw-px82](https://github.com/corazawaf/coraza/security/advisories/GHSA-crm5-pjpw-px82) | Medium | 3.0.0 – 3.8.1 | t:removeComments does not remove a comment that starts right after another one |
| [GHSA-77r9-6fg8-qc32](https://github.com/corazawaf/coraza/security/advisories/GHSA-77r9-6fg8-qc32) | Medium | 3.0.0 – 3.8.1 | t:removeComments ends a C-style comment at an HTML comment terminator |
| [GHSA-q2jg-g3f5-w2fg](https://github.com/corazawaf/coraza/security/advisories/GHSA-q2jg-g3f5-w2fg) | Medium | 3.0.0 – 3.8.1 | t:removeWhitespace keeps a raw 0xA0 byte and rewrites it as U+FFFD |
| [GHSA-f4rm-534x-hp48](https://github.com/corazawaf/coraza/security/advisories/GHSA-f4rm-534x-hp48) | Medium | 3.0.0 – 3.8.1 | Utf8toUnicode replaces invalid and overlong UTF-8 bytes with U+FFFD |
| [GHSA-hc79-f2w8-647r](https://github.com/corazawaf/coraza/security/advisories/GHSA-hc79-f2w8-647r) | Medium | 3.0.0 – 3.8.1 | t:utf8toUnicode replaces invalid UTF-8 bytes with a substitute instead of keeping them |

</details>

<details>
<summary>Actions and flow control (7)</summary>

| Advisory | Severity | Affected | Summary |
| --- | --- | --- | --- |
| [GHSA-w2wg-wch9-gm79](https://github.com/corazawaf/coraza/security/advisories/GHSA-w2wg-wch9-gm79) | High | 3.0.0 – 3.8.1 | Setenv with a request value leaks C-heap memory on every match |
| [GHSA-3mq2-3vv7-mcf8](https://github.com/corazawaf/coraza/security/advisories/GHSA-3mq2-3vv7-mcf8) | Medium | 3.0.0 – 3.8.1 | Setenv does not expand macros in the variable name |
| [GHSA-46hp-fr95-c3w9](https://github.com/corazawaf/coraza/security/advisories/GHSA-46hp-fr95-c3w9) | Medium | 3.0.0 – 3.8.1 | Relative setvar wraps a TX counter on integer overflow |
| [GHSA-h3h6-2x2h-533p](https://github.com/corazawaf/coraza/security/advisories/GHSA-h3h6-2x2h-533p) | Medium | 3.0.0 – 3.8.1 | Skip shifts to the next rule when a rule in its window was removed at run time |
| [GHSA-v8r9-2qm7-5prq](https://github.com/corazawaf/coraza/security/advisories/GHSA-v8r9-2qm7-5prq) | Medium | 3.0.0 – 3.8.1 | SkipAfter with a rule id target never resumes evaluation |
| [GHSA-r67q-cf5h-r4j9](https://github.com/corazawaf/coraza/security/advisories/GHSA-r67q-cf5h-r4j9) | Medium | 3.0.0 – 3.8.1 | SkipAfter stays active after the phase ends when its marker is not reached |
| [GHSA-g7hv-f99m-66cc](https://github.com/corazawaf/coraza/security/advisories/GHSA-g7hv-f99m-66cc) | Medium | 3.0.0 – 3.8.1 | A solo allow also skips the rules of the logging phase |

</details>

<details>
<summary>Multiphase evaluation (coraza.rule.multiphase_evaluation) (11)</summary>

| Advisory | Severity | Affected | Summary |
| --- | --- | --- | --- |
| [GHSA-h7vp-j6r6-8762](https://github.com/corazawaf/coraza/security/advisories/GHSA-h7vp-j6r6-8762) | Medium | 3.0.0 – 3.8.1 | Multiphase evaluation reports the split ARGS halves as the matched variable name |
| [GHSA-g26p-w5j7-2g8j](https://github.com/corazawaf/coraza/security/advisories/GHSA-g26p-w5j7-2g8j) | Medium | 3.0.0 – 3.8.1 | Multiphase build counts &ARGS and &ARGS_NAMES per source instead of in total |
| [GHSA-jpfr-2qr5-gw54](https://github.com/corazawaf/coraza/security/advisories/GHSA-jpfr-2qr5-gw54) | Medium | 3.0.0 – 3.8.1 | Multiphase evaluation ignores targets added by SecRuleUpdateTargetById |
| [GHSA-3gxj-xf5g-hxv4](https://github.com/corazawaf/coraza/security/advisories/GHSA-3gxj-xf5g-hxv4) | Medium | 3.0.0 – 3.8.1 | Multiphase evaluation runs rules before the variables in their macros are set |
| [GHSA-hc98-vpwq-5cjf](https://github.com/corazawaf/coraza/security/advisories/GHSA-hc98-vpwq-5cjf) | Medium | 3.2.0 – 3.8.1 | Multiphase evaluation applies ARGS_NAMES exclusions to ARGS and the reverse |
| [GHSA-2pff-7gg5-xxqp](https://github.com/corazawaf/coraza/security/advisories/GHSA-2pff-7gg5-xxqp) | Medium | 3.0.0 – 3.8.1 | Multiphase evaluation skips the last chain rule's actions when a chain is re-evaluated |
| [GHSA-3hrg-2gr4-m5mx](https://github.com/corazawaf/coraza/security/advisories/GHSA-3hrg-2gr4-m5mx) | Medium | 3.0.0 – 3.8.1 | Multiphase evaluation drops ARGS_PATH from rules that target ARGS |
| [GHSA-w545-p4p4-58r5](https://github.com/corazawaf/coraza/security/advisories/GHSA-w545-p4p4-58r5) | Medium | 3.0.0 – 3.8.1 | Multiphase double-evaluation check has unbounded cost for chained rules |
| [GHSA-5jrw-38v3-xj72](https://github.com/corazawaf/coraza/security/advisories/GHSA-5jrw-38v3-xj72) | Medium | 3.0.0 – 3.8.1 | Multiphase evaluation skips chained targets that are filled after the chain's first phase |
| [GHSA-r77c-m3hp-c874](https://github.com/corazawaf/coraza/security/advisories/GHSA-r77c-m3hp-c874) | Medium | 3.0.0 – 3.8.1 | Multiphase chain deduplication ignores the key and drops matches |
| [GHSA-v873-m98r-x44r](https://github.com/corazawaf/coraza/security/advisories/GHSA-v873-m98r-x44r) | Medium | 3.0.0 – 3.8.1 | Multiphase evaluation reads ARGS_COMBINED_SIZE and ENV only in phase 1 |

</details>

<details>
<summary>SecLang parser (4)</summary>

| Advisory | Severity | Affected | Summary |
| --- | --- | --- | --- |
| [GHSA-r9cg-63p5-63x3](https://github.com/corazawaf/coraza/security/advisories/GHSA-r9cg-63p5-63x3) | Medium | 3.0.0 – 3.8.1 | SecLang parser stops at a configuration line of 64 KiB or more without an error |
| [GHSA-wxqm-h544-5x9f](https://github.com/corazawaf/coraza/security/advisories/GHSA-wxqm-h544-5x9f) | Medium | 3.0.0 – 3.8.1 | Line continuation before a blank line or end of input drops a directive |
| [GHSA-92h4-p5g8-m828](https://github.com/corazawaf/coraza/security/advisories/GHSA-92h4-p5g8-m828) | Medium | 3.0.0 – 3.8.1 | A backslash at the end of a quoted action value hides the actions after it |
| [GHSA-f765-73xr-67p8](https://github.com/corazawaf/coraza/security/advisories/GHSA-f765-73xr-67p8) | Medium | 3.0.0 – 3.8.1 | Rule parser drops a trailing blank from operator arguments |

</details>

<details>
<summary>Logging and audit log (3)</summary>

| Advisory | Severity | Affected | Summary |
| --- | --- | --- | --- |
| [GHSA-p5vx-cfhh-3x39](https://github.com/corazawaf/coraza/security/advisories/GHSA-p5vx-cfhh-3x39) | Medium | 3.4.0 – 3.8.1 | Syslog audit writer over TCP lets request content form a separate syslog message |
| [GHSA-wfr5-mhjf-78rv](https://github.com/corazawaf/coraza/security/advisories/GHSA-wfr5-mhjf-78rv) | Medium | 3.0.0 – 3.8.1 | MatchedRule.ErrorLog writes the rule message without escaping |
| [GHSA-94qx-v882-xgh3](https://github.com/corazawaf/coraza/security/advisories/GHSA-94qx-v882-xgh3) | Medium | 3.4.0 – 3.8.1 | OCSF audit log formatter dereferences missing match data |

</details>

### Credits

**A huge thank you to Ervin Hegedüs (@airween)** for the ModSecurity coordination and fixes behind these releases, and **to Juan Pablo Tosso (@jptosso)** for cutting the 3.8.2 release.

Most of these were found with the Anthropic OSS Scanner (Claude). @fzipi filed and coordinated the scanner reports and developed the 3.9.0 security fixes. Thanks also to:

- @M4tteoP, who reviewed the 3.9.0 fixes, contributed the `REQUEST_URI` decoding ([#1915](https://github.com/corazawaf/coraza/pull/1915), [#1931](https://github.com/corazawaf/coraza/pull/1931)), found GHSA-4xj6-mv25-3f4c, and reported GHSA-7xrh-q7wf-g6rf and GHSA-m6g7-h3h5-f8m9.
- @ThejasRajamoney, who reported GHSA-3v33-7v5w-rmcf, and @kylekkkk61, who reported GHSA-q5vr-wvcf-w8cg.
- @JMak-Security and @yourpwnguy, who reported GHSA-5jw3-qm44-qcxx.
- @WalTeR-RE, @mamgad and @aelmosalamy, who reported GHSA-gvqj-wf68-gqjj, and @shehab910 and @RanaEzzat, who developed its fix.
- @Yanchon918s, who reported GHSA-6x9j-3xrj-6429.
- @claude.

If you find a security issue in Coraza, report it through the process in [SECURITY.md](https://github.com/corazawaf/coraza/blob/main/SECURITY.md) rather than opening a public issue.

---

## 3.8.2 in brief

Most of the 99 advisories fixed in 3.8.2 fall into a few groups:

- **Parser differentials.** 25 are in the body processors: multipart, XML, JSON and urlencoded bodies that Coraza read differently from the backend, or malformed bodies it accepted without setting `MULTIPART_STRICT_ERROR` or `REQBODY_ERROR`. 3.9.0 continues this work, see [Multipart](#multipart-one-body-one-reading).
- **The `net/http` middleware.** It could send response headers or a response body that phase 3 had not inspected, and it passed request trailers to the handler uninspected.
- **Variables and exclusions.** `FULL_REQUEST`, `FULL_REQUEST_LENGTH`, `AUTH_TYPE`, `PATH_INFO`, `SERVER_ADDR` and `SERVER_PORT` were empty or wrong. Run-time target exclusions leaked between concurrent transactions.
- **Operators and flow control.** `@restpath`, `@validateSchema`, `skip`, `skipAfter` and `allow` had bugs that skipped or mis-scoped rules.
- **Multiphase evaluation.** Eleven fixes apply only to builds with the `coraza.rule.multiphase_evaluation` tag.

3.8.2 also stops the XML body processor at the request body recursion limit, with `REQBODY_ERROR` set ([#1905](https://github.com/corazawaf/coraza/pull/1905)).

## `REQUEST_URI` is percent-decoded

[PR #1915](https://github.com/corazawaf/coraza/pull/1915), [ADR-0075](https://github.com/corazawaf/coraza/blob/main/docs/adr/0075-request-uri-percent-decoded.md).

Until now, `REQUEST_FILENAME` and `REQUEST_BASENAME` were percent-decoded and `REQUEST_URI` was not, so `/a%2Fb` read differently in each. `REQUEST_URI` is now decoded once, the same way: each `%XX` becomes its byte. `+`, invalid escapes and `%u` are kept as sent, so this is not the same as `t:urlDecode`. `REQUEST_URI_RAW` keeps the target exactly as sent.

| Sent | `REQUEST_URI` in 3.8.2 | `REQUEST_URI` in 3.9.0 |
| --- | --- | --- |
| `/d%20x/f%41+b.php?q=%41+b&r=%2526` | as sent | `/d x/fA+b.php?q=A+b&r=%26` |
| `/a%2Fb?c=%2F` | as sent | `/a/b?c=/` |
| `http://host/p?y=%41` | `/p?y=%41` | `/p?y=A` |
| `http:/admin?x=1` | `http:/admin?x=1` | `/admin?x=1` |

This follows libmodsecurity v3 and the [SecLang specification](https://github.com/seclang-org/seclang-spec/blob/main/adr/0038-uri-variables-percent-decoded.md). Rules now see `\` and `%5C`, or `..` and `%2e%2e`, as the same text. One consequence for exclusions: one keyed on the query part of `REQUEST_URI` (for example `&action=heartbeat`) can now be satisfied by `%26action%3Dheartbeat` inside another parameter. Key those on `ARGS_GET` or `QUERY_STRING` instead.

A CONNECT target that names no host (`""`, `:`, `@`) sets `URI_PARSE_ERROR`, so rule 200009 still rejects it ([#1931](https://github.com/corazawaf/coraza/pull/1931)).

## `@rx` anchors match ModSecurity

[PR #1922](https://github.com/corazawaf/coraza/pull/1922), [ADR-0076](https://github.com/corazawaf/coraza/blob/main/docs/adr/0076-rx-anchors-whole-value.md).

`@rx` used to compile every pattern as `(?sm)…`, so `^` and `$` matched at every line break. ModSecurity v2 compiles without multiline mode, and CRS writes `(?m)` where it wants per-line anchors. Since 3.8.2, the negated form `!@rx` already anchored to the whole value, so one pattern meant different things in `@rx` and `!@rx`.

Patterns are now compiled as `(?s)…`. Since [#876](https://github.com/corazawaf/coraza/pull/876), the README had announced this change for the next major version. It lands in 3.9.0 instead, because `@rx` and `!@rx` already anchored differently. The new `coraza.rule.regex_multiline` build tag restores the old behaviour. The old `coraza.rule.no_regex_multiline` tag is now the default and does nothing.

## Multipart: one body, one reading

Seven of the 18 advisories are in the multipart parser, and five of them share a cause. A body that Coraza parses one way and the backend parses another lets a field or a file reach the application without being inspected. Go's `mime/multipart`, PHP, Python's `email` and `multipart`, Werkzeug, busboy, formidable and others disagree on many edge cases. Coraza can't match all of them at once.

3.9.0 keeps reading the body as Go does. Where another common parser would read it differently, Coraza now sets `MULTIPART_STRICT_ERROR` (and, for quoting, `MULTIPART_INVALID_QUOTING`), and rule 200003 rejects the request with 400. These cases are now flagged:

- An unquoted boundary with characters outside letters, digits, and `+ _ - .`, such as `boundary=''AB`.
- An unquoted part `name`, `filename`, or `filename*` with `{`, `}`, or `*`, such as `name=a{b}`.
- A boundary sent in RFC 2231 form (`boundary*0=`, `boundary*=`). Browsers never send one.
- A backslash in a quoted part `name`.
- A part named only by `filename*`, with no plain `filename`. Coraza now reads it as a form field, as PHP and python-multipart do.

Rule 200016 is new and covers a related case: a quoted `name` that contains a `filename=` parameter, such as `name="a; filename=shell.php; "`. Parsers that split the header on `;` without honouring quotes see an upload there.

Browsers and common HTTP client libraries don't produce any of these bodies. The rule 200003 log line shows `MULTIPART_DUPLICATE_PART_HEADER`, `MULTIPART_INVALID_QUOTING`, and `MULTIPART_FILE_LIMIT_EXCEEDED`. Some of the cases above set only `MULTIPART_STRICT_ERROR`, so all three can read 0. If a legitimate client is rejected after the upgrade, please open an issue with the part headers it sent.

## Known limitations from 3.8, resolved

The 3.8 release post listed two limitations. Both are fixed:

- **Multipart form fields count against `SecArgumentsLimit`**, including parts that Go reads as fields. XML values count too ([GHSA-jgq8-436j-7rvc](https://github.com/corazawaf/coraza/security/advisories/GHSA-jgq8-436j-7rvc), [GHSA-3v33-7v5w-rmcf](https://github.com/corazawaf/coraza/security/advisories/GHSA-3v33-7v5w-rmcf)).
- **`SecUploadFileLimit` is enforced.** Past the limit, file parts are listed but not written to disk, and `MULTIPART_FILE_LIMIT_EXCEEDED` sets `MULTIPART_STRICT_ERROR`. `coraza.conf-recommended` sets it to 100. Set it to 0 to disable it.

## Other fixes

- `SecRuleUpdateActionById` and `SecRuleUpdateTargetById` apply to every listed ID and range, not only the first ([#1873](https://github.com/corazawaf/coraza/pull/1873)). `SecRuleUpdateActionById` also rejects an unclosed or trailing quoted action list ([#1920](https://github.com/corazawaf/coraza/pull/1920)).
- Audit log parts set through the Go API must start with `A` and end with `Z` ([#1862](https://github.com/corazawaf/coraza/pull/1862)). `host:port` syslog targets are dialled over TCP instead of failing at startup ([#1870](https://github.com/corazawaf/coraza/pull/1870)).
- `@inspectFile` rejects a program that cannot run when the rule loads, instead of never matching ([#1916](https://github.com/corazawaf/coraza/pull/1916)).
- `t:hexDecode` decodes pair by pair, as ModSecurity does ([#1914](https://github.com/corazawaf/coraza/pull/1914)). `t:cssDecode` treats CR, CRLF and FF as line continuations ([#1677](https://github.com/corazawaf/coraza/pull/1677)).
- Cookie names and values are also indexed with Unicode white space trimmed ([#1919](https://github.com/corazawaf/coraza/pull/1919)).
- The JSON flattening budget has a 64 KiB floor, so short arrays under long keys no longer get a request body error ([#1930](https://github.com/corazawaf/coraza/pull/1930)).
- Debug logging no longer panics in `With`, and derived loggers no longer share default fields ([#1866](https://github.com/corazawaf/coraza/pull/1866), [#1780](https://github.com/corazawaf/coraza/pull/1780)).

Thanks to @segflaunt, @jenshu, @liangzaihuanyv, @tonycoder-hub, @jay23606, @RytterMohn, @jayhemnani9910, and @UlikGames for their contributions.

---

Full changelogs: [3.8.2](https://github.com/corazawaf/coraza/releases/tag/v3.8.2) and [3.9.0](https://github.com/corazawaf/coraza/releases/tag/v3.9.0).
