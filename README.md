# DUNAMIS ELECTRONICS

Rwandan electronics storefront, RWF checkout and manual MTN MoMo confirmation. The storefront includes 306 sample listings, product options, comparison, wishlists, order tracking, reviews and an admin dashboard. Check prices, inventory, product information and image usage rights before trading.

## Local development

Use Node.js 24 and npm. Run `npm ci`, `npm test`, and `npm run check`. Create an ignored `.dev.vars` with a random local STORE_KEY. Run `npm run dev` to use local R2 simulation. Never copy production credentials into source files.

## Deploy from GitHub

1. Enable R2 in the destination Cloudflare account. Review pricing and confirm the Worker name and bucket in wrangler.jsonc are available for this store.
2. In GitHub Settings → Secrets and variables → Actions, set CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN and STORE_KEY as secrets. Use a random, unique admin key. Scope the token to the target account with Workers Scripts Edit and Workers R2 Storage Edit, plus account read access if required. Restrict production environment deployments to trusted main branch commits.
3. For an existing store complete the private migration below **before opening the new checkout**. For a new store the deployment workflow creates an empty private bucket if needed.
4. In Actions run **Verify and deploy Dunamis** on main. Tests run on every main push. Set the repository variable AUTO_DEPLOY to true only when automatic releases are desired. Alternatively use `npx wrangler login`, `npm run storage` once, and `npm run deploy`, then `npx wrangler secret put STORE_KEY` before use.
5. Check the workers.dev address, a product link, the admin dashboard, stock and account history. Add a custom domain in Workers settings when ready.

## Storage and transfer

Workers Assets serves public/ including the logo, storefront and WebP photos. worker.js serves product URLs, catalog and admin routes. api.js handles the checkout and customer API. shared.js handles pricing and stock. Keep base.json aligned with the client catalog and preserve product indices.

The BUCKET binding holds private R2 objects for catalog overrides, manual orders, settings, sales with reviews, and profile records. Keep bucket public access disabled. GitHub contains no live customer database. The migration tools require authorized access to both environments.

1. Pause new writes to the old store for the final snapshot. In the **source** Worker only, temporarily install migration/source-export.js and route POST /private-export to exportStore(request, env). For a single-file Worker inline the helper without its export keyword. Set a one-time MIGRATION_KEY secret of at least 32 random characters. Do not reuse STORE_KEY.
2. In a trusted local shell supply SOURCE_ORIGIN and MIGRATION_KEY securely and run `node scripts/migrate.mjs export`. It writes an ignored private backup. Remove the temporary source route and secret. Never upload the backup to GitHub or public assets.
3. Create a dedicated empty bucket with `npm run storage`. Supply the destination Cloudflare account ID and API token through environment variables and run `node scripts/migrate.mjs restore`. This checks each object by reading it back. Keep both stores closed to writes during restore. If interrupted, retain the backup and inspect the partial destination before retrying.
4. Deploy, verify counts and representative records, then switch traffic. Keep the previous deployment available for rollback. Reconcile any newer writes before rolling back. Browser-only carts, preferences and private account keys stay on the original origin. Customers must retain their sign-in keys to recover history on a new domain.

The transfer assumes a small JSON store. Sales use a shared R2 object with conditional writes. Consider a transactional database before scaling. MoMo remains manually verified.
