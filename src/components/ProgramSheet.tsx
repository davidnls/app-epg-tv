import { useMemo, useState } from "react";
import { CATEGORY_STYLE } from "@/data/epg";
import { useEpg } from "@/hooks/useEpg";
import { useNotifier } from "@/hooks/useNotifier";
import { useStore } from "@/hooks/useStore";
import { buildIcs, shareIcs } from "@/lib/ics";
import { fmt, humanDur, isNow, progressOf, programEndAt, programStartAt, timeRange, whenLabel } from "@/lib/time";
import type { Program } from "@/types";
import { ChannelLogo, Icons, Sheet } from "@/components/ui";
import { cn } from "@/utils/cn";

const LEADS = [
  { v: 0, label: "Al empezar" },
  { v: 5, label: "5 min" },
  { v: 10, label: "10 min" },
  { v: 15, label: "15 min" },
  { v: 30, label: "30 min" },
];

export function ProgramSheet({
  program,
  nowMin,
  day,
  onClose,
  onSwitch,
}: {
  program: Program | null;
  nowMin: number;
  day: number;
  onClose: () => void;
  onSwitch: (p: Program) => void;
}) {
  const { settings, toggleFavorite, toggleReminder, updateReminder, updateNotify, getReminder } = useStore();
  const epg = useEpg();
  const notifier = useNotifier();
  const [note, setNote] = useState<string | null>(null);
  const channel = program ? epg.channelById(program.channelId) : undefined;

  const next = useMemo(() => {
    if (!program || !channel) return undefined;
    return epg.schedule(channel, day).find((p) => p.start >= program.start + program.duration);
  }, [program, channel, day, epg.schedule]);

  if (!program || !channel) return null;

  const flash = (msg: string) => {
    setNote(msg);
    setTimeout(() => setNote(null), 2600);
  };

  const live = isNow(program, nowMin, day);
  const pct = Math.round(progressOf(program, nowMin) * 100);
  const left = Math.max(0, program.start + program.duration - nowMin);
  const st = CATEGORY_STYLE[program.cat];
  const fav = settings.favorites.includes(channel.id);

  const startAt = programStartAt(program);
  const endAt = programEndAt(program);
  const now = Date.now();
  const ended = endAt <= now;
  const started = startAt <= now && !ended;
  const rem = getReminder(program.id);
  const lead = rem?.lead ?? settings.notify.lead;
  const perm = notifier.info.permission;

  const onRemind = () => {
    if (rem) {
      toggleReminder(rem); // lo elimina
      return;
    }
    toggleReminder({
      programId: program.id,
      channelId: channel.id,
      channelName: channel.name,
      title: program.title,
      at: startAt,
      end: endAt,
      lead,
    });
    // el permiso se pide dentro del toque del usuario (requisito de iOS)
    if (perm === "default") void notifier.enable();
  };

  const pickLead = (v: number) => {
    if (rem) updateReminder(program.id, { lead: v, fired: false, missed: false });
    else updateNotify({ lead: v });
  };

  const addToCalendar = async () => {
    const ics = buildIcs([
      {
        uid: program.id,
        title: program.title,
        description: `${channel.name} · ${program.cat}\n${program.desc}`,
        location: channel.name,
        start: startAt,
        end: endAt,
        lead,
      },
    ]);
    const r = await shareIcs("guia-tv-aviso.ics", ics);
    if (r === "downloaded") flash("Archivo de calendario descargado: ábrelo para añadirlo");
    if (r === "shared") flash("Elige «Calendario» para guardar el aviso");
  };

  const share = async () => {
    const text = `${program.title} · ${channel.name} · ${timeRange(program, settings.use24)}`;
    try {
      if (navigator.share) await navigator.share({ title: program.title, text });
      else {
        await navigator.clipboard.writeText(text);
        flash("Copiado al portapapeles");
      }
    } catch {
      /* cancelado */
    }
  };

  const statusLine = (() => {
    if (!rem) return null;
    const when = lead > 0 ? `${lead} min antes de las ${fmt(program.start, settings.use24)}` : `a las ${fmt(program.start, settings.use24)}`;
    if (perm === "granted") return { tone: "ok", text: `Te avisaremos ${when} (${whenLabel(startAt, settings.use24)}).` };
    if (perm === "denied")
      return { tone: "warn", text: "Las notificaciones están bloqueadas en Ajustes de iOS. Verás el aviso dentro de la app." };
    if (perm === "unsupported")
      return {
        tone: "warn",
        text: notifier.info.ios && !notifier.info.standalone
          ? "En iPhone las notificaciones solo funcionan si añades la app a la pantalla de inicio. Mientras tanto verás el aviso dentro de la app."
          : "Este navegador no admite notificaciones: verás el aviso dentro de la app.",
      };
    return { tone: "info", text: "Acepta el permiso de notificaciones para recibir el aviso del sistema." };
  })();

  return (
    <Sheet open={!!program} onClose={onClose}>
      <div className="px-4">
        {/* Cabecera del canal */}
        <div className="flex items-center gap-3 pb-3">
          <ChannelLogo channel={channel} size={44} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-semibold text-white">{channel.name}</div>
            <div className="text-[12px] text-zinc-500">
              Canal {channel.number} · {channel.quality} · {channel.group}
            </div>
          </div>
          <button
            onClick={() => toggleFavorite(channel.id)}
            className={cn(
              "grid h-9 w-9 place-items-center rounded-full active:scale-90",
              fav ? "bg-amber-400/20 text-amber-400" : "bg-white/8 text-zinc-400",
            )}
          >
            <Icons.star className="h-5 w-5" filled={fav} />
          </button>
        </div>

        <h2 className="text-[25px] font-bold leading-tight tracking-tight text-white">{program.title}</h2>
        {program.sub && <div className="mt-0.5 text-[14px] text-zinc-400">{program.sub}</div>}
        {program.season && (
          <div className="mt-1 text-[13px] text-zinc-400">
            Temporada {program.season} · Episodio {program.episode}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className={cn("rounded-md px-2 py-1 text-[11px] font-semibold", st.bg, st.fg)}>{program.cat}</span>
          {program.live && (
            <span className="flex items-center gap-1 rounded-md bg-red-500/15 px-2 py-1 text-[11px] font-semibold text-red-400">
              <span className="animate-live h-1.5 w-1.5 rounded-full bg-red-500" /> DIRECTO
            </span>
          )}
          {program.isNew && (
            <span className="rounded-md bg-blue-500/15 px-2 py-1 text-[11px] font-semibold text-blue-400">NUEVO</span>
          )}
          {program.rerun && (
            <span className="rounded-md bg-zinc-500/15 px-2 py-1 text-[11px] font-semibold text-zinc-400">REPETICIÓN</span>
          )}
          <span className="rounded-md border border-white/12 px-2 py-1 text-[11px] font-semibold text-zinc-400">
            {program.rating === "TP" ? "TP" : `+${program.rating}`}
          </span>
        </div>

        <div className="mt-3 flex items-center gap-2 text-[14px] text-zinc-300">
          <Icons.clock className="h-4 w-4 text-zinc-500" />
          <span className="tabular-nums">{timeRange(program, settings.use24)}</span>
          <span className="text-zinc-600">·</span>
          <span>{humanDur(program.duration)}</span>
        </div>

        {live && (
          <div className="mt-4">
            <div className="mb-1.5 flex justify-between text-[12px]">
              <span className="font-semibold text-red-400">En emisión ahora</span>
              <span className="text-zinc-400">
                quedan {left} min · {pct}%
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-red-500 to-orange-400" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}

        <p className="mt-4 text-[15px] leading-relaxed text-zinc-300">{program.desc}</p>

        {/* ------------------------------ Avisos ------------------------------ */}
        <div className="mt-5 rounded-2xl bg-white/[0.04] p-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-white">
              <Icons.bell className="h-4 w-4 text-blue-400" filled={!!rem} />
              Aviso de inicio
            </div>
            {rem && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase",
                  rem.fired ? "bg-emerald-500/15 text-emerald-400" : "bg-blue-500/15 text-blue-400",
                )}
              >
                {rem.fired ? "Avisado" : "Programado"}
              </span>
            )}
          </div>

          {!ended && !started && (
            <div className="no-scrollbar -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1">
              {LEADS.map((l) => (
                <button
                  key={l.v}
                  onClick={() => pickLead(l.v)}
                  className={cn(
                    "shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors",
                    lead === l.v ? "bg-blue-600 text-white" : "bg-white/8 text-zinc-400",
                  )}
                >
                  {l.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-[1fr_auto_auto] gap-2">
            <button
              onClick={onRemind}
              disabled={ended || started}
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl py-3 text-[15px] font-semibold active:scale-[0.98] disabled:opacity-50",
                rem ? "bg-white/10 text-white" : "bg-blue-600 text-white shadow-lg shadow-blue-900/40",
              )}
            >
              <Icons.bell className="h-5 w-5" filled={!!rem} />
              {ended ? "Ya ha terminado" : started ? "Ya está en emisión" : rem ? "Quitar aviso" : "Recordarme"}
            </button>
            <button
              onClick={addToCalendar}
              disabled={ended}
              title="Añadir al calendario con alarma"
              className="flex w-[52px] items-center justify-center rounded-xl bg-white/8 active:scale-95 disabled:opacity-40"
            >
              <Icons.calendar className="h-5 w-5 text-blue-500" />
            </button>
            <button
              onClick={share}
              title="Compartir"
              className="flex w-[52px] items-center justify-center rounded-xl bg-white/8 active:scale-95"
            >
              <Icons.share className="h-5 w-5 text-blue-500" />
            </button>
          </div>

          {statusLine && (
            <p
              className={cn(
                "mt-2.5 text-[12px] leading-snug",
                statusLine.tone === "ok" ? "text-emerald-400" : statusLine.tone === "warn" ? "text-amber-300" : "text-zinc-400",
              )}
            >
              {statusLine.text}
            </p>
          )}
          {!rem && !ended && !started && (
            <p className="mt-2.5 text-[11.5px] leading-snug text-zinc-500">
              Para un aviso garantizado con la app cerrada, el botón del calendario crea una alarma de iOS.
            </p>
          )}
          {note && <p className="mt-2 text-center text-[12px] text-zinc-400">{note}</p>}
        </div>

        {/* A continuación */}
        {next && (
          <div className="mt-6">
            <div className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-zinc-500">
              A continuación en {channel.short}
            </div>
            <button
              onClick={() => onSwitch(next)}
              className="flex w-full items-center gap-3 rounded-xl bg-white/5 p-3 text-left active:bg-white/10"
            >
              <span className="w-[52px] shrink-0 text-[13px] font-semibold tabular-nums text-blue-500">
                {fmt(next.start, settings.use24)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] text-white">{next.title}</span>
                <span className={cn("text-[12px]", CATEGORY_STYLE[next.cat].fg)}>
                  {next.cat} · {humanDur(next.duration)}
                </span>
              </span>
              <Icons.chevron className="h-4 w-4 text-zinc-600" />
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
