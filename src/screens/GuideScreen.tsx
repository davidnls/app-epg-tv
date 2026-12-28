import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ALL_CATEGORIES, CATEGORY_STYLE } from "@/data/epg";
import { useEpg } from "@/hooks/useEpg";
import { useStore } from "@/hooks/useStore";
import { dayLabel, dayShort, fmt, isNow } from "@/lib/time";
import type { Channel, Program } from "@/types";
import { ChannelLogo, Icons, Segmented } from "@/components/ui";
import { ProgramRow } from "@/components/ProgramRow";
import { cn } from "@/utils/cn";

const COL = 86; // ancho columna de canales
const ROW = 78; // alto de fila
const RULER = 32; // alto de la regla horaria

export function GuideScreen({
  day,
  setDay,
  nowMin,
  onOpen,
  onOpenChannelList,
  onOpenSettings,
}: {
  day: number;
  setDay: (d: number) => void;
  nowMin: number;
  onOpen: (p: Program) => void;
  onOpenChannelList: () => void;
  onOpenSettings: () => void;
}) {
  const { settings, update } = useStore();
  const epg = useEpg();
  const [cat, setCat] = useState<string>("Todas");
  const [zoom, setZoom] = useState<"amplio" | "normal" | "compacto">("normal");
  const [mode, setMode] = useState<"grid" | "list">("grid");
  const ppm = zoom === "amplio" ? 6 : zoom === "normal" ? 4.2 : 2.6;
  const scroller = useRef<HTMLDivElement>(null);
  const [win, setWin] = useState({ from: 0, to: 26 });

  const updateWindow = useCallback((el: HTMLDivElement, count: number) => {
    const viewport = el.clientHeight || 520;
    const top = Math.max(0, el.scrollTop - RULER);
    const from = Math.max(0, Math.floor(top / ROW) - 3);
    const to = Math.min(count, Math.ceil((top + viewport) / ROW) + 3);
    setWin((w) => (w.from === from && w.to === to ? w : { from, to }));
  }, []);

  const channels = useMemo(
    () =>
      settings.onlyFavorites && epg.channels.some((c) => settings.favorites.includes(c.id))
        ? epg.channels.filter((c) => settings.favorites.includes(c.id))
        : epg.channels,
    [settings.onlyFavorites, settings.favorites, epg.channels],
  );

  const rows = useMemo(
    () => {
      const all = channels.map((c) => ({ channel: c, programs: epg.schedule(c, day) }));
      return epg.live ? all.filter((r) => r.programs.length > 0) : all;
    },
    [channels, day, epg.schedule, epg.live],
  );

  const remSet = useMemo(() => new Set(settings.reminders.map((r) => r.programId)), [settings.reminders]);
  const showNow = day === 0 && nowMin > 0;

  useEffect(() => {
    const target = day === 0 ? nowMin - 40 : 1080;
    const x = COL + Math.max(0, target) * ppm;
    const el = scroller.current;
    if (el) {
      el.scrollTo({ left: x - 60, behavior: "auto" });
      updateWindow(el, rows.length);
    }
  }, [day, ppm, nowMin === 0, updateWindow, rows.length]);

  const goNow = () => {
    const el = scroller.current;
    if (el) el.scrollTo({ left: COL + Math.max(0, nowMin - 40) * ppm - 60, behavior: "smooth" });
  };

  const hours = Array.from({ length: 25 }, (_, h) => h * 60);

  return (
    <div className="flex h-full flex-col">
      {/* Encabezado */}
      <div className="ios-blur sticky top-0 z-30 shrink-0 border-b border-white/8">
        <div className="flex items-end justify-between px-4 pt-1">
          <h1 className="text-[30px] font-bold tracking-tight text-white">
            Guía
            <span className="ml-1.5 align-middle text-[12px] font-medium text-zinc-500">
              {dayLabel(day)}
            </span>
          </h1>
          <div className="mb-1.5 w-[146px]">
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: "grid", label: "Rejilla" },
                { value: "list", label: "Lista" },
              ]}
            />
          </div>
        </div>

        {/* Días */}
        <div className="no-scrollbar mt-1 flex gap-2 overflow-x-auto px-4 pb-2">
          {Array.from({ length: 7 }, (_, i) => {
            const on = i === day;
            const empty = epg.live && !epg.hasDay(i);
            return (
              <button
                key={i}
                onClick={() => setDay(i)}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[13px] font-semibold transition-colors",
                  on ? "bg-white text-black" : empty ? "bg-white/[0.04] text-zinc-600" : "bg-white/8 text-zinc-300",
                )}
              >
                {i === 0 ? "Hoy" : i === 1 ? "Mañana" : dayShort(i)}
                {epg.live && !empty && (
                  <span
                    className={cn(
                      "h-1 w-1 rounded-full",
                      on ? "bg-emerald-600" : "bg-emerald-500/70",
                    )}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Tira de fuente de datos */}
        <div className="flex items-center gap-2 px-4 pb-2">
          <button
            onClick={onOpenSettings}
            title="Gestionar fuentes EPG"
            className={cn(
              "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide",
              epg.live ? "bg-emerald-500/15 text-emerald-400" : "bg-zinc-700/40 text-zinc-400",
            )}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", epg.live ? "animate-live bg-emerald-500" : "bg-zinc-500")} />
            {epg.live ? "Epg real" : "Demo"}
          </button>
          <span className="min-w-0 flex-1 truncate text-[11.5px] text-zinc-500">
            {epg.progress.active
              ? `${epg.progress.sourceName ?? "EPG"} · ${epg.progress.phase}`
              : epg.live && epg.summary.lastUpdated
                ? `${epg.summary.channelCount} canales · ${epg.summary.activeSources} fuente${epg.summary.activeSources === 1 ? "" : "s"} · ${new Date(epg.summary.lastUpdated).toLocaleString("es-ES", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}`
                : `${epg.channels.length} canales generados localmente`}
          </span>
          <button
            onClick={() => (epg.sources.length ? epg.refresh() : onOpenSettings())}
            disabled={epg.progress.active}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/8 text-blue-500 active:scale-90 disabled:opacity-50"
            title={epg.sources.length ? "Actualizar EPG ahora" : "Añadir una fuente EPG"}
          >
            {epg.sources.length ? (
              <Icons.refresh className={cn("h-4 w-4", epg.progress.active && "animate-spin")} />
            ) : (
              <Icons.plus className="h-4 w-4" />
            )}
          </button>
        </div>

        {epg.progress.active && (
          <div className="h-[3px] w-full bg-white/10">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-300"
              style={{
                width: `${Math.max(
                  5,
                  Math.min(
                    100,
                    (epg.progress.total ? (epg.progress.bytes ?? 0) / epg.progress.total : epg.progress.ratio) * 100,
                  ),
                )}%`,
              }}
            />
          </div>
        )}
      </div>

      {/* Barra de filtros */}
      <div className="shrink-0 border-b border-white/8 bg-zinc-950/80 px-4 py-2">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
          <Chip active={cat === "Todas"} onClick={() => setCat("Todas")} label="Todas" />
          {ALL_CATEGORIES.map((c) => (
            <Chip
              key={c}
              active={cat === c}
              onClick={() => setCat(c)}
              label={c}
              dot={CATEGORY_STYLE[c].dot}
            />
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <div className={cn(mode === "grid" ? "w-[168px]" : "hidden")}>
            <Segmented
              value={zoom}
              onChange={setZoom}
              options={[
                { value: "compacto", label: "Compacta" },
                { value: "normal", label: "Normal" },
                { value: "amplio", label: "Amplia" },
              ]}
            />
          </div>
          <button
            title="Ver solo mis canales favoritos"
            onClick={() => update({ onlyFavorites: !settings.onlyFavorites })}
            className={cn(
              "flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold",
              settings.onlyFavorites
                ? "bg-amber-400/20 text-amber-300"
                : "bg-white/8 text-zinc-400",
            )}
          >
            <Icons.star className="h-3.5 w-3.5" filled={settings.onlyFavorites} />
            {settings.favorites.length}
          </button>
          <button
            title="Elegir canales"
            onClick={onOpenChannelList}
            className="flex items-center gap-1 rounded-lg bg-white/8 px-2.5 py-1.5 text-[12px] font-semibold text-zinc-400"
          >
            <Icons.channels className="h-3.5 w-3.5" />
            {channels.length}
          </button>
          {showNow && mode === "grid" && (
            <button
              onClick={goNow}
              className="ml-auto flex items-center gap-1.5 rounded-lg bg-red-500/15 px-2.5 py-1.5 text-[12px] font-semibold text-red-400"
            >
              <span className="animate-live h-1.5 w-1.5 rounded-full bg-red-500" />
              Ahora
            </button>
          )}
        </div>
      </div>

      {/* Rejilla */}
      {!epg.hasDay(day) ? (
        <NoData
          day={day}
          onRefresh={() => epg.refresh()}
          busy={epg.progress.active}
        />
      ) : mode === "grid" ? (
      <div className="relative flex-1 overflow-hidden bg-zinc-950">
        <div
          ref={scroller}
          onScroll={(e) => updateWindow(e.currentTarget, rows.length)}
          className="no-scrollbar absolute inset-0 overflow-auto overscroll-contain"
        >
          <div className="relative" style={{ width: COL + 1440 * ppm }}>
            {/* Regla de horas */}
            <div className="ios-blur sticky top-0 z-30 flex h-8 items-center">
              <div className="sticky left-0 z-10 flex h-8 w-[86px] items-center justify-center border-r border-white/10 bg-zinc-950/90 text-[10px] font-semibold text-zinc-500">
                {day === 0 ? fmt(nowMin, settings.use24) : "HORA"}
              </div>
              {hours.map((m) => (
                <div
                  key={m}
                  className="absolute top-0 h-8 border-l border-white/10 pl-1 text-[11px] font-semibold tabular-nums leading-8 text-zinc-400"
                  style={{ left: COL + m * ppm }}
                >
                  {m < 1440 ? fmt(m, settings.use24) : ""}
                </div>
              ))}
            </div>

            {/* Filas de canales (solo las visibles) */}
            <div style={{ height: win.from * ROW }} />
            {rows.slice(win.from, win.to).map(({ channel, programs }) => (
              <ChannelRow
                key={channel.id}
                channel={channel}
                programs={programs}
                ppm={ppm}
                nowMin={nowMin}
                day={day}
                cat={cat}
                use24={settings.use24}
                reminders={remSet}
                onOpen={onOpen}
              />
            ))}
            <div style={{ height: Math.max(0, rows.length - win.to) * ROW }} />

            {/* Guía vertical */}
            <div
              className="pointer-events-none absolute inset-y-0 right-0 left-[86px]"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(to right, rgba(255,255,255,0.05) 0 1px, transparent 1px " +
                  60 * ppm +
                  "px)",
              }}
            />

            {/* Línea de ahora */}
            {showNow && (
              <div
                className="pointer-events-none absolute bottom-0 z-20 w-[2px] bg-red-500"
                style={{ left: COL + nowMin * ppm }}
              >
                <div className="absolute -top-1 -left-[3px] h-2 w-2 rounded-full bg-red-500" />
              </div>
            )}
          </div>
        </div>

        {/* Desvanecido bajo la columna de canales */}
        <div className="pointer-events-none absolute inset-y-0 left-0 w-[86px] bg-gradient-to-r from-zinc-950 via-zinc-950/95 to-transparent" />
      </div>
      ) : (
        <GuideList
          rows={rows}
          cat={cat}
          day={day}
          nowMin={nowMin}
          onOpen={onOpen}
          use24={settings.use24}
        />
      )}
    </div>
  );
}

/* --------------------- Listado cronológico del día --------------------- */
function GuideList({
  rows,
  cat,
  day,
  nowMin,
  onOpen,
  use24,
}: {
  rows: { channel: Channel; programs: Program[] }[];
  cat: string;
  day: number;
  nowMin: number;
  onOpen: (p: Program) => void;
  use24: boolean;
}) {
  const groups = useMemo(() => {
    const list = rows
      .flatMap((r) => r.programs)
      .filter((p) => cat === "Todas" || p.cat === cat)
      .sort((a, b) => a.start - b.start);
    const map = new Map<number, Program[]>();
    for (const p of list) {
      const h = Math.floor(p.start / 60);
      const arr = map.get(h);
      if (arr) arr.push(p);
      else map.set(h, [p]);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [rows, cat]);

  const currentHour = day === 0 ? Math.floor(nowMin / 60) : -1;

  return (
    <div className="scroller h-full bg-zinc-950">
      {groups.map(([h, ps]) => {
        const now = h === currentHour;
        return (
          <div key={h}>
            <div className="ios-blur sticky top-0 z-20 flex items-center gap-2 border-y border-white/8 px-4 py-2">
              <span
                className={cn(
                  "text-[16px] font-bold tabular-nums",
                  now ? "text-red-500" : "text-white",
                )}
              >
                {fmt(h * 60, use24)}
              </span>
              <span className="text-[11px] text-zinc-500">{ps.length} programas</span>
              {now && (
                <span className="ml-auto flex items-center gap-1.5 text-[11px] font-bold text-red-500">
                  <span className="animate-live h-1.5 w-1.5 rounded-full bg-red-500" />
                  AHORA
                </span>
              )}
            </div>
            {ps.map((p) => (
              <div key={p.id} className="border-b border-white/6 last:border-0">
                <ProgramRow program={p} nowMin={nowMin} day={day} onOpen={onOpen} />
              </div>
            ))}
          </div>
        );
      })}
      {groups.length === 0 && (
        <div className="px-6 py-10 text-center text-[14px] text-zinc-500">
          No hay programas de esa temática en los canales seleccionados.
        </div>
      )}
      <div className="h-6" />
    </div>
  );
}

function ChannelRow({
  channel,
  programs,
  ppm,
  nowMin,
  day,
  cat,
  use24,
  reminders,
  onOpen,
}: {
  channel: Channel;
  programs: Program[];
  ppm: number;
  nowMin: number;
  day: number;
  cat: string;
  use24: boolean;
  reminders: Set<string>;
  onOpen: (p: Program) => void;
}) {
  const dim = cat !== "Todas";
  return (
    <div className="relative border-b border-white/6" style={{ height: ROW }}>
      <div className="sticky left-0 z-10 flex h-full w-[86px] flex-col items-center justify-center gap-1 border-r border-white/10 bg-zinc-950">
        <ChannelLogo channel={channel} size={38} />
        <span className="max-w-[80px] truncate px-1 text-[9.5px] font-medium leading-tight text-zinc-400">
          {channel.name}
        </span>
      </div>
      {programs.map((p) => {
        const w = p.duration * ppm - 2;
        const on = isNow(p, nowMin, day);
        const filtered = dim && p.cat !== cat;
        const marked = reminders.has(p.id);
        return (
          <button
            key={p.id}
            onClick={() => onOpen(p)}
            style={{ left: COL + p.start * ppm + 1, width: Math.max(14, w), height: ROW - 10 }}
            className={cn(
              "absolute top-[5px] overflow-hidden rounded-md border px-2 py-1 text-left transition-[opacity,transform]",
              on
                ? "border-blue-400/60 bg-blue-500/20"
                : "border-white/8 bg-white/[0.045] hover:bg-white/10",
              marked && !on && "border-amber-400/50 bg-amber-400/10",
              filtered ? "opacity-25" : "opacity-100",
            )}
          >
            {marked && (
              <Icons.bell className="absolute right-1 top-1 h-3 w-3 text-amber-300" filled />
            )}
            <div
              className={cn(
                "truncate text-[10px] font-medium tabular-nums",
                on ? "text-blue-300" : "text-zinc-500",
              )}
            >
              {fmt(p.start, use24)}
            </div>
            <div className="truncate text-[11.5px] font-semibold leading-tight text-white">
              {p.title}
            </div>
            {w > 150 && (
              <div className="truncate text-[9.5px] leading-tight text-zinc-500">{p.cat}</div>
            )}
          </button>
        );
      })}
    </div>
  );
}

function Chip({
  active,
  onClick,
  label,
  dot,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  dot?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium",
        active ? "bg-white text-black" : "bg-white/8 text-zinc-400",
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", active ? "bg-black/50" : dot)} />}
      {label}
    </button>
  );
}



function NoData({ day, onRefresh, busy }: { day: number; onRefresh: () => void; busy: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-zinc-950 px-8 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/5">
        <Icons.alert className="h-7 w-7 text-zinc-500" />
      </div>
      <div className="text-[17px] font-semibold text-white">
        Sin datos para {dayLabel(day).toLowerCase()}
      </div>
      <p className="text-[13px] leading-relaxed text-zinc-500">
        El proveedor de EPG no incluye la parrilla de ese día. Vuelve a descargar o elige otra
        fecha.
      </p>
      <button
        onClick={onRefresh}
        disabled={busy}
        className="mt-1 flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-[15px] font-semibold text-white active:scale-[0.98] disabled:opacity-60"
      >
        <Icons.refresh className={cn("h-5 w-5", busy && "animate-spin")} />
        {busy ? "Descargando…" : "Actualizar EPG"}
      </button>
    </div>
  );
}
