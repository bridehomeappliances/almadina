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

## Run it (demo mode — no setup)

```bash
npm install
npm run build
npm start
```

Open http://localhost:3000 — with no Supabase env vars set, the app runs in
demo mode on a local JSON file (`data/db.json`, auto-created with sample
products). Demo data does not persist on serverless hosts like Vercel.

## Go live with Supabase

1. Create a NEW Supabase project for Al Madina.
2. Run `al-madina-supabase-setup.sql` once in the SQL Editor
   (tables, security, bill functions, grants, sample products).
3. Authentication → Users → Add user (admin email + password), copy the
   user UUID, then run the MAKE ADMIN query at the bottom of the SQL file.
4. Set env vars (copy `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL` — Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — anon public key
5. Deploy (e.g. Vercel) with those env vars, then sign in.

Only signed-in users with a profile row can read or write data
(Row Level Security is on).

## Logo

The current logo is a temporary placeholder. To use the real Al Madina
logo, replace these files (same names, no code change needed):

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

Note: `NEXT_PUBLIC_*` env vars are baked in at build time. After adding or
changing them in Vercel (Settings → Environment Variables, Production),
redeploy — otherwise the site keeps showing the `/setup` lock page.
