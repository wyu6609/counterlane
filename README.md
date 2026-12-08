# Counterlane

A phone-friendly barcode catalog and register for independent merchants and restaurants. Includes 20 editable starter products, original illustrations, camera scanning, weighted sales, inventory and receipts.

- Public sample store: https://wyu6609.github.io/counterlane/
- Private merchant app: https://counterlane-private.khakisardine3.chatgpt.site
- Source: https://github.com/wyu6609/counterlane

The GitHub Pages version is a browser-local demonstration. The separate private version uses real ChatGPT sign-in and a persistent database. Public source code does not expose private merchant records.

## Run locally

Use Node **22.18+** and npm.

```sh
npm install
npm run dev
```

Open the Vite URL, then choose **Explore the sample store**. The demo needs no credentials or environment file.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run preview
```

CI uses `npm ci` for locked installs. `npm run build` creates the Pages demo in `dist/`. `npm run build:private` creates the server-backed app in `dist/server/index.js`, with migrations in `dist/.openai/drizzle/`.

## Using the app

1. **Register** browses, searches and scans products.
2. A known barcode adds its product. Weighted products ask for grams from your separate scale; the camera cannot measure weight.
3. An unknown barcode opens Add Product with the barcode prefilled. Enter name, price, weight, category and stock.
4. **Catalog** edits or removes products. Removal archives a product, preserving historic receipts. Scan or enter the same barcode again and save to restore it.
5. Review the order, collect cash or use your card terminal, acknowledge payment, then record the sale. Stock and the receipt save together.
6. **Sales history** opens printable receipts and exports CSV. **Store settings** changes name/tax and downloads a JSON backup.

**No payments are processed.** The app never requests card numbers. It records cash or externally processed card sales. Tax is one configurable percentage, initially 0%; category-specific rules, refunds, payment terminals and cash drawers are not integrated.

### Barcode scanning

- Camera scanning prefers the rear camera and requires HTTPS, permission and a supported browser. Open the hosted URL directly on your phone.
- **Scan from photo** decodes a barcode image. Manual entry remains available when permission is denied, no camera is available or a code cannot be read.
- USB/Bluetooth scanners that type text and press Enter work in the search field.
- **Catalog > Print labels** prints Code 128 sample labels. The 20 fictional EAN-13 seed barcodes have valid check digits. This is not a global product lookup service; add real barcodes to your own catalog.
- Barcodes remain text, preserving leading zeros. Package weight and weighted stock use whole grams. Weighted prices are per kilogram. Currency is USD.

## Real private accounts

The hosted private app uses Sites' ChatGPT sign-in. The platform validates identity and provides server-only identity headers. `worker/api.ts` derives ownership from the signed-in user, never a browser-supplied owner ID. Each approved account gets its own catalog and sales.

The launch is **owner-private**. To onboard another merchant, grant their account access through the site's sharing controls. A link alone does not grant access. Staff roles and multiple people sharing one merchant workspace are not implemented.

D1 stores merchants, products and sale snapshots. Catalog updates and checkout use atomic batches guarded by a merchant revision. Conflicting changes return a refresh/review error. Checkout reads current prices, tax and stock on the server. A retry with the same order ID returns the original receipt without deducting stock twice. Private writes are not silently queued offline.

This Worker requires Sites' trusted authentication dispatch. Do not expose it on an arbitrary host that accepts unverified identity headers. Use the optional Supabase provider for other static hosts.

### Private build and migrations

`.openai/hosting.json` declares the project and `DB` binding. Keep private credentials out of this manifest and frontend code.

```sh
# After editing db/schema.ts:
npm run db:generate
npm run typecheck
npm test
npm run build:private
```

Commit generated `drizzle/` SQL and metadata. Applied migrations are immutable; append new ones. Sites provisions D1, applies migrations and deploys through its source/version workflow. Onboarding creates sample products outside migrations.

The hosted private API accepts **40 products per import** and **40 distinct lines per order**. History loads the latest **1,000 receipts**. Older receipts remain in the database, but pagination and all-history export are not implemented. Backups include currently loaded data. Refresh to see another device's changes; updates are request-based, not realtime.

## GitHub Pages deployment

1. Push this source to `main`.
2. Open **Settings > Pages > Build and deployment > Source** and select **GitHub Actions**.
3. `.github/workflows/pages.yml` installs locked dependencies, lints, type-checks, tests, builds and deploys `dist/`.
4. Pushes to `main` deploy automatically. Manual runs are available under **Actions > Deploy Counterlane to GitHub Pages > Run workflow**.

Vite's `base: "./"` resolves assets under `/counterlane/`. Navigation uses hashes, so direct `/#/catalog` and `/#/sales` links refresh correctly. The Pages workflow explicitly selects demo mode and needs no backend secrets.

