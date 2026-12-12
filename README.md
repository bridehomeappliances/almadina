# Al Madina — Products & POS

A simple billing system for Al Madina with only two modules:

1. **Products** — add / edit / delete products (name, price, optional code & stock).
2. **POS Billing** — tap products to build a bill, add discount, take payment,
   save the bill and print the invoice (A4, with 18% GST per line).
   Recent bills can be reprinted, edited (quantities, items, discount,
   payment — stock and totals re-post automatically, same bill number),
   or deleted (deleting restores stock).

Every Save button locks while saving, and the server ignores a repeated
save of the same bill/product, so double taps never create duplicates.

## Run it

```bash
npm install
npm run build
npm start
```

Open http://localhost:3000 — the app connects to the Al Madina Supabase
project out of the box (built-in fallback config in
`lib/supabase-config.js`) and asks for sign-in. Env vars are optional and
override the fallback when both are set.

For offline demo mode (local JSON file, no login), opt in explicitly:

```bash
NEXT_PUBLIC_DEMO_MODE=1 npm run build
NEXT_PUBLIC_DEMO_MODE=1 npm start
```

## Go live with Supabase

1. Create a NEW Supabase project for Al Madina.
2. Run `al-madina-supabase-setup.sql` once in the SQL Editor
   (tables, security, bill functions, grants, sample products).
3. Authentication → Users → Add user (admin email + password), copy the
   user UUID, then run the MAKE ADMIN query at the bottom of the SQL file.
4. Env vars are optional — the built-in fallback config already points at
   the Al Madina Supabase project. To point at a different project, set
   both (copy `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL` — Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — anon public key, or
     `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — publishable key
5. Deploy (e.g. Vercel), then sign in.

Only signed-in users with a profile row can read or write data
(Row Level Security is on).

## Logo

The real Al Madina logo is in place. To change it, replace these
files (same names, no code change needed):

- `public/logo.png` — header, login page and printed invoice
- `app/icon.png` — browser favicon (512×512)
- `app/apple-icon.png` — Apple touch icon (180×180)

## Notes

- Shop name / phone / address / NTN are editable in the app (Shop Settings
  on the Products page) and appear on the invoice.
- GST is 18% per line, whole rupees, on the discounted amount.
- Prices on a bill always come from the product records (server-side);
  over-stock sales are refused.

## Live site

Production: https://almadina-chi.vercel.app

Note: env vars are no longer required — the built-in fallback config
(public publishable key; Row Level Security protects the data) keeps the
live site running with sign-in. If env vars are set in Vercel they
override the fallback, and because `NEXT_PUBLIC_*` values are baked in at
build time, redeploy after changing them.
