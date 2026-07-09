# kiwix-dark

Server-side dark mode for a self-hosted [`kiwix-serve`](https://github.com/kiwix/kiwix-tools),
injected by your reverse proxy. No fork, no rebuild of kiwix, no browser
extension: point a proxy at your existing `kiwix-serve` and every page
gains a dark theme plus an Auto / Dark / Light toggle.

This fills [kiwix-tools issue #421](https://github.com/kiwix/kiwix-tools/issues/421),
"Add a dark mode to kiwix-serve", open since 2020.

## What it is

Two tiny static assets:

- **`kiwix-dark.css`** - a dark theme covering the libkiwix viewer chrome
  (toolbar, search, autocomplete), the welcome/library page (book tiles,
  filters, footer), and MediaWiki (Vector-2022) article content rendered
  inside the ZIM `#content_iframe`. Every rule is gated under
  `:root[data-kiwix-theme="dark"]`, so **light mode ships zero overrides**
  and the native kiwix look is untouched.
- **`kiwix-dark.js`** - a ~150-line vanilla IIFE (no dependencies) that
  resolves the effective theme, stamps it on `<html>`, and adds the toggle.

## How it works

1. Your reverse proxy injects, before `</head>` on every `text/html`
   response, a stylesheet link and a deferred script:

   ```html
   <link rel="stylesheet" href="/kiwix-dark.css">
   <script src="/kiwix-dark.js" defer></script>
   ```

   Because the ZIM article content is served through the same proxy, the
   injection also lands inside the same-origin `#content_iframe`.

2. The script reads a preference from `localStorage['kiwix-theme']`
   (`auto` | `light` | `dark`, default `auto`) and computes the effective
   theme. `auto` follows the OS via
   `matchMedia('(prefers-color-scheme: dark)')`. It then sets
   `data-kiwix-theme="light|dark"` on `<html>`, which the gated CSS keys
   off. There is no `prefers-color-scheme` media query in the CSS itself;
   the script is the single resolver, so `auto` behaves consistently.

3. The script runs in **both** the top page and the content iframe. Each
   document self-applies on its own load, so the first paint is already
   correct with no flash and no cross-frame messaging needed to render.

4. Only the top window adds a `#kiwix-theme-toggle` button to the toolbar.
   Clicking it cycles `auto -> dark -> light`, saves to `localStorage`,
   and live-updates its own label, the top document, and the iframe
   document. An OS-scheme `change` listener re-applies while in `auto`.

## Quick start

Place `kiwix-dark.css` and `kiwix-dark.js` somewhere your proxy can read
(the examples assume `/opt/kiwix-dark/`), assume `kiwix-serve` is running
on `127.0.0.1:8080`, and front it on port `8090`.

### nginx (built-in, no plugins)

nginx ships `sub_filter`, so nothing extra to build. See
[`examples/nginx.conf`](examples/nginx.conf). The core of it:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Accept-Encoding "";   # see gzip caveat below
    sub_filter_once  off;
    sub_filter_types text/html;
    sub_filter '</head>'
        '<link rel="stylesheet" href="/kiwix-dark.css"><script src="/kiwix-dark.js" defer></script></head>';
}
```

Plus two `location = /kiwix-dark.css` / `= /kiwix-dark.js` `alias` blocks
to serve the assets.

### Caddy (needs the replace-response plugin)

Caddy core has no `sub_filter`; use the `replace-response` plugin. Build
it in:

```sh
xcaddy build --with github.com/caddyserver/replace-response
```

Then use [`examples/Caddyfile`](examples/Caddyfile), which strips upstream
compression, injects the same two tags via `replace_response`, and serves
the assets with `file_server`.

## The gzip caveat

Body-rewriting (nginx `sub_filter`, Caddy `replace-response`) only works
on an **uncompressed** upstream body. `kiwix-serve` may gzip its HTML, and
a gzipped body will not match the `</head>` needle, so **injection
silently does nothing**. Both examples fix this by blanking the
upstream-facing `Accept-Encoding` header
(`proxy_set_header Accept-Encoding "";` / `header_up Accept-Encoding ""`),
forcing plain HTML from kiwix. The proxy can still compress the final
response to the client (`gzip on;` / `encode`).

## Compatibility

- Built against **libkiwix 14.x** viewer chrome and the current
  welcome/library markup (`#kiwixtoolbar`, `.kiwixNav`, `.book__*`).
- Content theming targets **MediaWiki-family ZIMs** (Wikipedia, Wiktionary,
  Wikivoyage, etc.) using the Vector-2022 skin, which is the large majority
  of what people self-host.
- Non-MediaWiki ZIMs (Gutenberg, Stack Exchange dumps, arbitrary sites)
  **degrade gracefully**: the base surfaces, links, and code blocks still
  get themed, and anything unrecognized simply keeps its own styling. The
  toggle and auto-follow still work everywhere.
- The toggle relies on `localStorage`; in private/incognito contexts where
  it is unavailable, all access is wrapped in `try/catch` and the theme
  falls back to `auto` per page load.

## Screenshots

| Library (dark) | Article (dark) |
| --- | --- |
| ![Library page in dark mode](screenshots/library-dark.png) | ![Wikipedia article in dark mode](screenshots/article-dark.png) |

*(placeholder images; replace with your own captures)*

## License

GPL-3.0-or-later, matching Kiwix. See [`LICENSE`](LICENSE).
