import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Reminder } from "@/types";

export type NotifySettings = {
  /** Antelación por defecto de los avisos (minutos; 0 = al empezar) */
  lead: number;
  sound: boolean;
  vibrate: boolean;
};

export type Settings = {
  use24: boolean;
  compact: boolean;
  favorites: string[];
  reminders: Reminder[];
  recent: string[];
  onlyFavorites: boolean;
  notify: NotifySettings;
};

export const DEFAULT_NOTIFY: NotifySettings = { lead: 0, sound: true, vibrate: true };

const DEFAULTS: Settings = {
  use24: true,
  compact: false,
  favorites: ["la1", "antena3", "telecinco", "cero", "tdp"],
  reminders: [],
  recent: [],
  onlyFavorites: false,
  notify: DEFAULT_NOTIFY,
};

const KEY = "guia-tv-ios-settings";

type LegacyReminder = Partial<Reminder> & { day?: number; start?: number };

function migrateReminders(list: unknown): Reminder[] {
  if (!Array.isArray(list)) return [];
  const out: Reminder[] = [];
  const stale = Date.now() - 6 * 3600000;
  for (const r of list as LegacyReminder[]) {
    if (!r || !r.programId) continue;
    let rem: Reminder | null = null;
    if (typeof r.at === "number") {
      rem = {
        programId: r.programId,
        channelId: r.channelId ?? "",
        channelName: r.channelName ?? r.channelId ?? "",
        title: r.title ?? "Programa",
        at: r.at,
        end: r.end ?? r.at + 3600000,
        lead: r.lead ?? 0,
        fired: r.fired,
        missed: r.missed,
      };
    } else if (typeof r.start === "number" && typeof r.day === "number") {
      // formato antiguo (día relativo + minutos): se convierte a marca temporal
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() + r.day);
      d.setMinutes(r.start);
      rem = {
        programId: r.programId,
        channelId: r.channelId ?? "",
        channelName: r.channelId ?? "",
        title: r.title ?? "Programa",
        at: d.getTime(),
        end: d.getTime() + 3600000,
        lead: 0,
      };
    }
    if (rem && rem.end > stale) out.push(rem);
  }
  return out;
}

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const p = JSON.parse(raw) as Partial<Settings>;
    return {
      ...DEFAULTS,
      ...p,
      notify: { ...DEFAULT_NOTIFY, ...(p.notify ?? {}) },
      reminders: migrateReminders(p.reminders),
    };
  } catch {
    return DEFAULTS;
  }
}

type Store = {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  updateNotify: (patch: Partial<NotifySettings>) => void;
  toggleFavorite: (id: string) => void;
  toggleReminder: (r: Reminder) => void;
  updateReminder: (programId: string, patch: Partial<Reminder>) => void;
  removeReminder: (programId: string) => void;
  hasReminder: (programId: string) => boolean;
  getReminder: (programId: string) => Reminder | undefined;
  addRecent: (q: string) => void;
};

const StoreCtx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => load());

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      /* ignore */
    }
  }, [settings]);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
  }, []);

  const updateNotify = useCallback((patch: Partial<NotifySettings>) => {
    setSettings((s) => ({ ...s, notify: { ...s.notify, ...patch } }));
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    setSettings((s) => ({
      ...s,
      favorites: s.favorites.includes(id) ? s.favorites.filter((f) => f !== id) : [...s.favorites, id],
    }));
  }, []);

  const toggleReminder = useCallback((r: Reminder) => {
    setSettings((s) => ({
      ...s,
      reminders: s.reminders.some((x) => x.programId === r.programId)
        ? s.reminders.filter((x) => x.programId !== r.programId)
        : [...s.reminders, r].sort((a, b) => a.at - b.at),
    }));
  }, []);

  const updateReminder = useCallback((programId: string, patch: Partial<Reminder>) => {
    setSettings((s) => ({
      ...s,
      reminders: s.reminders.map((x) => (x.programId === programId ? { ...x, ...patch } : x)),
    }));
  }, []);

  const removeReminder = useCallback((programId: string) => {
    setSettings((s) => ({ ...s, reminders: s.reminders.filter((x) => x.programId !== programId) }));
  }, []);

  const hasReminder = useCallback(
    (programId: string) => settings.reminders.some((x) => x.programId === programId),
    [settings.reminders],
  );

  const getReminder = useCallback(
    (programId: string) => settings.reminders.find((x) => x.programId === programId),
    [settings.reminders],
  );

  const addRecent = useCallback((q: string) => {
    const t = q.trim();
    if (!t) return;
    setSettings((s) => ({ ...s, recent: [t, ...s.recent.filter((x) => x !== t)].slice(0, 8) }));
  }, []);

  const value = useMemo(
    () => ({
      settings,
      update,
      updateNotify,
      toggleFavorite,
      toggleReminder,
      updateReminder,
      removeReminder,
      hasReminder,
      getReminder,
      addRecent,
    }),
    [settings, update, updateNotify, toggleFavorite, toggleReminder, updateReminder, removeReminder, hasReminder, getReminder, addRecent],
  );

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("useStore fuera del provider");
  return ctx;
}
