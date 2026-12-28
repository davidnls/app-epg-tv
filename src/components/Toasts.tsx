import { useEpg } from "@/hooks/useEpg";
import { useNotifier } from "@/hooks/useNotifier";
import { ChannelLogo, Icons } from "@/components/ui";
import { cn } from "@/utils/cn";

/** Banners estilo iOS que bajan desde arriba cuando salta un aviso */
export function Toasts() {
  const { toasts, dismiss, openToast } = useNotifier();
  const epg = useEpg();
  if (!toasts.length) return null;

  return (
    <div className="pointer-events-none absolute inset-x-2 top-[50px] z-[70] flex flex-col gap-2">
      {toasts.map((t) => {
        const ch = t.reminder ? epg.channelById(t.reminder.channelId) : undefined;
        return (
          <div
            key={t.id}
            className="animate-toast pointer-events-auto overflow-hidden rounded-[22px] border border-white/10 bg-zinc-900/95 p-3 shadow-2xl shadow-black/60 backdrop-blur-xl"
          >
            <div className="flex items-center gap-3">
              {ch ? (
                <ChannelLogo channel={ch} size={42} />
              ) : (
                <div className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[22%] bg-gradient-to-br from-blue-500 to-indigo-700">
                  <Icons.bell className="h-5 w-5 text-white" filled />
                </div>
              )}
              <button className="min-w-0 flex-1 text-left" onClick={() => openToast(t)}>
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "text-[11px] font-bold uppercase tracking-wide",
                      t.kind === "now" || t.kind === "late" ? "text-red-400" : t.kind === "soon" ? "text-amber-300" : "text-blue-400",
                    )}
                  >
                    Guía TV
                  </span>
                  <span className="text-[11px] text-zinc-500">ahora</span>
                </div>
                <div className="truncate text-[15px] font-semibold text-white">{t.title}</div>
                <div className="truncate text-[13px] text-zinc-400">{t.body}</div>
              </button>
              <div className="flex flex-col gap-1.5">
                {t.reminder && (
                  <button
                    onClick={() => openToast(t)}
                    className="rounded-full bg-blue-600 px-3 py-1 text-[12px] font-semibold text-white active:scale-95"
                  >
                    Ver
                  </button>
                )}
                <button
                  onClick={() => dismiss(t.id)}
                  className="rounded-full bg-white/10 px-3 py-1 text-[12px] font-medium text-zinc-300 active:scale-95"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
