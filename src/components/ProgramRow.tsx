import { CATEGORY_STYLE } from "@/data/epg";
import { useStore } from "@/hooks/useStore";
import { useEpg } from "@/hooks/useEpg";
import { fmt, humanDur, isNow, progressOf } from "@/lib/time";
import type { Channel, Program } from "@/types";
import { ChannelLogo, Icons } from "@/components/ui";
import { cn } from "@/utils/cn";

export function ProgramRow({
  program,
  nowMin,
  day,
  onOpen,
  showLogo = true,
  showProgress = true,
  right,
}: {
  program: Program;
  nowMin: number;
  day: number;
  onOpen: (p: Program) => void;
  showLogo?: boolean;
  showProgress?: boolean;
  right?: React.ReactNode;
}) {
  const { settings, hasReminder } = useStore();
  const marked = hasReminder(program.id);
  const epg = useEpg();
  const channel: Channel | undefined = epg.channelById(program.channelId);
  const live = isNow(program, nowMin, day);
  const pct = progressOf(program, nowMin) * 100;
  const left = program.start + program.duration - nowMin;
  const until = program.start - nowMin;
  const st = CATEGORY_STYLE[program.cat];

  return (
    <button
      onClick={() => onOpen(program)}
      className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-white/5"
    >
      {showLogo && channel && <ChannelLogo channel={channel} size={42} />}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span
            className={cn(
              "shrink-0 text-[12px] font-bold tabular-nums",
              live ? "text-red-500" : "text-blue-500",
            )}
          >
            {fmt(program.start, settings.use24)}
          </span>
          <span className="truncate text-[15px] font-semibold text-white">{program.title}</span>
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] text-zinc-500">
          {showLogo && channel ? (
            <span className="shrink-0 truncate text-zinc-400">{channel.name}</span>
          ) : null}
          <span className={cn("h-1 w-1 shrink-0 rounded-full", st.dot)} />
          <span className={cn("shrink-0", st.fg)}>{program.cat}</span>
          <span className="shrink-0">·</span>
          <span className="shrink-0">{humanDur(program.duration)}</span>
          {live && <span className="shrink-0 text-red-400">· quedan {left} min</span>}
          {!live && until > 0 && until < 180 && day === 0 && (
            <span className="shrink-0 text-emerald-400">· en {until} min</span>
          )}
        </div>
        {live && showProgress && (
          <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-red-500 to-orange-400"
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
      </div>
      {marked && <Icons.bell className="h-4 w-4 shrink-0 text-amber-300" filled />}
      {right}
    </button>
  );
}
