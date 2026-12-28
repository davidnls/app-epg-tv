import { useEffect, useRef, useState } from "react";
import { cn } from "@/utils/cn";
import type { Channel } from "@/types";

/* ------------------------------ Iconos ------------------------------ */
type IProps = { className?: string };
const base = "h-6 w-6";

export const Icons = {
  tv: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <rect x="2.5" y="4" width="19" height="13" rx="2.5" />
      <path d="M8 21h8M12 17v4M9.5 4 12 1.5 14.5 4" />
    </svg>
  ),
  guide: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4.5" width="18" height="16" rx="3" />
      <path d="M3 9.5h18M8 4.5v5M16 4.5v5" />
      <path d="M7 13.5h4M7 16.5h7M14 13.5h3" />
    </svg>
  ),
  channels: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="8" height="8" rx="2.2" />
      <rect x="13" y="3" width="8" height="8" rx="2.2" />
      <rect x="3" y="13" width="8" height="8" rx="2.2" />
      <rect x="13" y="13" width="8" height="8" rx="2.2" />
    </svg>
  ),
  search: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7" />
      <path d="m16.5 16.5 4 4" />
    </svg>
  ),
  gear: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v2.2M12 19.3v2.2M4.2 7.4l1.9 1.1M17.9 15.5l1.9 1.1M4.2 16.6l1.9-1.1M17.9 8.5l1.9-1.1" />
    </svg>
  ),
  star: ({ className, filled }: IProps & { filled?: boolean }) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3.5l2.7 5.6 6.1.8-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.9l6.1-.8z" />
    </svg>
  ),
  bell: ({ className, filled }: IProps & { filled?: boolean }) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 15V10a6 6 0 1 0-12 0v5l-1.5 3h15L18 15z" />
      <path d="M10 21h4" />
    </svg>
  ),
  chevron: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="m9 5 7 7-7 7" />
    </svg>
  ),
  clock: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3.2 2" />
    </svg>
  ),
  share: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 15V3.5M8.5 7 12 3.5 15.5 7" />
      <path d="M6 12H4.5v8.5h15V12H18" />
    </svg>
  ),
  close: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  ),
  play: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="currentColor">
      <path d="M8 5.2v13.6L19 12z" />
    </svg>
  ),
  refresh: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 12a8 8 0 1 1-2.6-5.9" />
      <path d="M20 3.5V8h-4.5" />
    </svg>
  ),
  download: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3.5v11M8 11l4 3.5 4-3.5" />
      <path d="M4.5 18.5h15" />
    </svg>
  ),
  upload: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20V9M8 12.5 12 8.5l4 4" />
      <path d="M4.5 4.5h15" />
    </svg>
  ),
  link: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.5 13.5a4 4 0 0 0 5.7 0l2.3-2.3a4 4 0 0 0-5.7-5.7l-1.2 1.2" />
      <path d="M13.5 10.5a4 4 0 0 0-5.7 0l-2.3 2.3a4 4 0 1 0 5.7 5.7l1.2-1.2" />
    </svg>
  ),
  trash: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 7h15M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 10.5v6M14 10.5v6" />
    </svg>
  ),
  alert: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5V13M12 16.2v.3" />
    </svg>
  ),
  calendar: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4M12 13.2v4.6M9.7 15.5h4.6" />
    </svg>
  ),
  plus: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={2.3} strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
  check: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  ),
  edit: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </svg>
  ),
  copy: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5" />
      <path d="M15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5" />
    </svg>
  ),
  help: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.6 2.6 0 1 1 3.6 2.4c-.7.4-1.1.9-1.1 1.7M12 17v.2" />
    </svg>
  ),
  filter: ({ className }: IProps) => (
    <svg viewBox="0 0 24 24" className={cn(base, className)} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 6h16M7 12h10M10 18h4" />
    </svg>
  ),
};

