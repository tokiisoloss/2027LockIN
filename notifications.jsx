import React, { useCallback, useEffect, useState } from "react";

export const ios = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const standalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;
const supported = () =>
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window &&
  window.isSecureContext !== false;

function keyBytes(key) {
  const padding = "=".repeat((4 - (key.length % 4)) % 4);
  const raw = atob((key + padding).replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return navigator.serviceWorker.ready;
}

// Best effort: stop this browser from receiving alerts and forget its endpoint.
export async function disablePushDevice(request) {
  try {
    if (!("serviceWorker" in navigator)) return;
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await request({ action: "push-unsubscribe", endpoint: sub.endpoint }).catch(
      () => {},
    );
    await sub.unsubscribe().catch(() => {});
  } catch {}
}

export function PushSettings({ push, preview, request }) {
  const [subscribed, setSubscribed] = useState(null);
  const [permission, setPermission] = useState(() =>
    supported() ? Notification.permission : "unsupported",
  );
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [failed, setFailed] = useState("");

  const refresh = useCallback(async () => {
    if (!supported()) {
      setPermission("unsupported");
      setSubscribed(false);
      return;
    }
    setPermission(Notification.permission);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      setSubscribed(Boolean(sub));
    } catch {
      setSubscribed(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh, push?.key]);

  async function enable() {
    if (busy) return;
    setNote("");
    setFailed("");
    setBusy("enable");
    try {
      if (!push?.key)
        throw Error("Notifications are not configured on the server yet");
      // Ask first, inside the tap: iOS drops the gesture after other awaits.
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === "denied")
        throw Error(
          "Notifications are blocked. Allow them for this site in your browser settings, then try again.",
        );
      if (result !== "granted") return;
      const reg = await registration();
      let sub = await reg.pushManager.getSubscription();
      if (!sub)
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes(push.key),
        });
      await request({ action: "push-subscribe", subscription: sub.toJSON() });
      setSubscribed(true);
      setNote("Notifications are on for this device.");
    } catch (e) {
      setFailed(e?.message || "Could not turn on notifications. Try again.");
    } finally {
      setBusy("");
    }
  }

  async function disable() {
    if (busy) return;
    setNote("");
    setFailed("");
    setBusy("disable");
    try {
      await disablePushDevice(request);
      setSubscribed(false);
      setNote("Notifications are off for this device.");
    } catch (e) {
      setFailed(e?.message || "Could not turn off notifications. Try again.");
    } finally {
      setBusy("");
    }
  }

  async function test() {
    if (busy) return;
    setNote("");
    setFailed("");
    setBusy("test");
    try {
      const result = await request({ action: "push-test" });
      const sent = result?.pushResult?.sent || 0;
      if (!sent)
        throw Error(
          "The test could not be delivered. Turn notifications off and on, then try again.",
        );
      setNote("Test notification sent.");
    } catch (e) {
      setFailed(e?.message || "Could not send a test notification.");
    } finally {
      setBusy("");
    }
  }

  async function timedTest() {
    if (busy) return;
    setNote("");
    setFailed("");
    setBusy("timed");
    try {
      const result = await request({ action: "push-burst" });
      const { count = 20, gap = 14 } = result?.burst || {};
      setNote(
        `Timed test started: ${count} alerts, ${gap} seconds apart. Lock your phone to watch them arrive.`,
      );
    } catch (e) {
      setFailed(e?.message || "Could not start the timed test.");
    } finally {
      setBusy("");
    }
  }

  const installed = standalone();
  let content;
  let action = null;
  if (preview) {
    content = <p>Sign in to turn on push notifications for your squad.</p>;
  } else if (!supported()) {
    content = <p>This browser doesn’t support push notifications.</p>;
  } else if (ios() && !installed) {
    content = (
      <p>
        On iPhone and iPad, add Lock In to your Home Screen first, then enable
        notifications from the installed app.
      </p>
    );
  } else if (!push?.key) {
    content = <p>Notifications aren’t configured on the server yet.</p>;
  } else if (permission === "denied") {
    content = (
      <p>
        Notifications are blocked. Allow them for this site in your browser
        settings, then try again.
      </p>
    );
  } else if (subscribed === null) {
    content = <p>Checking this device…</p>;
  } else if (subscribed) {
    content = (
      <p>
        On for this device. Alerts arrive for posts, replies, nudges, messages,
        and typing from friends.
      </p>
    );
    action = (
      <div className="line push-actions">
        <button type="button" className="link" disabled={!!busy} onClick={test}>
          {busy === "test" ? "Sending…" : "Send test"}
        </button>
        <button
          type="button"
          className="link"
          disabled={!!busy}
          onClick={timedTest}
          title="Send 20 test alerts, 14 seconds apart"
        >
          {busy === "timed" ? "Starting…" : "Timed test (20)"}
        </button>
        <button
          type="button"
          className="link"
          disabled={!!busy}
          onClick={disable}
        >
          {busy === "disable" ? "Turning off…" : "Turn off"}
        </button>
      </div>
    );
  } else {
    content = (
      <p>
        Get an alert on this device for posts, replies, nudges, messages, and
        typing from friends.
      </p>
    );
    action = (
      <button
        type="button"
        className="primary"
        disabled={!!busy}
        onClick={enable}
      >
        {busy === "enable" ? "Enabling…" : "Enable notifications"}
      </button>
    );
  }

  return (
    <div className="push">
      <div className="line">
        <h2>Notifications</h2>
        {subscribed && permission === "granted" && (
          <span className="push-badge">On</span>
        )}
      </div>
      {content}
      {!preview && (
        <p className="push-note">
          iPhone and iPad: Safari → Share → Add to Home Screen, open Lock In
          from that icon, then Enable notifications and Send test. Android:
          Chrome → Install app, then do the same. Lock the phone and send a
          message from another account to confirm the alert.
        </p>
      )}
      {action}
      {note && <p className="push-note">{note}</p>}
      {failed && <p className="push-error">{failed}</p>}
    </div>
  );
}
