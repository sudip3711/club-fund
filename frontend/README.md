# Club Fund Frontend

Phone-first Next.js App Router application based on the supplied Utsav HTML design archive.

## Start locally

1. Install the dependencies declared in `package.json`.
2. Set `API_ORIGIN=http://localhost:8080` (see `.env.example`).
3. Run `npm run dev` and open `http://localhost:3000`.

`next.config.ts` rewrites `/api/**` to Spring Boot. The UI uses the API for authentication, donor search, payments and decisions; it does not store financial data or calculate monetary totals in the browser.

## Screens in this slice

- Sign in, membership request, and forced password change.
- Home dashboard with the selected festival.
- Donor search and quick collection with cash/UPI/bank transfer methods.
- My records and receipts issued only after approval.
- Printable donation receipts and clearly marked pending acknowledgements.
- Donation and membership review queues based on the signed-in permissions.
- Festival management and a read-only Admin status overview.

The app uses exact decimal strings for money, debounced donor search, CSRF headers, idempotency keys, responsive touch targets, accessible labels, dark mode and Asia/Kolkata date display. PWA/offline support is not enabled; offline financial writes remain unsupported.
