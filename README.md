# Lock In 2027

Run Node 24, npm ci and npm run dev. For production use npm run build then npm start. The server listens on PORT (default 3000). SQLite initializes in DATA_DIR (default data). Keep one service instance and a persistent disk, including photos. Use SQLite-aware backups. Demo data lives in browser memory and resets on reload.

## Deploy and invite

[Deploy on Render](https://render.com/deploy?repo=https://github.com/tokiisoloss/2027LockIN) with the included Blueprint. Authorize the repository and review the paid Starter service and 1 GB disk before confirming. Supply a long random SQUAD_SETUP_CODE in the host's environment settings. Keep it private. The service needs a disk mounted at /var/data and SECURE_COOKIE=1 over HTTPS. For local-only testing with no code configured leave the signup code blank to start a squad.

1. Open the HTTPS URL. Select Demo · Sign up. Create the first account using the setup code.
2. Open Profile and privately share the squad invite code and the same URL with three friends. They use the invite code in place of the setup code. Sign in again from Profile. Use a password manager as email recovery is pending.
3. On iPhone use Safari → Share → Add to Home Screen. On Android use Chrome → Install app or Add to Home screen.
4. Test a gym check-in, meal photo and chat message between phones. Reload and verify each account retains its own progress.

## Daily use

Tap a habit name for numeric totals and editing, or tick its box to complete. Manage schedule also lists habits on rest days. Edit changes take effect today. Daily boundaries follow signup timezone. The timer credits time on finish to the original Deep work habit scheduled in minutes. Streaks skip rest days. The bell lists yesterday's misses and recent events. The app refreshes every four seconds while open. The latest 400 shared posts are visible. Photos have a shared storage cap. All squad members can see goals, routines and shared posts.

The first challenge spans January through June 2027. Habits continue after June. Step entry is manual. Push alerts, automatic health imports, password recovery and account removal remain future work.
