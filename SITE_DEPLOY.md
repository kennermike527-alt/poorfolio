# Deploy support/privacy pages for store URLs

This repo already includes:
- `site/privacy.html`
- `site/support.html`

Target URLs used in listing copy:
- `https://galt0x.github.io/poorfolio/privacy.html`
- `https://galt0x.github.io/poorfolio/support.html`

## GitHub Pages (recommended)

1. Push this repository to GitHub under account `galt0x` with repo name `poorfolio`.
2. In GitHub repo settings:
   - **Pages** -> **Build and deployment**
   - Source: **Deploy from a branch**
   - Branch: `main` (or `master`), folder `/site`
3. Wait for publish, then verify both URLs open publicly.

## Quick local preview

```bash
cd poorfolio/site
python -m http.server 8088
```

Open:
- http://localhost:8088/privacy.html
- http://localhost:8088/support.html
