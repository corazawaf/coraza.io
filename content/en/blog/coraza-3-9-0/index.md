---
title: "Coraza 3.9.0 Is Out"
description: "Eighteen security advisories, a percent-decoded REQUEST_URI, @rx anchors that match ModSecurity, a multipart parser that flags what other parsers read differently, and the behaviour changes to check before you upgrade."
date: 2026-12-21
draft: false
images: []
contributors: ["Felipe Zipitria"]
---

Coraza 3.9.0 shipped on 21 December. It is a security release: it fixes 18 advisories, one of them high severity, and it changes several things that rules see so that they match ModSecurity.

**Upgrade to 3.9.0.** This applies to everyone. Most of the issues below affect every 3.x release up to and including 3.8.2.

```sh
go get github.com/corazawaf/coraza/v3@v3.9.0
```

---

## Before you upgrade

{{< callout context="warning" >}}
**Two changes alter what existing rules match.** `REQUEST_URI` is now percent-decoded once, and `@rx` anchors `^` and `$` to the whole value instead of to each line. Custom rules that match encoded text in `REQUEST_URI`, or that rely on `^` and `$` matching at an inner line break, need checking. CRS passes its regression suite with both changes.
{{< /callout >}}

- **`REQUEST_URI` is percent-decoded once** ([#1915](https://github.com/corazawaf/coraza/pull/1915)). Move rules that match encoded text (`@contains %2e%2e`, `@validateUrlEncoding`) to `REQUEST_URI_RAW`. Rules that apply `t:urlDecode` to `REQUEST_URI` now decode twice: drop the transformation, or move the rule to `REQUEST_URI_RAW`.
- **`@rx` anchors `^` and `$` to the whole value** ([#1922](https://github.com/corazawaf/coraza/pull/1922)). Write `(?m)` in the pattern where you want per-line anchors, or build with the `coraza.rule.regex_multiline` tag to restore the old default.
- **More multipart bodies get a 400 from rule 200003.** See [Multipart](#multipart-one-body-one-reading) below for the list.
- **New rule 200016** in `coraza.conf-recommended` denies a quoted part `name` that contains a `filename=` parameter.
- **`SecUploadFileLimit 100`** is now set in `coraza.conf-recommended`, and it is enforced.
- **`SecArgumentsLimit` covers more of the request body:** multipart parts that Go reads as fields, and XML values. A request body argument dropped by the limit also sets `REQBODY_ERROR` ([#1804](https://github.com/corazawaf/coraza/pull/1804)), so rule 200002 rejects it even in configurations without rules 200004 and 200005.
- **Uploaded-file collections** (`FILES`, `FILES_NAMES`, `FILES_SIZES`, `FILES_TMPNAMES`) are keyed by form field name, so keyed targets such as `FILES:upload` match. `FILES_SIZES` used to be keyed by file name: rules that key it on a file name need the field name instead.
- **`SERVER_NAME`** is normalised: lower case, no port, no trailing dot. An IPv6 literal keeps its brackets.
- **`FULL_REQUEST`** follows ModSecurity v2's layout: request line, a blank line, the headers, one blank line, then the body ([#1927](https://github.com/corazawaf/coraza/pull/1927)).
- **Audit log:** with `SecAuditEngine RelevantOnly`, a transaction marked by a matched `log` or `auditlog` rule is now logged whatever its status ([#1824](https://github.com/corazawaf/coraza/pull/1824)). This writes more records with CRS. The default parts are `ABCFHZ` ([#1859](https://github.com/corazawaf/coraza/pull/1859)).

---

## Security advisories

All 18 advisories are published on the [repository's Security Advisories page](https://github.com/corazawaf/coraza/security/advisories). Each one has the full details and affected versions.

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

Most of these were found with the Anthropic OSS Scanner (Claude). Thanks to @M4tteoP, who reviewed every fix and found GHSA-4xj6-mv25-3f4c, to @ThejasRajamoney and @kylekkkk61 for their reports, and to @claude.

If you find a security issue in Coraza, report it through the process in [SECURITY.md](https://github.com/corazawaf/coraza/blob/main/SECURITY.md) rather than opening a public issue.

---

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

Full changelog: [3.9.0](https://github.com/corazawaf/coraza/releases/tag/v3.9.0).
