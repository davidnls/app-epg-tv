import { useMemo, useState } from "react";
import { CATEGORY_STYLE } from "@/data/epg";
import { useEpg } from "@/hooks/useEpg";
import { useStore } from "@/hooks/useStore";
import { dayShort, fmt, humanDur, isNow } from "@/lib/time";
import type { Channel, Program } from "@/types";
import { ChannelLogo, Icons, Sheet } from "@/components/ui";
import { cn } from "@/utils/cn";

export function ChannelsScreen({
  day,
  setDay,
  nowMin,
  onOpen,
}: {
  day: number;
  setDay: (d: number) => void;
  nowMin: number;
  onOpen: (p: Program) => void;
}) {
  const { settings, toggleFavorite } = useStore();
  const epg = useEpg();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Channel | null>(null);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const filtered = t
      ? epg.channels.filter(
          (c) => c.name.toLowerCase().includes(t) || String(c.number).includes(t),
        )
      : epg.channels;
    return epg.groups.map((g) => ({
      group: g,
      channels: filtered.filter((c) => c.group === g),
    })).filter((x) => x.channels.length > 0);
  }, [q, epg.channels, epg.groups]);

  return (
    <div className="relative h-full">
      <div className="scroller absolute inset-0 bg-zinc-950">
      <div className="ios-blur sticky top-0 z-30 border-b border-white/8 px-4 pb-2 pt-1">
        <h1 className="text-[30px] font-bold tracking-tight text-white">Canales</h1>
        <div className="relative mt-1">
          <Icons.search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar canal o número"
            className="w-full rounded-xl bg-white/8 py-2 pl-9 pr-3 text-[15px] text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          />
        </div>
      </div>

      {list.map(({ group, channels }) => (
        <div key={group} className="mt-5">
          <h2 className="mb-2 px-4 text-[13px] font-bold uppercase tracking-wide text-zinc-500">
            {group}
          </h2>
          <div className="rounded-2xl bg-white/[0.03]">
            {channels.map((c, idx) => {
              const sched = epg.schedule(c, day);
              const now =
                day === 0
                  ? sched.find((p) => p.start <= nowMin && p.start + p.duration > nowMin)
                  : undefined;
              const next = sched.find(
                (p) => p.start > (day === 0 ? nowMin : -1),
              );
              return (
                <button
                  key={c.id}
                  onClick={() => setOpen(c)}
                  className={cn(
                    "flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-white/5",
                    idx !== channels.length - 1 && "border-b border-white/6",
                  )}
                >
                  <span className="w-5 shrink-0 text-[12px] font-semibold tabular-nums text-zinc-600">
                    {c.number}
                  </span>
                  <ChannelLogo channel={c} size={42} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[15px] font-semibold text-white">
                        {c.name}
                      </span>
                      {now?.live && (
                        <span className="animate-live h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
                      )}
                    </div>
                    <div className="truncate text-[12px] text-zinc-500">
                      {now
                        ? `${fmt(now.start, settings.use24)} · ${now.title}`
                        : next
                          ? `A continuación · ${next.title}`
                          : "Sin programación"}
                    </div>
                  </div>
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(c.id);
                    }}
                    className={cn(
                      "grid h-8 w-8 shrink-0 place-items-center rounded-full active:scale-90",
                      settings.favorites.includes(c.id)
                        ? "text-amber-400"
                        : "text-zinc-700",
                    )}
                  >
                    <Icons.star className="h-5 w-5" filled={settings.favorites.includes(c.id)} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}

        <div className="h-8" />
      </div>

      {/* Detalle de canal */}
      <Sheet open={!!open} onClose={() => setOpen(null)}>
        {open && (
          <ChannelDetail
            channel={open}
            day={day}
            setDay={setDay}
            nowMin={nowMin}
            onOpen={(p) => {
              setOpen(null);
              onOpen(p);
            }}
          />
        )}
      </Sheet>
    </div>
  );
}

function ChannelDetail({
  channel,
  day,
  setDay,
  nowMin,
  onOpen,
}: {
  channel: Channel;
  day: number;
  setDay: (d: number) => void;
  nowMin: number;
  onOpen: (p: Program) => void;
}) {
  const { settings, toggleFavorite } = useStore();
  const epg = useEpg();
  const sched = epg.schedule(channel, day);
  const fav = settings.favorites.includes(channel.id);

  return (
    <div className="px-4">
      <div className="flex items-center gap-3 pb-4">
        <ChannelLogo channel={channel} size={56} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[22px] font-bold tracking-tight text-white">
            {channel.name}
          </div>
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

      <div className="no-scrollbar -mx-1 mb-3 flex gap-2 overflow-x-auto">
        {Array.from({ length: 7 }, (_, i) => (
          <button
            key={i}
            onClick={() => setDay(i)}
            className={cn(
              "shrink-0 rounded-lg px-3 py-1.5 text-[12px] font-semibold",
              i === day ? "bg-white text-black" : "bg-white/8 text-zinc-300",
            )}
          >
            {i === 0 ? "Hoy" : i === 1 ? "Mañana" : dayShort(i)}
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-white/[0.03]">
        {sched.map((p) => {
          const live = isNow(p, nowMin, day);
          const st = CATEGORY_STYLE[p.cat];
          return (
            <button
              key={p.id}
              onClick={() => onOpen(p)}
              className={cn(
                "flex w-full gap-3 px-3 py-2.5 text-left active:bg-white/5",
                "border-b border-white/6 last:border-0",
              )}
            >
              <span className="w-[52px] shrink-0 pt-0.5">
                <span
                  className={cn(
                    "block text-[13px] font-bold tabular-nums",
                    live ? "text-red-500" : "text-blue-500",
                  )}
                >
                  {fmt(p.start, settings.use24)}
                </span>
                <span className="block text-[10px] text-zinc-600">
                  {humanDur(p.duration)}
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-white">
                  {p.title}
                </span>
                <span className="mt-0.5 flex items-center gap-1.5">
                  <span className={cn("h-1.5 w-1.5 rounded-full", st.dot)} />
                  <span className={cn("truncate text-[11.5px]", st.fg)}>{p.cat}</span>
                  {live && (
                    <span className="text-[11.5px] font-bold text-red-400">· EN DIRECTO</span>
                  )}
                  {p.isNew && !live && (
                    <span className="text-[11.5px] font-semibold text-blue-400">· NUEVO</span>
                  )}
                </span>
                <Desc p={p} />
              </span>
            </button>
          );
        })}
      </div>

      <div className="h-4" />
    </div>
  );
}

function Desc({ p }: { p: Program }) {
  return (
    <span className="mt-0.5 block line-clamp-2 text-[11.5px] leading-snug text-zinc-500">
      {p.desc}
    </span>
  );
}
