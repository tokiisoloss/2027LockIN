// Generates the web-push VAPID keypair used to sign notification delivery.
// Local development: writes .env.local. For Vercel, copy the two values into
// the project's Environment Variables (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY).
import { generateVAPIDKeys } from "web-push";
import { existsSync, writeFileSync } from "node:fs";

const file = process.env.VAPID_ENV_FILE || ".env.local";
if (existsSync(file) && !process.argv.includes("--force")) {
  console.log(file + " already exists; pass --force to replace it");
  process.exit(0);
}
const { publicKey, privateKey } = generateVAPIDKeys();
writeFileSync(
  file,
  [
    "VAPID_PUBLIC_KEY=" + publicKey,
    "VAPID_PRIVATE_KEY=" + privateKey,
    "VAPID_SUBJECT=https://2027-lock-in.vercel.app",
    "",
  ].join("\n"),
);
console.log("Wrote VAPID keys to " + file);
