# Lock In 2027

Shared habit and accountability app for one community. A private signup code controls enrollment in the shared group. Members track daily habits, training, and meals, post in topic feeds, and talk in Everyone chat, DMs, and friend groups.

Live site: https://2027-lock-in.vercel.app

Run Node 24, `npm ci`, then `npm run build` and `npm start`. The server listens on PORT (default 3000). Local development defaults to SQLite under DATA_DIR (default `data`). Hosted accounts use Supabase Postgres. Signed-out hosted users see demo data; demo edits stay in memory until reload.

## Vercel and Supabase

1. Deploy the Vercel project `2027-lock-in`. Keep production deploys on that project.
2. Connect Supabase so Production has `POSTGRES_URL` or `DATABASE_URL` (transaction pooler, URL-encoded password). Keep these settings server-only. Never use a `VITE_` prefix for secrets.
3. Redeploy after connecting. The first API request creates a private `lockin` schema and tables. Combined photos are capped at 300 MB.
4. Open `/api/state` in a signed-out browser. A successful connection returns `null`. A setup message means the Vercel environment variables are missing.

If certificate verification fails, download the Supabase SSL certificate and set `DATABASE_CA_CERT` on Vercel Production, then redeploy.

Optional server-only variables:

- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, optional `VAPID_SUBJECT`
- `CRON_SECRET` for the daily reminder
- `POST_AS_USER_ID` and `DELEGATED_ACCOUNT_IDS` (comma-separated IDs for accounts you own and explicitly delegate)
- `DAMZ_CHAT_PASSWORD` for the optional delegated chat viewer
- `RESEND_API_KEY` and `RESET_FROM_EMAIL` so Forgot password can email a reset code

## Join, recover, and delete

1. Open the HTTPS URL. Create an account with a display name, email, and a password of 8 to 256 characters. On the hosted app, enter the private code set as `SQUAD_SETUP_CODE` in Production. Existing accounts can sign in as usual.
2. Forgot password sends a reset code when Resend is configured. Locally, the recover screen shows the code. An explicitly configured operator can issue a code for an explicitly delegated account. Enter email, code, and a new password.
3. Profile → Delete account removes the login, sessions, habits, posts, friendships, and private chat membership after the password and typing DELETE.
4. `/api/auth` is limited to 25 requests a minute. `/api/save` is limited to 180 requests a minute.

## Daily use

Today is the home screen. Default habits are Gym session, Deep work, Stick to diet, Water, Daily steps, Cardio, Read, and Sleep. Members can add, edit, schedule, and archive habits. Use Log yesterday for unfinished habits until 10:00 in the signup timezone. Numeric habits use steppers. Daily steps stay manual; Import steps under Progress accepts lines of `date, steps` for optional health or phone exports.

The first challenge window is 1 January through 30 June 2027. Habits continue after that.

Squad lists completion, the weekly training board, and recent posts. Training logs workouts. Meals has a private calorie log and public meal snaps. Dilemmas and Weekly review are shared feeds.

## Chat and friends

Chat holds Everyone, DMs, and groups. Search matches a name or chat. Friends can request, accept, decline, and remove. Groups can be renamed or left. Threads load the latest messages first, with Load earlier messages for older history. Unread counts appear on each chat. The client polls every 4 seconds, or every 1.5 seconds while a thread is open.

## Journal

Find Journal under More on mobile. Entries are timestamped when saved and the date picker uses the account’s timezone. Record a voice memo on a supported browser with microphone permission. Recordings have a 24 MiB file size limit. You can save the recording by itself or add text. Private entries and voice memos are visible only to the author. Shared entries and their recordings appear in Squad journal.

## Private trackers

On phones, open More, then Body composition or Finance. Body composition records one measurement per date, with weight in kilograms and optional body fat percentage and waist in centimetres. Estimated lean mass uses the body fat percentage you enter.

Finance uses manual entries. Set a spending budget and savings balance for the selected month and currency, then add income or expenses. The budget remaining is the spending budget minus expenses. Each currency has separate totals. Both trackers are visible only to the signed-in account holder in the app.

## Notifications

Members opt in per device from the bell → Activity. Alerts cover squad posts, replies, nudges, friend requests, DMs, group messages, and typing. Everyone typing alerts go to friends only, with a 3-minute cooldown. Person alerts show the member’s name.

On iPhone and iPad, add Lock In to the Home Screen, open the installed app, then Enable notifications and Send test. On Android, install the app or use Chrome, then do the same.

Push uses VAPID keys. Generate a pair with `node scripts/generate-vapid.mjs --force`. A daily cron at 20:00 UTC reminds members who still have open habits.

## Privacy

Calorie logs stay on the signed-in account. Fitness can be hidden from the leaderboard. Other members only receive today and yesterday habit logs. DM and group photos are limited to chat members. Viewing another account’s chats is read-only.

Delegated controls are disabled until the operator and target accounts are configured by ID. Database setup upgrades a single existing squad in place and stops if separate squads are found.
