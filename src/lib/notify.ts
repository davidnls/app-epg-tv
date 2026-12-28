/* ==================================================================== *
 *  Avisos locales: Notification API + Service Worker + sonido/vibración
 *
 *  Límite técnico (importante): una web sin servidor push solo puede lanzar
 *  la notificación mientras la app está abierta o recién pasada a segundo
 *  plano. Para el aviso «con la app cerrada» se ofrece la exportación a
 *  Calendario (.ics), que sí lo gestiona iOS por sí solo.
 * ==================================================================== */

export type NotifyInfo = {
  api: boolean;
  permission: NotificationPermission | "unsupported";
  ios: boolean;
  standalone: boolean;
  secure: boolean;
  sw: boolean;
};

export function notifyInfo(): NotifyInfo {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const ios =
    /iPad|iPhone|iPod/.test(ua) ||
    (typeof navigator !== "undefined" && navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone =
    typeof window !== "undefined" &&
    ((navigator as unknown as { standalone?: boolean }).standalone === true ||
      window.matchMedia?.("(display-mode: standalone)").matches === true);
  const api = typeof Notification !== "undefined";
  return {
    api,
    permission: api ? Notification.permission : "unsupported",
    ios,
    standalone,
    secure: typeof window !== "undefined" && window.isSecureContext,
    sw: typeof navigator !== "undefined" && "serviceWorker" in navigator,
  };
}

const BASE = import.meta.env.BASE_URL || "/";

export async function registerSW(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator) || !window.isSecureContext) return null;
  try {
    return await navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE });
  } catch {
    return null;
  }
}

/** Enlaza el manifest (necesario para instalar la app en la pantalla de inicio) */
export function linkManifest() {
  if (typeof document === "undefined" || document.querySelector('link[rel="manifest"]')) return;
  const l = document.createElement("link");
  l.rel = "manifest";
  l.href = `${BASE}manifest.webmanifest`;
  document.head.appendChild(l);
}

export async function requestPermission(): Promise<NotificationPermission | "unsupported"> {
  if (typeof Notification === "undefined") return "unsupported";
  try {
    const r = Notification.requestPermission();
    // Safari antiguo usa callback; el moderno devuelve promesa
    return (await r) ?? Notification.permission;
  } catch {
    return Notification.permission;
  }
}

export type LocalNotification = {
  title: string;
  body: string;
  tag: string;
  data?: Record<string, unknown>;
};

/** Lanza una notificación del sistema. Devuelve false si no se pudo */
export async function showSystemNotification(n: LocalNotification): Promise<boolean> {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
  const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body: n.body,
    tag: n.tag,
    icon: `${BASE}icon-192.png`,
    badge: `${BASE}icon-192.png`,
    data: n.data,
    renotify: true,
    vibrate: [200, 100, 200],
  };
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.(BASE);
    if (reg && "showNotification" in reg) {
      await reg.showNotification(n.title, options);
      return true;
    }
  } catch {
    /* se intenta el método clásico */
  }
  try {
    const note = new Notification(n.title, options);
    note.onclick = () => {
      window.focus();
      note.close();
    };
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------ sonido ------------------------------ */

let audio: AudioContext | null = null;

/** Debe llamarse desde un gesto del usuario (iOS bloquea el audio hasta entonces) */
export function primeAudio() {
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    audio ||= new Ctor();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    /* noop */
  }
}

export function chime() {
  try {
    if (!audio) return;
    const now = audio.currentTime;
    [880, 1175, 1568].forEach((f, i) => {
      const o = audio!.createOscillator();
      const g = audio!.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, now + i * 0.16);
      g.gain.exponentialRampToValueAtTime(0.28, now + i * 0.16 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.34);
      o.connect(g).connect(audio!.destination);
      o.start(now + i * 0.16);
      o.stop(now + i * 0.16 + 0.36);
    });
  } catch {
    /* noop */
  }
}

export function buzz() {
  try {
    navigator.vibrate?.([220, 90, 220]);
  } catch {
    /* noop */
  }
}

export function setAppBadge(n: number) {
  const nav = navigator as unknown as {
    setAppBadge?: (n: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (n > 0) void nav.setAppBadge?.(n);
    else void nav.clearAppBadge?.();
  } catch {
    /* noop */
  }
}
