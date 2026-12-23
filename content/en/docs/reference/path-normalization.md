---
title: "Path Normalisation"
description: "How Coraza exposes the request path to rules, why REQUEST_FILENAME misses non-canonical spellings of a path, and how t:normalizePath fixes it."
lead: "Coraza does not normalise the request path. This page shows what the path variables contain and how to write path rules that also cover non-canonical spellings."
date: 2026-12-19T00:00:00+00:00
lastmod: 2026-12-19T00:00:00+00:00
draft: false
images: []
weight: 350
toc: true
---

## Path variables

| Variable | Content |
|----------|---------|
| `REQUEST_URI` | Path and query string as received, not percent-decoded. An absolute-form target loses its scheme and host, and a raw `#` before any `?` drops the fragment. |
| `REQUEST_URI_RAW` | The request target verbatim, before any parsing. Use it for rules that need the fragment. |
| `REQUEST_FILENAME` | The path without the query string. Percent-decoded whenever the URI parses. After a malformed escape such as `%zz` it is left as received and `URI_PARSE_ERROR` is set. A raw `#` also sets the flag and drops the fragment, and the path is still decoded. Not normalised. |
| `REQUEST_BASENAME` | The part of `REQUEST_FILENAME` after the last `/` or `\`, or the whole path when it ends in one. |

Repeated slashes, `.` and `..` segments stay in place. This is deliberate.

## Effect on rules

```apache
SecRule REQUEST_FILENAME "@streq /admin/secret" "id:1,phase:1,deny,status:403"
```

Results with Coraza v3.8.2, `SecRuleEngine On`, request paths without a query string:

| Request path | No transformation | `t:normalizePath` | `t:normalizePathWin` |
|--------------|-------------------|-------------------|----------------------|
| `/admin/secret` | blocked | blocked | blocked |
| `//admin/secret` | allowed | blocked | blocked |
| `/admin//secret` | allowed | blocked | blocked |
| `/./admin/secret` | allowed | blocked | blocked |
| `/%2e/admin/secret` | allowed | blocked | blocked |
| `/foo/../admin/secret` | allowed | blocked | blocked |
| `/admin\secret` | allowed | allowed | blocked |

Many upstreams map the non-canonical spellings other than `\` back to `/admin/secret`. Some servers, mostly Windows-oriented ones, treat `\` as a separator. `REQUEST_URI` gives the same results except for percent-encoded spellings such as `/%2e/`. With a query string, `@streq` on `REQUEST_URI` never matches the bare path, so anchor path rules on `REQUEST_FILENAME`.

## Transformations

- `t:normalizePath` collapses repeated slashes, drops `.` segments, resolves `..` segments and keeps a trailing slash.
- `t:normalizePathWin` does the same after turning `\` into `/`. It also strips NTFS alternate data stream suffixes and trailing dots and spaces from each component.
- `normalisePath` and `normalisePathWin` are accepted spellings of the same transformations.

`REQUEST_FILENAME` is already decoded unless the URI has a malformed escape, so `t:urlDecode` before `t:normalizePath` is only needed for rules that must cover that case, or that guard an upstream which decodes a second time: `/%252e/admin/secret` reaches the rule as `/%2e/admin/secret`, and only `t:urlDecode,t:normalizePath` blocks it. `t:urlDecode` also turns a literal `+` into a space, so `/admin+secret` no longer matches `@streq /admin+secret`. If the upstream keeps `+`, keep a rule with only `t:normalizePath` next to the decoded one. Add `t:normalizePath` to every rule that anchors on a path:

```apache
SecRule REQUEST_FILENAME "@streq /admin/secret" "id:2,phase:1,t:normalizePath,deny,status:403"
```

`t:normalizePath` keeps a trailing slash, and a path ending in `/.` or `/..` ends in one, so `@streq /admin/secret` still misses `/admin/secret/`. Use `@rx ^/admin/secret/?$` to cover both.

Leave it off only when the rule hunts for path anomalies, such as `//` or `/../`. That rule needs the raw value.

## Why the engine does not normalise

- It would silently change the meaning of every existing rule.
- It would diverge from ModSecurity and SecLang, which Coraza targets for compatibility.
- Rules could no longer detect path anomalies, because the engine would have removed them before evaluation.

## Deployment

nginx merges slashes by default. Envoy does not: `normalize_path` and `merge_slashes` both default to `false` (the Envoy documentation says the `normalize_path` default may change), so a connector such as `coraza-proxy-wasm` hands Coraza the path unchanged. Set these on the HTTP connection manager:

```yaml
normalize_path: true
merge_slashes: true
path_with_escaped_slashes_action: UNESCAPE_AND_REDIRECT
```

`path_with_escaped_slashes_action` covers `%2F` and `%5C`. `UNESCAPE_AND_REDIRECT` redirects such a request to the unescaped path, `REJECT_REQUEST` answers with a 400. Envoy rejects gRPC requests with these sequences under either action, with the gRPC status INTERNAL (13), because gRPC clients do not follow redirects. For gRPC listeners, use `REJECT_REQUEST`. Keep `t:normalizePath` in the rules as well, because the rules can ship to deployments whose proxy you do not control.
