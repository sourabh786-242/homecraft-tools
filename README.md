# HomeCraft Tools

Pure **HTML5, CSS3, and Vanilla JavaScript (ES Modules)** static website — every single page has its own independent, editable HTML5 source file, zero React, zero Vite, and zero npm dependencies.

## Folder Hierarchy

```text
.
├── index.html                       # Homepage (route: /)
├── tools.html                       # All 60 calculators directory (route: /tools)
├── about.html                       # About page (route: /about)
├── contact.html                     # Contact page (route: /contact)
├── how-it-works.html                # How It Works page (route: /how-it-works)
├── methodology.html                 # Calculation Methodology page (route: /methodology)
├── privacy.html                     # Privacy Policy (route: /privacy)
├── terms.html                       # Terms & Conditions (route: /terms)
├── cookies.html                     # Cookie Policy (route: /cookies)
├── disclaimer.html                  # Estimating Disclaimer (route: /disclaimer)
├── 404.html                         # Not Found page (noindex)
├── categories/                      # 8 independent category HTML source files (/categories/<slug>)
├── calculators/                     # 60 independent calculator HTML source files (/tools/<slug>)
├── guides/                          # Guides index + 4 independent guide HTML files (/guides, /guides/<slug>)
├── components/
│   ├── header.html                  # Reusable header, Categories mega-dropdown & mobile drawer
│   └── footer.html                  # Reusable 4-column footer
├── assets/
│   └── images/                      # Photography, Living Room Studio textures & opt/ (AVIF/WebP + manifest)
├── css/
│   ├── base/tokens-and-reset.css
│   ├── components/
│   │   ├── core-and-calculators.css
│   │   ├── motion-and-diagrams.css
│   │   └── living-room-studio.css
│   └── pages/
│       ├── home-journey.css
│       ├── home-dark-sections.css
│       ├── home-obsidian.css
│       └── home-refinements.css
├── js/
│   ├── core.js, home-journey.js, motion.js, calc-page.js, calc-ui.js,
│   │   diagrams.js, paint-studio.js, visualizer.js, living-room-*.js
│   └── calculators/                 # Pure ES-module engines for all 60 calculators + test registry.js
├── src-data/                        # Structured config & SEO reference data (future CMS boundary)
│   ├── site-config.mjs              # Origin, CSS partial manifest, branding & legal reference data
│   ├── site-data.mjs                # 8 categories, 60 tools, 4 guides & image registry
│   └── seo-map.mjs                  # SEO titles, descriptions, keywords & link map
├── scripts/
│   ├── build.mjs                    # Static builder: HTML sources + shared partials -> ./dist
│   ├── pages-manifest.mjs           # Explicit source-file -> clean public URL mapping (all 84 pages)
│   ├── minify.mjs                   # Zero-dependency CSS/JS minifier
│   ├── optimize-images.mjs          # Generates responsive AVIF/WebP variants via ImageMagick
│   ├── test-calculators.mjs         # 60-calculator accuracy & diagram honesty test suite
│   ├── test-living-room.mjs         # Living Room Studio unit & integration tests
│   └── verify-site.mjs              # Sources, HTML, SEO, JSON-LD, CSP, headers & HTTP verifier
├── public/                          # favicon.svg, generated robots.txt & sitemap.xml
├── server.mjs                       # Local-only static preview server (port 3000)
├── vercel.json                      # Static Vercel deployment & security header configuration
├── .env.example                     # Documents optional build-time SITE_URL (no runtime secrets)
└── package.json                     # Zero dependencies; npm scripts only
```

## Editing Pages

- Open any page directly (for example `about.html`, `categories/paint-wall-decoration.html`, `calculators/paint-calculator.html`, or `guides/how-much-paint-do-i-need.html`) to edit its HTML structure, headings, copy, tables, FAQs, or SEO metadata.
- Edit `components/header.html` or `components/footer.html` once to update shared navigation or footer links across all 84 pages.
- Run `npm run build` to compile clean-URL output into `dist/` with fingerprinted CSS/JS assets, `sitemap.xml`, and `robots.txt`.

## Local Commands

```bash
npm run build                     # Build all 84 independent HTML sources into ./dist
npm run dev                       # Preview ./dist locally on http://localhost:3000
npm test                          # Run 60-calculator accuracy & diagram tests
node scripts/test-living-room.mjs # Run Living Room Studio tests
npm run lint                      # Verify all 84 sources, routes, SEO, CSP, headers & caching
```

## Vercel Deployment (Static Hosting)

1. Push this repository to GitHub (or deploy directly with Vercel CLI).
2. Vercel reads `vercel.json`: **Framework Preset:** Other (`null`), **Build Command:** `npm run build`, **Output Directory:** `dist`, **Clean URLs:** enabled (`trailingSlash: false`).
3. Optionally set `SITE_URL` as a build-time env var for staging/custom domains (defaults to `https://homecrafttools.com`).
