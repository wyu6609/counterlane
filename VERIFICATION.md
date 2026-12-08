# Verification

## Automated checks

- `npm run lint`: passed.
- `npm run typecheck`: passed, including frontend and private API.
- `npm test`: 13 passing tests. Domain tests cover unit/weighted money, tax rounding, stock limits, duplicate cart entries, malformed imports, leading zeros and EAN-13 check digits.
- Embedded PostgreSQL runs the optional Supabase migration and actual SQL isolation tests, including anonymous access denial, cross-merchant reads/writes/checkout denial and idempotent checkout.
- Real SQLite executes the private API's schema and SQL. Tests cover two merchants, cross-merchant product/sale denial, ignored client ownership/pricing, weighted totals, stock deductions, failed overselling, duplicate barcodes, archive/restore, cross-origin write rejection and retry idempotency.
- A stale-revision test intervenes between reading a catalog and committing a sale, proving stock and receipts stay unchanged until a successful retry.
- `npm audit --omit=dev`: zero reported vulnerabilities at verification time.
- Both demo and private production builds are checked before publishing.

## Browser checks

- Opened the sample store with 20 starter products.
- Added one avocado and 500 g tomatoes to the cart; subtotal was $5.50.
- Recorded a sample cash sale; receipt, sales history and stock updated.
- Created a product with barcode `000123450009`, package weight 350 g, price $8.25 and stock 12.
- Edited that product to $8.50 and refreshed; its values and leading zeros persisted.
- Entered an unknown barcode; Add Product opened with the barcode prefilled.
- Checked the 375 px phone layout, bottom navigation, mobile cart and review dialog.
- Verified native form dialog initial focus and Escape dismissal.

## Device-dependent or unverified limits

- A physical phone camera and a USB/Bluetooth scanner were not available for hardware testing. Camera permission, focus distance and barcode quality vary by device. Manual input and image decoding provide fallbacks.
- Printer hardware and physical label dimensions were not tested. Browser print layout is provided for receipts and labels.
- Payment processing, scale integration, refunds, multi-staff roles, category-specific tax and realtime updates are outside this version.
- The optional Supabase provider's real email confirmation and password-reset delivery require a provisioned project and SMTP configuration; these were not live-tested.

## Hosted verification

- GitHub Actions run 48118460612 passed locked installation, lint, type checks, all 13 tests, production build and Pages deployment.
- Opened https://wyu6609.github.io/counterlane/ in the browser. Styles, original product artwork and all 20 starter products loaded under the repository path.
- Opened Catalog, refreshed its direct `/#/catalog` link, re-entered the sample workspace and confirmed Catalog remained the selected view.
- Published the private app at https://counterlane-private.khakisardine3.chatgpt.site. Confirmed the live `DB` binding and `merchants`, `products`, and `sales` tables.
- Verified that an anonymous visit requires sign-in and that a signed-in non-owner receives 403. The private site remains restricted to its owning account.
- The verified owner account uses Sign in with Apple. Apple requires the owner to complete authentication, so authenticated cloud onboarding and CRUD have not yet been browser-verified. API ownership and checkout are covered by the SQLite integration tests above.
- Barcode-photo upload testing was blocked by the browser extension's file-access setting. Photo decoding and physical camera scanning remain unverified on a real device.

