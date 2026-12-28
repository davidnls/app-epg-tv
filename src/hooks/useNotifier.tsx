import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/hooks/useStore";
import {
  buzz,
  chime,
  linkManifest,
  notifyInfo,
  primeAudio,
  registerSW,
  requestPermission,
  setAppBadge,
  showSystemNotification,
  type NotifyInfo,
} from "@/lib/notify";
import type { Reminder } from "@/types";

export type Toast = {
  id: string;
  title: string;
  body: string;
  reminder?: Reminder;
  kind: "soon" | "now" | "late" | "test";
};

type Ctx = {
  info: NotifyInfo;
  toasts: Toast[];
  pending: number;
  dismiss: (id: string) => void;
  openToast: (t: Toast) => void;
  /** Pide permiso (hay que llamarlo desde un toque del usuario) */
  enable: () => Promise<NotificationPermission | "unsupported">;
  /** Lanza un aviso de prueba pasados `delaySec` segundos */
  test: (delaySec?: number) => Promise<boolean>;
  refreshInfo: () => void;
};

const NotifierCtx = createContext<Ctx | null>(null);

export function NotifierProvider({
  children,
  onOpen,
}: {
  children: React.ReactNode;
  onOpen: (r: Reminder) => void;
}) {
  const { settings, updateReminder, removeReminder } = useStore();
  const [info, setInfo] = useState<NotifyInfo>(() => notifyInfo());
  const [toasts, setToasts] = useState<Toast[]>([]);

  const remRef = useRef(settings.reminders);
  remRef.current = settings.reminders;
  const notifyRef = useRef(settings.notify);
  notifyRef.current = settings.notify;
  const openRef = useRef(onOpen);
  openRef.current = onOpen;

  useEffect(() => {
    linkManifest();
    void registerSW();
  }, []);

  const refreshInfo = useCallback(() => setInfo(notifyInfo()), []);

  const dismiss = useCallback((id: string) => setToasts((l) => l.filter((t) => t.id !== id)), []);

  const pushToast = useCallback(
    (t: Toast) => {
      setToasts((l) => [t, ...l.filter((x) => x.id !== t.id)].slice(0, 3));
      setTimeout(() => dismiss(t.id), 15000);
    },
    [dismiss],
  );

  const alert = useCallback(() => {
    const n = notifyRef.current;
    if (n.sound) chime();
    if (n.vibrate) buzz();
  }, []);

  const fire = useCallback(
    async (r: Reminder, now: number) => {
      const upcoming = now < r.at;
      const min = Math.max(1, Math.round((r.at - now) / 60000));
      const ago = Math.round((now - r.at) / 60000);
      const title = upcoming ? `Empieza en ${min} min` : ago <= 0 ? "Empieza ahora" : `Empezó hace ${ago} min`;
      const body = `${r.title} · ${r.channelName}`;
      pushToast({
        id: r.programId,
        title,
        body,
        reminder: r,
        kind: upcoming ? "soon" : ago <= 1 ? "now" : "late",
      });
      alert();
      await showSystemNotification({
        title: `${upcoming ? "⏰" : "📺"} ${title}`,
        body,
        tag: r.programId,
        data: { programId: r.programId, channelId: r.channelId, at: r.at },
      });
    },
    [alert, pushToast],
  );

  /** Revisa todos los recordatorios pendientes */
  const check = useCallback(() => {
    const now = Date.now();
    for (const r of remRef.current) {
      if (now > r.end + 12 * 3600000) {
        removeReminder(r.programId);
        continue;
      }
      if (r.fired || now < r.at - r.lead * 60000) continue;
      // marca inmediata en la referencia para no disparar dos veces
      const missed = now >= r.end;
      remRef.current = remRef.current.map((x) =>
        x.programId === r.programId ? { ...x, fired: true, missed } : x,
      );
      updateReminder(r.programId, { fired: true, missed });
      if (!missed) void fire(r, now);
    }
  }, [fire, removeReminder, updateReminder]);

  useEffect(() => {
    check();
    const id = setInterval(check, 3000);
    const wake = () => {
      if (document.visibilityState === "visible") {
        check();
        setInfo(notifyInfo());
      }
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("pageshow", wake);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("pageshow", wake);
    };
  }, [check]);

  useEffect(() => {
    check();
  }, [settings.reminders, check]);

  const pending = useMemo(
    () => settings.reminders.filter((r) => !r.fired && r.end > Date.now()).length,
    [settings.reminders],
  );

  useEffect(() => {
    setAppBadge(pending);
  }, [pending]);

  /* tocar la notificación del sistema abre el programa */
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type !== "open-program") return;
      const r = remRef.current.find((x) => x.programId === e.data.programId);
      if (r) openRef.current(r);
    };
    navigator.serviceWorker.addEventListener("message", onMsg);
    return () => navigator.serviceWorker.removeEventListener("message", onMsg);
  }, []);

  const enable = useCallback(async () => {
    primeAudio();
    const p = await requestPermission();
    setInfo(notifyInfo());
    return p;
  }, []);

  const test = useCallback(
    (delaySec = 0) =>
      new Promise<boolean>((resolve) => {
        primeAudio();
        setTimeout(async () => {
          const body = "Así te avisaremos cuando empiece el programa que marques.";
          pushToast({ id: `test-${Date.now()}`, title: "Prueba de aviso", body, kind: "test" });
          alert();
          const ok = await showSystemNotification({
            title: "📺 Guía TV · prueba de aviso",
            body,
            tag: "test",
          });
          resolve(ok);
        }, delaySec * 1000);
      }),
    [alert, pushToast],
  );

  const openToast = useCallback(
    (t: Toast) => {
      dismiss(t.id);
      if (t.reminder) openRef.current(t.reminder);
    },
    [dismiss],
  );

  const value = useMemo<Ctx>(
    () => ({ info, toasts, pending, dismiss, openToast, enable, test, refreshInfo }),
    [info, toasts, pending, dismiss, openToast, enable, test, refreshInfo],
  );

  return <NotifierCtx.Provider value={value}>{children}</NotifierCtx.Provider>;
}

export function useNotifier() {
  const ctx = useContext(NotifierCtx);
  if (!ctx) throw new Error("useNotifier fuera del provider");
  return ctx;
}
