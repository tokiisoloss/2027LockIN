self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Lock In", {
      body: data.body || "",
      icon:
        typeof data.icon === "string" && data.icon.startsWith("/api/avatar/")
          ? data.icon
          : "/icon.png",
      badge: "/small.png",
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      data: { tab: data.tab || "Today", chat: data.chat || "" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const tab = event.notification.data?.tab || "Today";
  const chat = event.notification.data?.chat || "";
  const target = new URL(
    "/?tab=" +
      encodeURIComponent(tab) +
      (chat ? "&chat=" + encodeURIComponent(chat) : ""),
    self.location.origin,
  ).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin) {
          await client.focus();
          client.postMessage({ type: "open-tab", tab, chat });
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
