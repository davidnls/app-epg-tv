import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { CHANNELS as DEMO_CHANNELS } from "@/data/channels";
import { getSchedule as demoSchedule, primeTimePicks as demoPrime } from "@/data/epg";
import {
  EpgError,
  defaultWindow,
  downloadEpg,
  errorHint,
  groupSlotsByDay,
  idb,
  probeUrl,
  readLocalFile,
  slotsToPrograms,
  toChannels,
  type CachedState,
  type DownloadResult,
  type EpgErrorKind,
  type FetchProgress,
  type LiveSlot,
  type ProbeResult,
} from "@/data/live";
import { nameFromUrl } from "@/data/presets";
import { dayKeyFromOffset, offsetOf, programStartAt } from "@/lib/time";
import type { Channel, Program } from "@/types";

/* ------------------------------ tipos ------------------------------ */

export type EpgSource = {
  id: string;
  name: string;
  url: string;
  kind: "url" | "file";
  enabled: boolean;
  addedAt: number;
};

export type SourceStatus = {
  state: "idle" | "busy" | "ok" | "error";
  phase?: string;
  ratio?: number;
  bytes?: number;
  total?: number;
  note?: string;
  error?: string;
  errorKind?: EpgErrorKind;
  hint?: string;
  attempts?: string[];
  at?: number;
};

export type EpgPrefs = {
  sources: EpgSource[];
  proxy: string;
  autoUpdate: boolean;
};

export type LogLine = { t: number; msg: string; kind: "info" | "ok" | "err" };

export type AggregateProgress = {
  active: boolean;
  phase: string;
  ratio: number;
  bytes?: number;
  total?: number;
  note?: string;
  sourceName?: string;
};

const KEY = "guia-tv-epg-v2";
const OLD_KEY = "guia-tv-epg-config";
const DEAD_PROXIES = /allorigins|corsproxy\.io|codetabs|thingproxy|yacdn|cors\.lol|corsproxy\.org/i;
const hasIDB = typeof indexedDB !== "undefined";

const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

function loadPrefs(): EpgPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<EpgPrefs>;
      const proxy = DEAD_PROXIES.test(p.proxy || "") ? "" : p.proxy || "";
      return { sources: p.sources ?? [], proxy, autoUpdate: p.autoUpdate ?? true };
    }
    const old = localStorage.getItem(OLD_KEY);
    if (old) {
      // migración desde la versión de una sola fuente
      const o = JSON.parse(old) as { url?: string; proxy?: string; autoUpdate?: boolean };
      const sources: EpgSource[] = o.url
        ? [{ id: uid(), name: nameFromUrl(o.url), url: o.url, kind: "url", enabled: true, addedAt: Date.now() }]
        : [];
      return {
        sources,
        proxy: DEAD_PROXIES.test(o.proxy || "") ? "" : o.proxy || "",
        autoUpdate: o.autoUpdate ?? true,
      };
    }
  } catch {
    /* noop */
  }
  return { sources: [], proxy: "", autoUpdate: true };
}

/* ----------------------------- contexto ----------------------------- */

type Ctx = {
  /* datos para pintar */
  live: boolean;
  ready: boolean;
  channels: Channel[];
  channelById: (id: string) => Channel | undefined;
  groups: string[];
  schedule: (channel: Channel, day: number) => Program[];
  allPrograms: (day: number) => Program[];
  prime: (day: number) => Program[];
  hasDay: (day: number) => boolean;
  findProgram: (r: { channelId: string; at: number; programId: string }) => Program | undefined;
  dataVersion: number;
  summary: { channelCount: number; lastUpdated: number | null; activeSources: number };
  /* fuentes */
  sources: EpgSource[];
  metas: Record<string, CachedState>;
  status: Record<string, SourceStatus>;
  proxy: string;
  autoUpdate: boolean;
  progress: AggregateProgress;
  log: LogLine[];
  setProxy: (v: string) => void;
  setAutoUpdate: (v: boolean) => void;
  addSource: (input: { name?: string; url: string }) => string;
  updateSource: (id: string, patch: Partial<Pick<EpgSource, "name" | "url" | "enabled">>) => void;
  removeSource: (id: string) => Promise<void>;
  refresh: (id?: string) => void;
  importFile: (file: File, targetId?: string) => void;
  probe: (url: string) => Promise<ProbeResult>;
  clearCache: () => Promise<void>;
  abort: () => void;
};

