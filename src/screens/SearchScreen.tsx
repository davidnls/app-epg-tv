import { useMemo, useState } from "react";
import { ALL_CATEGORIES, CATEGORY_STYLE } from "@/data/epg";
import { useEpg } from "@/hooks/useEpg";
import { useStore } from "@/hooks/useStore";
import { dayShort } from "@/lib/time";
import type { Program } from "@/types";
import { Icons } from "@/components/ui";
import { ProgramRow } from "@/components/ProgramRow";
import { cn } from "@/utils/cn";

export function SearchScreen({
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
  const { settings, addRecent, update } = useStore();
  const epg = useEpg();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("Todas");
  const [focused, setFocused] = useState(false);

  const all = useMemo(() => epg.allPrograms(day), [day, epg]);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t && cat === "Todas") return [];
    const list = all;
    return list
      .filter((p) => (cat === "Todas" ? true : p.cat === cat))
      .filter((p) => {
        if (!t) return true;
        const ch = epg.channelById(p.channelId)?.name.toLowerCase() ?? "";
        return (
          p.title.toLowerCase().includes(t) ||
          p.cat.toLowerCase().includes(t) ||
          p.desc.toLowerCase().includes(t) ||
          ch.includes(t)
        );
      })
      .sort((a, b) => a.start - b.start)
      .slice(0, 60);
  }, [q, cat, all, epg]);

  const submit = () => addRecent(q);

  return (
    <div className="scroller h-full bg-zinc-950">
      <div className="ios-blur sticky top-0 z-30 border-b border-white/8 px-4 pb-2 pt-1">
        <h1 className="text-[30px] font-bold tracking-tight text-white">Buscar</h1>
        <div className="mt-1 flex items-center gap-2">
          <div className="relative flex-1">
            <Icons.search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              placeholder="Programas, películas, canales…"
              className="w-full rounded-xl bg-white/8 py-2 pl-9 pr-8 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
            {q && (
              <button
                onClick={() => setQ("")}
                className="absolute right-2 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded-full bg-zinc-600"
              >
                <Icons.close className="h-3 w-3 text-white" />
              </button>
            )}
          </div>
          {focused && (
            <button
              onClick={() => {
                setQ("");
                submit();
              }}
              className="text-[15px] font-semibold text-blue-500"
            >
              OK
            </button>
          )}
        </div>

        <div className="no-scrollbar mt-2 flex items-center gap-2 overflow-x-auto">
          <CatChip active={cat === "Todas"} onClick={() => setCat("Todas")} label="Todas" />
          {ALL_CATEGORIES.map((c) => (
            <CatChip
              key={c}
              active={cat === c}
              onClick={() => setCat(c)}
              label={c}
              dot={CATEGORY_STYLE[c].dot}
            />
          ))}
        </div>
      </div>

      {/* Selector de día */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-3">
        {Array.from({ length: 7 }, (_, i) => (
          <button
            key={i}
            onClick={() => setDay(i)}
            className={cn(
              "shrink-0 rounded-lg px-3 py-1.5 text-[12px] font-semibold",
              i === day ? "bg-blue-600 text-white" : "bg-white/8 text-zinc-400",
            )}
          >
            {i === 0 ? "Hoy" : i === 1 ? "Mañana" : dayShort(i)}
          </button>
        ))}
      </div>

      {/* Estado vacío */}
      {!q && cat === "Todas" && (
        <div className="px-4">
          {settings.recent.length > 0 && (
            <div className="mb-5">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[20px] font-bold tracking-tight text-white">
                  Búsquedas recientes
                </h3>
                <button
                  onClick={() => update({ recent: [] })}
                  className="text-[13px] text-zinc-500"
                >
                  Borrar
                </button>
              </div>
              <div className="rounded-2xl bg-white/[0.03]">
                {settings.recent.map((t) => (
                  <button
                    key={t}
                    onClick={() => setQ(t)}
                    className="flex w-full items-center gap-3 border-b border-white/6 px-4 py-2.5 text-left last:border-0 active:bg-white/5"
                  >
                    <Icons.clock className="h-4 w-4 text-zinc-600" />
                    <span className="text-[15px] text-white">{t}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <h3 className="mb-2 text-[20px] font-bold tracking-tight text-white">
            Explorar por temática
          </h3>
          <div className="grid grid-cols-2 gap-3">
            {ALL_CATEGORIES.map((c) => {
              const st = CATEGORY_STYLE[c];
              const count = all.filter((p) => p.cat === c).length;
              return (
                <button
                  key={c}
                  onClick={() => setCat(c)}
                  className="flex items-center gap-2 rounded-2xl bg-white/[0.05] px-3 py-3 text-left active:scale-[0.98]"
                >
                  <span className={cn("h-8 w-1.5 rounded-full", st.dot)} />
                  <span>
                    <span className="block text-[15px] font-semibold text-white">{c}</span>
                    <span className="text-[12px] text-zinc-500">
                      {count} programas · {day === 0 ? "hoy" : dayShort(day)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <h3 className="mb-2 mt-6 text-[20px] font-bold tracking-tight text-white">
            Canales disponibles
          </h3>
          <div className="flex flex-wrap gap-2 pb-6">
            {epg.channels.map((c) => (
              <button
                key={c.id}
                onClick={() => setQ(c.name)}
                className="rounded-full bg-white/8 px-3 py-1.5 text-[12px] font-medium text-zinc-300"
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Resultados */}
      {(q || cat !== "Todas") && (
        <div>
          <div className="px-4 pb-2 text-[13px] text-zinc-500">
            {results.length} resultado{results.length === 1 ? "" : "s"}
            {q && ` para «${q}»`}
          </div>
          <div className="rounded-2xl bg-white/[0.03]">
            {results.map((p) => (
              <div key={p.id} className="border-b border-white/6 last:border-0">
                <ProgramRow program={p} nowMin={nowMin} day={day} onOpen={onOpen} />
              </div>
            ))}
            {results.length === 0 && (
              <div className="px-4 py-8 text-center">
                <div className="text-[15px] font-semibold text-white">Sin resultados</div>
                <p className="mt-1 text-[13px] text-zinc-500">
                  Prueba con otro término o cambia de temática.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="h-8" />
    </div>
  );
}

function CatChip({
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
