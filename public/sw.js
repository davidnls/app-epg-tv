/* Service worker de Guía TV: solo gestiona notificaciones (no cachea nada,
   así nunca sirve una versión vieja de la app). */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of all) {
        if ("focus" in client) {
          await client.focus();
          client.postMessage({ type: "open-program", ...data });
          return;
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(self.registration.scope + "?open=" + encodeURIComponent(data.programId || ""));
      }
    })(),
  );
});

/* Preparado para el futuro: si algún día hay un servidor Web Push */
self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch (e) {
    d = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(d.title || "Guía TV", {
      body: d.body || "",
      icon: "icon-192.png",
      badge: "icon-192.png",
      tag: d.tag,
      data: d,
    }),
  );
});