const EpgCtx = createContext<Ctx | null>(null);

export function EpgProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<EpgPrefs>(() => loadPrefs());
  const [metas, setMetas] = useState<Record<string, CachedState>>({});
  const [status, setStatus] = useState<Record<string, SourceStatus>>({});
  const [version, setVersion] = useState(0);
  const [ready, setReady] = useState(false);
  const [log, setLog] = useState<LogLine[]>([]);

  const prefsRef = useRef(prefs);
  const metasRef = useRef(metas);
  const statusRef = useRef(status);
  metasRef.current = metas;
  statusRef.current = status;

  const data = useRef<Record<string, Map<string, LiveSlot[]>>>({});
  const conv = useRef<Map<string, Record<string, Program[]>>>(new Map());
  const ctrl = useRef<AbortController | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const cancelled = useRef(false);
  const lastEmit = useRef<Record<string, number>>({});

  const bump = useCallback(() => {
    conv.current.clear();
    setVersion((v) => v + 1);
  }, []);

  const addLog = useCallback((msg: string, kind: LogLine["kind"] = "info") => {
    setLog((l) => [{ t: Date.now(), msg, kind }, ...l].slice(0, 60));
  }, []);

  const mutatePrefs = useCallback((fn: (p: EpgPrefs) => EpgPrefs) => {
    const next = fn(prefsRef.current);
    prefsRef.current = next;
    setPrefs(next);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch {
      /* noop */
    }
  }, [prefs]);

  const patchStatus = useCallback((id: string, patch: Partial<SourceStatus>, throttle = false) => {
    if (throttle) {
      const now = performance.now();
      if (now - (lastEmit.current[id] ?? 0) < 140) return;
      lastEmit.current[id] = now;
    }
    setStatus((s) => ({ ...s, [id]: { ...s[id], state: s[id]?.state ?? "idle", ...patch } }));
  }, []);

  /* -------------------- carga inicial desde IndexedDB -------------------- */
  useEffect(() => {
    if (!hasIDB) {
      setReady(true);
      return;
    }
    (async () => {
      try {
        const { metas: ms, days } = await idb.loadAll();
        const valid = new Set(prefsRef.current.sources.map((s) => s.id));
        const mm: Record<string, CachedState> = {};
        const st: Record<string, SourceStatus> = {};
        for (const m of ms) {
          if (!valid.has(m.sourceId)) {
            idb.removeSource(m.sourceId).catch(() => undefined);
            continue;
          }
          mm[m.sourceId] = m;
          st[m.sourceId] = { state: "ok", at: m.fetchedAt };
        }
        for (const d of days) {
          if (!valid.has(d.sourceId)) continue;
          (data.current[d.sourceId] ||= new Map()).set(d.date, d.slots);
        }
        // las fuentes sin caché pero habilitadas se quedan «idle»
        setMetas(mm);
        setStatus((s) => ({ ...st, ...s }));
        const n = Object.keys(mm).length;
        if (n) addLog(`Caché cargada · ${n} fuente${n > 1 ? "s" : ""}`, "ok");
        bump();
      } catch (e) {
        addLog(`Caché no disponible: ${(e as Error).message}`, "err");
      } finally {
        setReady(true);
      }
    })();
  }, [addLog, bump]);

  /* ----------------------------- trabajos ----------------------------- */

  const runJob = useCallback(
    (
      id: string,
      loader: (onP: (p: FetchProgress) => void, signal: AbortSignal) => Promise<DownloadResult>,
    ) => {
      patchStatus(id, {
        state: "busy",
        phase: "en cola",
        ratio: 0,
        bytes: undefined,
        total: undefined,
        note: undefined,
        error: undefined,
        errorKind: undefined,
        hint: undefined,
        attempts: undefined,
      });
      queue.current = queue.current.then(async () => {
        const src = prefsRef.current.sources.find((s) => s.id === id);
        if (!src || cancelled.current) {
          patchStatus(id, { state: metasRef.current[id] ? "ok" : "idle", phase: undefined });
          return;
        }
        const ac = new AbortController();
        ctrl.current = ac;
        addLog(`Actualizando «${src.name}»…`);
        try {
          const r = await loader(
            (p) =>
              patchStatus(
                id,
                { state: "busy", phase: p.phase, ratio: p.ratio ?? 0, bytes: p.bytes, total: p.total, note: p.note },
                p.phase === "descarga",
              ),
            ac.signal,
          );
          patchStatus(id, { phase: "guardado", ratio: 1, note: "Guardando en el dispositivo…" });

          const withData = new Set(r.slots.map((s) => s.ch));
          const channels = r.channels.filter((c) => withData.has(c.id));
          if (!channels.length || !r.slots.length) throw new EpgError("empty", "Sin canales con programación");

          const all = groupSlotsByDay(r.slots);
          const lo = dayKeyFromOffset(0);
          const hi = dayKeyFromOffset(6);
          const dayMap = new Map([...all].filter(([d]) => d >= lo && d <= hi));
          const state: CachedState = {
            sourceId: id,
            url: src.url,
            fetchedAt: Date.now(),
            bytes: r.bytes,
            gzipped: r.gzipped,
            via: r.via,
            channelCount: channels.length,
            slotCount: r.slots.length,
            totalSeen: r.seen,
            dates: [...dayMap.keys()].sort(),
            channels,
          };

          if (hasIDB) {
            try {
              await idb.saveSource(
                state,
                [...dayMap].map(([date, slots]) => ({ key: `${id}|${date}`, sourceId: id, date, slots })),
              );
            } catch (e) {
              addLog(`No se pudo guardar en el dispositivo (${(e as Error).message}); se usa solo en memoria`, "err");
            }
          }
          data.current[id] = dayMap;
          setMetas((m) => ({ ...m, [id]: state }));
          bump();
          patchStatus(id, { state: "ok", phase: "listo", ratio: 1, note: undefined, at: Date.now() });
          addLog(
            `«${src.name}»: ${channels.length} canales · ${r.slots.length.toLocaleString("es-ES")} programas · ${(r.bytes / 1048576).toFixed(1)} MB${r.gzipped ? " gzip" : ""} (${r.via})`,
            "ok",
          );
        } catch (e) {
          const err =
            e instanceof EpgError ? e : new EpgError("network", (e as Error).message || "Error desconocido");
          if (err.kind === "abort") {
            patchStatus(id, { state: metasRef.current[id] ? "ok" : "idle", phase: undefined, note: "Cancelado" });
            addLog(`«${src.name}»: cancelado`);
          } else {
            patchStatus(id, {
              state: "error",
              phase: undefined,
              error: err.message,
              errorKind: err.kind,
              hint: err.hint || errorHint(err.kind),
              attempts: err.attempts,
              at: Date.now(),
            });
            addLog(`«${src.name}»: ${err.message}`, "err");
          }
        } finally {
          ctrl.current = null;
        }
      });
    },
    [addLog, bump, patchStatus],
  );

  const refresh = useCallback(
    (id?: string) => {
      cancelled.current = false;
      const targets = id
        ? prefsRef.current.sources.filter((s) => s.id === id)
        : prefsRef.current.sources.filter((s) => s.enabled);
      for (const s of targets) {
        if (statusRef.current[s.id]?.state === "busy") continue;
        if (s.kind === "file") {
          addLog(`«${s.name}» procede de un archivo: impórtalo de nuevo para actualizarlo`);
          continue;
        }
        runJob(s.id, (onP, signal) =>
          downloadEpg({ url: s.url, proxy: prefsRef.current.proxy, win: defaultWindow(), signal, onProgress: onP }),
        );
      }
    },
    [addLog, runJob],
  );

  const importFile = useCallback(
    (file: File, targetId?: string) => {
      cancelled.current = false;
      let id = targetId;
      if (!id) {
        id = uid();
        const src: EpgSource = {
          id,
          name: file.name.replace(/\.(xml|gz|zip)+$/gi, "") || "Archivo",
          url: "",
          kind: "file",
          enabled: true,
          addedAt: Date.now(),
        };
        mutatePrefs((p) => ({ ...p, sources: [...p.sources, src] }));
      }
      addLog(`Leyendo archivo ${file.name} (${(file.size / 1048576).toFixed(2)} MB)`);
      runJob(id, (onP, signal) => readLocalFile(file, onP, signal, defaultWindow()));
    },
    [addLog, mutatePrefs, runJob],
  );

  const addSource = useCallback(
    (input: { name?: string; url: string }) => {
      const url = input.url.trim();
      const dup = prefsRef.current.sources.find((s) => s.kind === "url" && s.url === url);
      if (dup) return dup.id;
      const src: EpgSource = {
        id: uid(),
        name: input.name?.trim() || nameFromUrl(url),
        url,
        kind: "url",
        enabled: true,
        addedAt: Date.now(),
      };
      mutatePrefs((p) => ({ ...p, sources: [...p.sources, src] }));
      return src.id;
    },
    [mutatePrefs],
  );

  const updateSource = useCallback(
    (id: string, patch: Partial<Pick<EpgSource, "name" | "url" | "enabled">>) => {
      mutatePrefs((p) => ({
        ...p,
        sources: p.sources.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      }));
      bump();
    },
    [bump, mutatePrefs],
  );

  const removeSource = useCallback(
    async (id: string) => {
      const name = prefsRef.current.sources.find((s) => s.id === id)?.name ?? "fuente";
      if (statusRef.current[id]?.state === "busy") ctrl.current?.abort();
      mutatePrefs((p) => ({ ...p, sources: p.sources.filter((s) => s.id !== id) }));
      delete data.current[id];
      setMetas((m) => {
        const { [id]: _drop, ...rest } = m;
        void _drop;
        return rest;
      });
      setStatus((s) => {
        const { [id]: _drop, ...rest } = s;
        void _drop;
        return rest;
      });
      bump();
      if (hasIDB) await idb.removeSource(id).catch(() => undefined);
      addLog(`Fuente «${name}» eliminada`);
    },
    [addLog, bump, mutatePrefs],
  );

  const abort = useCallback(() => {
    cancelled.current = true;
    ctrl.current?.abort();
  }, []);

  const clearCache = useCallback(async () => {
    abort();
    if (hasIDB) await idb.clearAll().catch(() => undefined);
    data.current = {};
    setMetas({});
    setStatus({});
    bump();
    addLog("Caché borrada: se usa la parrilla de demostración hasta volver a descargar");
  }, [abort, addLog, bump]);

  const probe = useCallback((url: string) => probeUrl(url, prefsRef.current.proxy), []);

  const setProxy = useCallback((v: string) => mutatePrefs((p) => ({ ...p, proxy: v })), [mutatePrefs]);
  const setAutoUpdate = useCallback((v: boolean) => mutatePrefs((p) => ({ ...p, autoUpdate: v })), [mutatePrefs]);

  /* ---------------- actualización automática (cada día) ---------------- */
  useEffect(() => {
    if (!ready || !prefs.autoUpdate) return;
    const check = () => {
      for (const s of prefsRef.current.sources) {
        if (!s.enabled || s.kind !== "url") continue;
        const m = metasRef.current[s.id];
        if (!m) continue; // nunca descargada: solo a mano
        const st = statusRef.current[s.id];
        if (st?.state === "busy") continue;
        if (st?.state === "error" && Date.now() - (st.at ?? 0) < 30 * 60000) continue;
        const stale = Date.now() - m.fetchedAt > 12 * 3600000;
        const missingToday = !m.dates.includes(dayKeyFromOffset(0));
        if (stale || missingToday) refresh(s.id);
      }
    };
    check();
    const id = setInterval(check, 15 * 60000);
    const onVis = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [ready, prefs.autoUpdate, refresh]);

  /* ----------------------- vista fusionada de fuentes ----------------------- */

  const merged = useMemo(() => {
    const map = new Map<string, Channel>();
    const list: Channel[] = [];
    const active: string[] = [];
    for (const s of prefs.sources) {
      if (!s.enabled) continue;
      const m = metas[s.id];
      if (!m) continue;
      active.push(s.id);
      for (const c of toChannels(m.channels, list.length)) {
        const ex = map.get(c.id);
        if (ex) {
          if (!ex.icon && c.icon) ex.icon = c.icon;
          continue;
        }
        map.set(c.id, c);
        list.push(c);
      }
    }
    return { list, map, active, ids: new Set(map.keys()) };
  }, [prefs.sources, metas]);

  const live = merged.list.length > 0;
  const channels = live ? merged.list : DEMO_CHANNELS;

  const index = useMemo(() => {
    if (live) return merged.map;
    return new Map(DEMO_CHANNELS.map((c) => [c.id, c]));
  }, [live, merged.map]);

  const programsForDay = useCallback(
    (day: number): Record<string, Program[]> => {
      const date = dayKeyFromOffset(day);
      const key = `${date}|${day}|${merged.active.join(",")}|${version}`;
      const hit = conv.current.get(key);
      if (hit) return hit;
      const out: Record<string, Program[]> = {};
      for (const sid of merged.active) {
        const slots = data.current[sid]?.get(date);
        if (!slots) continue;
        const built = slotsToPrograms(slots, date, day, merged.ids);
        for (const ch of Object.keys(built)) if (!(ch in out)) out[ch] = built[ch];
      }
      conv.current.set(key, out);
      return out;
    },
    [merged.active, merged.ids, version],
  );

  const schedule = useCallback(
    (channel: Channel, day: number): Program[] =>
      live ? (programsForDay(day)[channel.id] ?? []) : demoSchedule(channel, day),
    [live, programsForDay],
  );

  const allPrograms = useCallback(
    (day: number) =>
      live ? Object.values(programsForDay(day)).flat() : DEMO_CHANNELS.flatMap((c) => demoSchedule(c, day)),
    [live, programsForDay],
  );

  const prime = useCallback(
    (day: number) => {
      if (!live) return demoPrime(day);
      return Object.values(programsForDay(day))
        .flat()
        .filter((p) => p.start >= 1140 && p.start <= 1380 && p.duration >= 40)
        .sort((a, b) => b.duration - a.duration)
        .slice(0, 8)
        .sort((a, b) => a.start - b.start);
    },
    [live, programsForDay],
  );

  const hasDay = useCallback(
    (day: number) => {
      if (!live) return true;
      const date = dayKeyFromOffset(day);
      return merged.active.some((sid) => (data.current[sid]?.get(date)?.length ?? 0) > 0);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [live, merged.active, version],
  );

  const findProgram = useCallback(
    (r: { channelId: string; at: number; programId: string }) => {
      const ch = index.get(r.channelId);
      if (!ch) return undefined;
      const off = offsetOf(r.at);
      if (off < 0 || off > 6) return undefined;
      return schedule(ch, off).find((p) => p.id === r.programId || programStartAt(p) === r.at);
    },
    [index, schedule],
  );

  const groups = useMemo(() => [...new Set(channels.map((c) => c.group))], [channels]);

  const summary = useMemo(() => {
    const act = merged.active.map((sid) => metas[sid]).filter(Boolean);
    return {
      channelCount: live ? merged.list.length : DEMO_CHANNELS.length,
      lastUpdated: act.length ? Math.max(...act.map((m) => m.fetchedAt)) : null,
      activeSources: act.length,
    };
  }, [live, merged, metas]);

  const progress = useMemo<AggregateProgress>(() => {
    const busy = prefs.sources.find((s) => status[s.id]?.state === "busy");
    if (!busy) return { active: false, phase: "en espera", ratio: 0 };
    const st = status[busy.id]!;
    return {
      active: true,
      phase: st.phase ?? "trabajando",
      ratio: st.ratio ?? 0,
      bytes: st.bytes,
      total: st.total,
      note: st.note,
      sourceName: busy.name,
    };
  }, [prefs.sources, status]);

  const channelById = useCallback((id: string) => index.get(id), [index]);

  const value = useMemo<Ctx>(
    () => ({
      live,
      ready,
      channels,
      channelById,
      groups,
      schedule,
      allPrograms,
      prime,
      hasDay,
      findProgram,
      dataVersion: version,
      summary,
      sources: prefs.sources,
      metas,
      status,
      proxy: prefs.proxy,
      autoUpdate: prefs.autoUpdate,
      progress,
      log,
      setProxy,
      setAutoUpdate,
      addSource,
      updateSource,
      removeSource,
      refresh,
      importFile,
      probe,
      clearCache,
      abort,
    }),
    [
      live, ready, channels, channelById, groups, schedule, allPrograms, prime, hasDay, findProgram,
      version, summary, prefs, metas, status, progress, log, setProxy, setAutoUpdate, addSource,
      updateSource, removeSource, refresh, importFile, probe, clearCache, abort,
    ],
  );

  return <EpgCtx.Provider value={value}>{children}</EpgCtx.Provider>;
}

export function useEpg() {
  const ctx = useContext(EpgCtx);
  if (!ctx) throw new Error("useEpg fuera del provider");
  return ctx;
}