Keep operational merchant work on the separate private app. Pages serves the educational sample and does not provide server-side access control or private records.

## Optional Supabase provider

A portable Supabase Auth/Postgres provider is included for a non-Pages static host.

1. Create a Supabase project and apply `supabase/migrations/001_counterlane.sql`.
2. Enable email/password sign-in and email confirmation. Configure SMTP and a minimum 12-character password before a live rollout.
3. Allow the exact frontend URL in Auth redirect settings, including its path/trailing slash. Add the local Vite URL as needed. PKCE email links must open in the browser that initiated the request.
4. Copy `.env.example` to `.env.local`. Set `VITE_AUTH_PROVIDER=supabase`, `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` using the public browser key. Never put a service-role key, secret key or database password in `VITE_*`.
5. Build and deploy on your chosen host, confirm email, sign in and name the store.
6. Run `supabase/tests/isolation.sql` in staging. It rolls back fixtures and verifies ownership and checkout.

Postgres row-level security protects merchant tables. Checkout validates ownership, locks products, computes authoritative totals and saves inventory with the receipt transactionally. This optional provider is integration-tested locally; a live Supabase project and SMTP delivery are not provisioned.

## Seed data and reset

- Edit `src/seed.ts` to change the 20 starter items. `src/components.tsx` contains original SVG artwork; no third-party product photography is bundled.
- Seed edits do not overwrite existing data. Use **Store settings > Reset demo**, then confirm, to restore the browser demo from current seeds.
- Only demo activity uses `localStorage` (`counterlane-demo-v1`). It is separate from cloud records. A storage failure shows an error instead of reporting a successful save.
- Uncheck **Start with 20 sample products** during private onboarding for an empty catalog. No destructive cloud reset action is exposed.
- Catalog JSON imports add products with fresh IDs. They do not restore sales or overwrite existing barcodes. Demo imports allow 2,000 products; hosted private imports allow 40.

## Project map

| Path                            | Purpose                                                            |
| ------------------------------- | ------------------------------------------------------------------ |
| `src/App.tsx`, `src/styles.css` | Responsive register, catalog, sales, settings, sign-in, onboarding |
| `src/components.tsx`            | Scanner, barcode labels, editor, illustrations, dialogs            |
| `src/domain.ts`, `src/seed.ts`  | Validation, money/weight logic and starter catalog                 |
| `src/backend.ts`                | Demo, Sites and optional Supabase gateways                         |
| `worker/`                       | Authorized private API and bundled asset server                    |
| `db/schema.ts`, `drizzle/`      | D1 schema and generated migrations                                 |
| `supabase/`                     | Optional Postgres migration and isolation tests                    |
| `tests/`                        | Domain, real SQLite API and embedded Postgres integration tests    |
| `.github/workflows/pages.yml`   | Checked demo deployment                                            |

See [VERIFICATION.md](VERIFICATION.md) for checks and limitations. Fonts use DM Sans and Manrope from Google Fonts, with system fallbacks. Lucide icons and dependencies retain their respective licenses.
