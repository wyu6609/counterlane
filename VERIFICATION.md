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

Publication and hosted sign-in results are recorded after deployment.
