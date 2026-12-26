import { setVapidDetails, sendNotification } from "web-push";

export const vapidPublicKey = process.env.VAPID_PUBLIC_KEY || "";
const privateKey = process.env.VAPID_PRIVATE_KEY || "";
const subject = process.env.VAPID_SUBJECT || "https://2027-lock-in.vercel.app";
export const pushConfigured = Boolean(vapidPublicKey && privateKey);
if (pushConfigured) setVapidDetails(subject, vapidPublicKey, privateKey);

const pushHosts = new Set([
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
  "wns.windows.com",
]);
export function isPushEndpoint(endpoint) {
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      (pushHosts.has(url.hostname) ||
        url.hostname.endsWith(".push.apple.com") ||
        url.hostname.endsWith(".notify.windows.com"))
    );
  } catch {
    return false;
  }
}

// Sends each job ({ rows, payload }) to its stored subscriptions. Each
// delivery is isolated so one stale endpoint never blocks the rest.
export async function deliverPush(jobs) {
  const dead = [];
  let sent = 0,
    failed = 0;
  if (!pushConfigured) return { sent, failed, dead };
  await Promise.all(
    jobs.flatMap(({ rows, payload }) =>
      rows.map(async (row) => {
        try {
          if (!isPushEndpoint(row.endpoint)) {
            failed++;
            dead.push(row.endpoint);
            return;
          }
          await sendNotification(
            {
              endpoint: row.endpoint,
              keys: { p256dh: row.p256dh, auth: row.auth },
            },
            JSON.stringify(payload),
            { TTL: 3600, urgency: "normal" },
          );
          sent++;
        } catch (error) {
          failed++;
          // The browser dropped this subscription; stop storing it.
          if (error?.statusCode === 404 || error?.statusCode === 410)
            dead.push(row.endpoint);
        }
      }),
    ),
  );
  return { sent, failed, dead };
}
