# DUNAMIS ELECTRONICS

Rwandan electronics storefront, RWF checkout and manual MTN MoMo confirmation. The storefront includes 306 sample listings, product options, comparison, wishlists, order tracking, reviews and an admin dashboard. Check prices, inventory, product information and image usage rights before trading.

## Local development

Use Node.js 24 and npm. Run `npm ci`, `npm test`, and `npm run check`. Create an ignored `.dev.vars` with a random local STORE_KEY. Run `npm run dev` to use local R2 simulation. Never copy production credentials into source files.

## Cloudflare Workers (default)

Use main, repository root, Worker name dunamis, and deploy command npx wrangler deploy. No build command is needed. Set STORE_KEY as an encrypted Worker secret. Verify BUCKET points to dunamis-electronics-store. Open the assigned workers.dev URL shown by Cloudflare.

## Optional Cloudflare Pages

Suggested address **https://dunamis-electronics.pages.dev** subject to availability. Connect this repository through Workers & Pages → Create application → Pages → Import an existing Git repository.

- Project name **dunamis-electronics**, production branch **main**, framework **None**.
- Set root directory **pages**, output directory **public**, build command **node ../scripts/pages.mjs**, and NODE_VERSION **24**.
- Enable R2 and create the private bucket **dunamis-electronics-store** before deploying. Production uses the BUCKET binding in wrangler.jsonc. Disable preview deployments unless you supply separate test storage. Never share production secrets with previews.
- Set **STORE_KEY** as an encrypted production secret in Pages settings, then redeploy. Do not place it in Git. GitHub Actions only runs verification. Cloudflare Pages handles production releases directly from GitHub.
- Confirm the assigned URL, /product/0, /catalog, admin login and account history. Pages serves product paths using its SPA fallback and invokes functions only for /shop, /catalog and /orders.

## Storage and transfer

Cloudflare static assets serve public/ including the logo, storefront and WebP photos. worker.js serves catalog and admin routes. api.js handles the checkout and customer API. shared.js handles pricing and stock. Keep base.json aligned with the client catalog and preserve product indices.

The BUCKET binding holds private R2 objects for catalog overrides, manual orders, settings, sales with reviews, and profile records. Keep bucket public access disabled. GitHub contains no live customer database. The migration tools require authorized access to both environments.

1. Pause new writes to the old store for the final snapshot. In the **source** Worker only, temporarily install migration/source-export.js and route POST /private-export to exportStore(request, env). For a single-file Worker inline the helper without its export keyword. Set a one-time MIGRATION_KEY secret of at least 32 random characters. Do not reuse STORE_KEY.
2. In a trusted local shell supply SOURCE_ORIGIN and MIGRATION_KEY securely and run `node scripts/migrate.mjs export`. It writes an ignored private backup. Remove the temporary source route and secret. Never upload the backup to GitHub or public assets.
3. Create a dedicated empty bucket with `npm run storage`. Supply the destination Cloudflare account ID and API token through environment variables and run `node scripts/migrate.mjs restore`. This checks each object by reading it back. Keep both stores closed to writes during restore. If interrupted, retain the backup and inspect the partial destination before retrying.
4. Deploy, verify counts and representative records, then switch traffic. Keep the previous deployment available for rollback. Reconcile any newer writes before rolling back. Browser-only carts, preferences and private account keys stay on the original origin. Customers must retain their sign-in keys to recover history on a new domain.

The transfer assumes a small JSON store. Sales use a shared R2 object with conditional writes. Consider a transactional database before scaling. MoMo remains manually verified.