/* --------------------------- Logo de canal --------------------------- */
export function ChannelLogo({
  channel,
  size = 44,
  className,
}: {
  channel: Channel;
  size?: number;
  className?: string;
}) {
  const [img, setImg] = useState<{ src?: string; broken: boolean }>({
    src: channel.icon,
    broken: false,
  });
  if (img.src !== channel.icon) setImg({ src: channel.icon, broken: false });
  const broken = img.broken;
  if (channel.icon && !broken) {
    return (
      <img
        src={channel.icon}
        alt={channel.name}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImg({ src: channel.icon, broken: true })}
        className={cn(
          "shrink-0 rounded-[22%] bg-white/95 object-contain p-[10%] shadow-lg shadow-black/40",
          className,
        )}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      className={cn(
        "relative shrink-0 grid place-items-center rounded-[22%] font-bold tracking-tight text-white shadow-lg shadow-black/40",
        className,
      )}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(150deg, ${channel.brand[0]}, ${channel.brand[1]})`,
        fontSize: size * 0.32,
      }}
    >
      <span className="drop-shadow-sm">{channel.short}</span>
      {channel.quality === "UHD" && (
        <span
          className="absolute -bottom-1 -right-1 rounded-full bg-black/80 px-1 font-semibold text-[7px] leading-[11px] text-white ring-1 ring-white/20"
          style={{ fontSize: size * 0.17 }}
        >
          4K
        </span>
      )}
    </div>
  );
}

/* ------------------------------ StatusBar ---------------------------- */
export function StatusBar({ time }: { time: string }) {
  return (
    <div className="relative z-40 flex h-[52px] shrink-0 items-end justify-between px-7 pb-1 text-white">
      <span className="w-20 text-center text-[15px] font-semibold tabular-nums">{time}</span>
      <div className="flex items-center gap-1.5">
        <svg width="18" height="12" viewBox="0 0 18 12" className="fill-current">
          <rect x="0" y="8" width="3" height="4" rx="1" />
          <rect x="4.5" y="6" width="3" height="6" rx="1" />
          <rect x="9" y="3.5" width="3" height="8.5" rx="1" />
          <rect x="13.5" y="1" width="3" height="11" rx="1" opacity="0.4" />
        </svg>
        <svg width="16" height="12" viewBox="0 0 16 12" className="fill-current">
          <path d="M8 11.2 5.6 8.8a3.4 3.4 0 0 1 4.8 0L8 11.2Zm0-4.6a6 6 0 0 0-4.3 1.8L2 6.7a8.5 8.5 0 0 1 12 0l-1.7 1.7A6 6 0 0 0 8 6.6Zm0-4.4c-2.7 0-5.3 1-7.2 3L-.8 3.7A11.4 11.4 0 0 1 8 .1c3.4 0 6.6 1.3 8.8 3.6L15.2 5.2A10 10 0 0 0 8 2.2Z" />
        </svg>
        <div className="flex items-center">
          <div className="relative h-[11px] w-[23px] rounded-[3.5px] border-[1.5px] border-white/45 p-[1.5px]">
            <div className="h-full w-[72%] rounded-[1.5px] bg-white" />
          </div>
          <div className="ml-[1px] h-[4px] w-[1.5px] rounded-r bg-white/45" />
        </div>
      </div>
    </div>
  );
}

/* -------------------------------- TabBar ----------------------------- */
export type TabKey = "now" | "guide" | "channels" | "search" | "settings";

export function TabBar({
  active,
  onChange,
  badges,
}: {
  active: TabKey;
  onChange: (k: TabKey) => void;
  badges?: Partial<Record<TabKey, number>>;
}) {
  const items: { key: TabKey; label: string; icon: (p: IProps) => React.ReactNode }[] = [
    { key: "now", label: "Ahora", icon: Icons.tv },
    { key: "guide", label: "Guía", icon: Icons.guide },
    { key: "channels", label: "Canales", icon: Icons.channels },
    { key: "search", label: "Buscar", icon: Icons.search },
    { key: "settings", label: "Ajustes", icon: Icons.gear },
  ];
  return (
    <div className="ios-blur relative z-40 shrink-0 border-t border-white/10">
      <div className="flex h-[54px] items-stretch px-1">
        {items.map((it) => {
          const on = active === it.key;
          return (
            <button
              key={it.key}
              onClick={() => onChange(it.key)}
              className="relative flex flex-1 flex-col items-center justify-center gap-0.5 active:scale-90 transition-transform"
            >
              <span className={cn("relative", on ? "text-blue-500" : "text-zinc-500")}>
                <it.icon className="h-[26px] w-[26px]" />
                {!!badges?.[it.key] && (
                  <span className="absolute -right-2.5 -top-1 min-w-[16px] rounded-full bg-red-500 px-1 text-[10px] font-bold leading-4 text-white">
                    {badges[it.key]}
                  </span>
                )}
              </span>
              <span
                className={cn(
                  "text-[10px] font-medium",
                  on ? "text-blue-500" : "text-zinc-500",
                )}
              >
                {it.label}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mx-auto mb-1.5 h-[5px] w-[134px] rounded-full bg-white/35" />
    </div>
  );
}

/* --------------------------- Sheet (bottom) -------------------------- */
export function Sheet({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setDrag(0);
      start.current = null;
    }
  }, [open]);

  if (!open) return null;

  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end">
      <div className="animate-fade absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        className="animate-sheet relative flex max-h-[88%] flex-col overflow-hidden rounded-t-[14px] bg-zinc-950 text-white shadow-2xl"
        style={{ transform: drag > 0 ? `translateY(${drag}px)` : undefined }}
      >
        <div
          className="flex h-8 shrink-0 cursor-grab items-center justify-center"
          onPointerDown={(e) => {
            start.current = e.clientY;
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (start.current !== null) setDrag(Math.max(0, e.clientY - start.current));
          }}
          onPointerUp={() => {
            if (drag > 90) onClose();
            else setDrag(0);
            start.current = null;
          }}
        >
          <div className="h-[5px] w-9 rounded-full bg-zinc-600" />
        </div>
        <div className="scroller min-h-0 flex-1 pb-8">{children}</div>
      </div>
    </div>
  );
}

/* ------------------------------ Controles ---------------------------- */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className="relative flex rounded-[10px] bg-zinc-800/90 p-[2px]">
      <div
        className="absolute inset-y-[2px] rounded-[8px] bg-zinc-600 shadow transition-all duration-200"
        style={{ width: `calc(${100 / options.length}% - 4px)`, left: `calc(${(idx * 100) / options.length}% + 2px)` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "relative z-10 flex-1 truncate px-1 py-[6px] text-[11.5px] font-semibold transition-colors",
            o.value === value ? "text-white" : "text-zinc-400",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!on)}
      className={cn(
        "relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200",
        on ? "bg-blue-600" : "bg-zinc-700",
      )}
    >
      <span
        className={cn(
          "absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-all duration-200",
          on ? "left-[22px]" : "left-[2px]",
        )}
      />
    </button>
  );
}

export function Row({
  icon,
  label,
  value,
  children,
  onClick,
  last,
}: {
  icon?: React.ReactNode;
  label: string;
  value?: string;
  children?: React.ReactNode;
  onClick?: () => void;
  last?: boolean;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 px-4 py-[11px] text-left",
        !last && "border-b border-white/6",
        onClick && "active:bg-white/5",
      )}
    >
      {icon && <span className="grid h-7 w-7 place-items-center rounded-lg text-white">{icon}</span>}
      <span className="flex-1 text-[16px] text-white">{label}</span>
      {value && <span className="text-[15px] text-zinc-500">{value}</span>}
      {children}
      {onClick && !children && <Icons.chevron className="h-4 w-4 text-zinc-600" />}
    </Tag>
  );
}

/* ---------------------------- Encabezado ----------------------------- */
export function ScreenHeader({
  title,
  large,
  children,
}: {
  title: string;
  large?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="ios-blur sticky top-0 z-30 border-b border-white/8">
      <div className="px-4 pt-1">
        <h1 className={cn("font-bold text-white", large ? "text-[30px] tracking-tight" : "text-[19px]")}>
          {large ?? title}
        </h1>
        {children}
      </div>
    </div>
  );
}
