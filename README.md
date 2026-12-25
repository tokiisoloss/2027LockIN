# Lock In 2027

Run Node 24, npm ci and npm run dev. For production use npm run build then npm start. The server listens on PORT (default 3000). Local development defaults to SQLite under DATA_DIR (default data). Hosted accounts use Supabase Postgres. Demo changes stay in memory until reload.

## Vercel and Supabase

1. [Import this GitHub repository into Vercel](https://vercel.com/new/import?s=https%3A%2F%2Fgithub.com%2Ftokiisoloss%2F2027LockIN). Choose Hobby for personal use and the Vite preset. Add a private random SQUAD_SETUP_CODE in Environment Variables. Deploy.
2. In the Vercel project open Storage → Create Database → Supabase. Choose the Free plan, connect the database to the project and allow the integration to supply POSTGRES_URL. Alternatively set DATABASE_URL on Vercel to the Supabase transaction pooler connection URI from Connect (port 6543), using a URL-encoded password. Keep these settings server-only. Never use a VITE_ prefix for secrets.
3. Redeploy the latest production deployment after connecting. The first API request creates a private lockin schema and tables. No manual SQL is needed. The app stores password hashes, session tokens and compressed JPEGs in Postgres. The app caps combined photos at 300 MB. Monitor the free database and network quotas. Use separate databases for preview environments.
4. Open /api/state in a signed-out browser. A successful connection returns null. A setup message means the Vercel environment variables are missing.

If certificate verification fails, open **Database → Settings → SSL Configuration** in the Supabase project and choose **Download Certificate**. Open the downloaded certificate in a text editor and copy the full PEM text, including the BEGIN and END lines, into a Vercel **Production** environment variable named `DATABASE_CA_CERT`. Redeploy after saving. The app uses this certificate to verify the server and checks that the certificate matches the hostname in the connection URL.

## Invite your squad

1. Open the HTTPS URL. Select Demo · Sign up. Create the first account using the setup code.
2. Open Profile and privately share the squad invite code and the same URL with three friends. They use the invite code in place of the setup code. Sign in again from Profile. Use a password manager as email recovery is pending.
3. On iPhone use Safari → Share → Add to Home Screen. On Android use Chrome → Install app or Add to Home screen.
4. Test a gym check-in, meal photo and chat message between phones. Reload and verify each account retains its own progress.

## Daily use

Tap a habit name for numeric totals and editing, or tick its box to complete. Manage schedule also lists habits on rest days. Edit changes take effect today. Daily boundaries follow signup timezone. The timer credits time on finish to the original Deep work habit scheduled in minutes. Streaks skip rest days. The bell lists yesterday's misses and recent events. The app refreshes every four seconds while open. The latest 400 shared posts are visible. Photos have a shared storage cap. All squad members can see goals, routines and shared posts.

The first challenge spans January through June 2027. Habits continue after June. Step entry is manual. Push alerts, automatic health imports, password recovery and account removal remain future work.
