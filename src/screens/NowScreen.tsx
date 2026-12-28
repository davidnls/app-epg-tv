import { useMemo, useState } from "react";
import { CATEGORY_STYLE } from "@/data/epg";
import { useStore } from "@/hooks/useStore";
import { useEpg } from "@/hooks/useEpg";
import { fmt, humanDur, liveClock, progressOf, timeRange, whenLabel } from "@/lib/time";
import type { Program } from "@/types";
import { ChannelLogo, Icons, Segmented } from "@/components/ui";
import { ProgramRow } from "@/components/ProgramRow";
import { cn } from "@/utils/cn";

const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export function NowScreen({
  now,
  nowMin,
  onOpen,
  onGoGuide,
  onGoChannels,
  onGoSettings,
}: {
  now: Date;
  nowMin: number;
  onOpen: (p: Program) => void;
  onGoGuide: () => void;
  onGoChannels: () => void;
  onGoSettings: () => void;
}) {
  const { settings, update } = useStore();
  const epg = useEpg();
  const [dismissed, setDismissed] = useState(false);
  const [scope, setScope] = useState<"favoritos" | "todos">("favoritos");

  const pool = useMemo(
    () =>
      scope === "favoritos"
        ? epg.channels.filter((c) => settings.favorites.includes(c.id))
        : epg.channels,
    [scope, settings.favorites, epg.channels],
  );

  const current = useMemo(
    () =>
      pool
        .map((c) => epg.schedule(c, 0).find((p) => p.start <= nowMin && p.start + p.duration > nowMin))
        .filter(Boolean) as Program[],
    [pool, nowMin, epg.schedule],
  );

  const upcoming = useMemo(
    () =>
      pool
        .flatMap((c) => epg.schedule(c, 0).filter((p) => p.start > nowMin && p.start <= nowMin + 150))
        .sort((a, b) => a.start - b.start)
        .slice(0, 12),
    [pool, nowMin, epg.schedule],
  );

  const night = useMemo(() => epg.prime(0), [epg.prime]);
  const hero = current.find((p) => p.duration >= 30) ?? current[0];
  const heroChannel = hero ? epg.channelById(hero.channelId) : undefined;

  const reminders = useMemo(() => {
    const now = Date.now();
    return settings.reminders
      .filter((r) => !r.fired && r.end > now && r.at < now + 36 * 3600000)
      .sort((a, b) => a.at - b.at)
      .map((r) => ({ r, ch: epg.channelById(r.channelId), prog: epg.findProgram(r) }));
  }, [settings.reminders, epg.channelById, epg.findProgram, nowMin]);

  const dateStr = `${DAYS[now.getDay()]}, ${now.getDate()} de ${MONTHS[now.getMonth()]}`;
  const noData = epg.live && !epg.hasDay(0);

  return (
    <div className="scroller h-full bg-zinc-950">
      {/* Encabezado */}
      <div className="ios-blur sticky top-0 z-30 border-b border-white/8 px-4 pb-2 pt-1">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-[12px] font-medium uppercase tracking-wide text-zinc-500">
              {dateStr}
            </div>
            <h1 className="text-[30px] font-bold leading-9 tabular-nums tracking-tight text-white">
              {liveClock(now, settings.use24)}
            </h1>
          </div>
          <div className="flex gap-2 pb-1.5">
            <button
              onClick={onGoGuide}
              className="flex items-center gap-1 rounded-full bg-white/8 px-3 py-1.5 text-[12px] font-semibold text-zinc-300"
            >
              <Icons.guide className="h-4 w-4" /> Guía
            </button>
            <button
              onClick={onGoChannels}
              className="flex items-center gap-1 rounded-full bg-white/8 px-3 py-1.5 text-[12px] font-semibold text-zinc-300"
            >
              <Icons.channels className="h-4 w-4" /> Canales
            </button>
          </div>
        </div>
      </div>

      {/* Aviso de la fuente de datos */}
      {epg.progress.active ? (
        <div className="mx-4 mt-4 rounded-2xl border border-blue-500/30 bg-blue-500/10 p-3.5">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-blue-300">
            <Icons.refresh className="h-4 w-4 animate-spin" />
            Actualizando EPG · {epg.progress.phase}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-blue-950/60">
            <div
              className="h-full rounded-full bg-blue-500 transition-all duration-300"
              style={{ width: `${Math.max(4, Math.round((epg.progress.total ? (epg.progress.bytes ?? 0) / epg.progress.total : epg.progress.ratio) * 100))}%` }}
            />
          </div>
          {epg.progress.total ? (
            <div className="mt-1 text-[11.5px] text-blue-200/70 tabular-nums">
              {Math.round((epg.progress.bytes || 0) / 1024)} KB de{" "}
              {Math.round(epg.progress.total / 1024)} KB
            </div>
          ) : null}
        </div>
      ) : !epg.live && !dismissed ? (
        <div className="mx-4 mt-4 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-zinc-900 to-zinc-950 p-4">
          <div className="flex items-start gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Icons.download className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold text-white">Conecta tu EPG real</div>
              <p className="mt-0.5 text-[12.5px] leading-snug text-zinc-500">
                Añade una o varias fuentes XMLTV (pega la URL o importa el archivo{" "}
                <span className="text-zinc-400">.xml.gz</span>) y la app las descarga, descomprime y guarda con los logos de los canales.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  onClick={onGoSettings}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-[13px] font-semibold text-white active:scale-95"
                >
                  Configurar fuente
                </button>
                <button
                  onClick={() => setDismissed(true)}
                  className="rounded-lg bg-white/8 px-3 py-1.5 text-[13px] font-medium text-zinc-400"
                >
                  Ahora no
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Héroe */}
      {hero && heroChannel && (
        <button
          onClick={() => onOpen(hero)}
          className="animate-push mx-4 mt-4 block w-[calc(100%-32px)] overflow-hidden rounded-3xl p-5 text-left shadow-xl shadow-black/50 active:scale-[0.99]"
          style={{
            background: `linear-gradient(140deg, ${heroChannel.brand[0]} 0%, ${heroChannel.brand[1]} 62%, #09090b 100%)`,
          }}
        >
          <div className="flex items-center gap-2">
            <span className="animate-live h-2 w-2 rounded-full bg-red-500 shadow-[0_0_10px_2px_rgba(239,68,68,0.7)]" />
            <span className="text-[11px] font-bold tracking-[0.12em] text-white/90">
              AHORA EN DIRECTO
            </span>
            <span className="ml-auto rounded-full bg-black/25 px-2 py-0.5 text-[11px] font-semibold text-white/90">
              {heroChannel.name}
            </span>
          </div>
          <h2 className="mt-3 text-[26px] font-bold leading-[30px] tracking-tight text-white">
            {hero.title}
          </h2>
          <div className="mt-2 flex items-center gap-2 text-[13px] text-white/75">
            <span className="tabular-nums">{timeRange(hero, settings.use24)}</span>
            <span>·</span>
            <span>{humanDur(hero.duration)}</span>
            <span>·</span>
            <span>{hero.cat}</span>
          </div>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-black/30">
            <div
              className="h-full rounded-full bg-white/90"
              style={{ width: `${progressOf(hero, nowMin) * 100}%` }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-white/70">
            <span>Empezó a las {fmt(hero.start, settings.use24)}</span>
            <span>
              {Math.max(0, hero.start + hero.duration - nowMin)} min para terminar
            </span>
          </div>
        </button>
      )}

      {/* Próximos avisos */}
      {reminders.length > 0 && (
        <Section title="Tus próximos avisos" hint="Te avisaremos cuando empiecen">
          {reminders.map(({ r, ch, prog }) => (
            <div
              key={r.programId}
              className="flex items-center gap-3 border-b border-white/6 px-4 py-2.5 last:border-0"
            >
              {ch ? (
                <ChannelLogo channel={ch} size={40} />
              ) : (
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[22%] bg-zinc-800 text-zinc-500">
                  <Icons.bell className="h-4 w-4" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold text-white">{r.title}</div>
                <div className="truncate text-[12px] text-zinc-500">
                  {r.channelName} · {whenLabel(r.at, settings.use24)}
                  {r.lead ? ` · aviso ${r.lead} min antes` : ""}
                </div>
              </div>
              <Icons.bell className="h-4 w-4 shrink-0 text-amber-300" filled />
              {prog && (
                <button
                  onClick={() => onOpen(prog)}
                  className="rounded-full bg-blue-600 px-3 py-1.5 text-[12px] font-semibold text-white active:scale-95"
                >
                  Ver
                </button>
              )}
            </div>
          ))}
        </Section>
      )}

      {noData && (
        <div className="mx-4 mb-4 flex items-center gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/10 p-3.5">
          <Icons.alert className="h-5 w-5 shrink-0 text-amber-400" />
          <div className="flex-1 text-[13px] leading-snug text-amber-200">
            El archivo descargado no incluye la parrilla de hoy. Vuelve a actualizar o cambia de
            fecha en la guía.
          </div>
          <button
            onClick={() => epg.refresh()}
            className="rounded-lg bg-amber-400 px-3 py-1.5 text-[12.5px] font-bold text-black"
          >
            Actualizar
          </button>
        </div>
      )}

      {/* En emisión */}
      <div className="mt-6 px-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[20px] font-bold tracking-tight text-white">En emisión</h3>
          <div className="w-[140px]">
            <Segmented
              value={scope}
              onChange={setScope}
              options={[
                { value: "favoritos", label: "Favoritos" },
                { value: "todos", label: "Todos" },
              ]}
            />
          </div>
        </div>
      </div>
      <div className="rounded-2xl bg-white/[0.03]">
        {current.map((p) => (
          <div key={p.id} className="border-b border-white/6 last:border-0">
            <ProgramRow program={p} nowMin={nowMin} day={0} onOpen={onOpen} />
          </div>
        ))}
      </div>

      {/* Próximamente */}
      <Section title="Próximamente" hint={`Próximas 2 horas en ${scope === "favoritos" ? "tus favoritos" : "la parrilla"}`}>
        {upcoming.length === 0 && (
          <p className="px-4 pb-2 text-[14px] text-zinc-500">
            No hay estrenos en las próximas dos horas.
          </p>
        )}
        {upcoming.map((p) => (
          <div key={p.id} className="border-b border-white/6 last:border-0">
            <ProgramRow program={p} nowMin={nowMin} day={0} onOpen={onOpen} showProgress={false} />
          </div>
        ))}
      </Section>

      {/* Esta noche */}
      <Section title="Esta noche" hint="Lo mejor de la franja de máxima audiencia">
        <div className="no-scrollbar flex gap-3 overflow-x-auto px-4 pb-4">
          {night.map((p) => {
            const ch = epg.channelById(p.channelId);
            if (!ch) return null;
            const st = CATEGORY_STYLE[p.cat];
            return (
              <button
                key={p.id}
                onClick={() => onOpen(p)}
                className="w-[152px] shrink-0 rounded-2xl bg-white/[0.05] p-3 text-left active:scale-[0.98]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold tabular-nums text-blue-500">
                    {fmt(p.start, settings.use24)}
                  </span>
                  <span
                    className={cn("h-1.5 w-1.5 rounded-full", st.dot)}
                    title={p.cat}
                  />
                </div>
                <div className="mt-2 line-clamp-2 min-h-[36px] text-[14px] font-semibold leading-[18px] text-white">
                  {p.title}
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  <ChannelLogo channel={ch} size={20} />
                  <span className="truncate text-[11px] text-zinc-500">{ch.name}</span>
                </div>
              </button>
            );
          })}
        </div>
      </Section>

      <div className="h-6" />

      {/* Estado vacío favoritos */}
      {settings.favorites.length === 0 && (
        <div className="mx-4 mb-6 rounded-2xl bg-blue-500/10 p-4">
          <div className="text-[15px] font-semibold text-blue-300">Marca tus canales</div>
          <p className="mt-1 text-[13px] text-blue-200/70">
            Añade favoritos para ver primero lo que se emite en ellos.
          </p>
          <button
            onClick={() => update({ favorites: epg.channels.slice(0, 5).map((c) => c.id) })}
            className="mt-3 rounded-lg bg-blue-600 px-3 py-1.5 text-[13px] font-semibold text-white"
          >
            Añadir sugeridos
          </button>
        </div>
      )}
    </div>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-6">
      <div className="mb-2 px-4">
        <h3 className="text-[20px] font-bold tracking-tight text-white">{title}</h3>
        {hint && <p className="text-[12px] text-zinc-500">{hint}</p>}
      </div>
      <div className="rounded-2xl bg-white/[0.03]">{children}</div>
    </div>
  );
}
