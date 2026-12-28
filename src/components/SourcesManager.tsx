import { useRef, useState } from "react";
import { useEpg, type EpgSource, type SourceStatus } from "@/hooks/useEpg";
import { PRESETS, WORKER_CODE } from "@/data/presets";
import type { ProbeResult } from "@/data/live";
import { Icons, Toggle } from "@/components/ui";
import { cn } from "@/utils/cn";

const MB = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const num = (n: number) => n.toLocaleString("es-ES");

function ago(ts: number) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return "hace unos segundos";
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}

function host(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

const PHASE: Record<string, string> = {
  "en cola": "En cola…",
  conexión: "Conectando con el servidor…",
  descarga: "Descargando y analizando…",
  análisis: "Analizando…",
  guardado: "Guardando en el dispositivo…",
  listo: "Listo",
};

/* =============================== principal =============================== */

export function SourcesManager({ onHelp }: { onHelp: () => void }) {
  const epg = useEpg();
  const fileRef = useRef<HTMLInputElement>(null);
  const fileTarget = useRef<string | undefined>(undefined);
  const [showLog, setShowLog] = useState(false);

  const pick = (targetId?: string) => {
    fileTarget.current = targetId;
    fileRef.current?.click();
  };

  const busy = epg.progress.active;
  const active = epg.sources.filter((s) => s.enabled).length;

  return (
    <div className="space-y-3">
      {/* Resumen */}
      <div className="overflow-hidden rounded-2xl bg-white/[0.04]">
        <div className="flex items-center gap-3 px-4 py-3">
          <div
            className={cn(
              "grid h-10 w-10 shrink-0 place-items-center rounded-xl",
              epg.live ? "bg-emerald-500/15 text-emerald-400" : "bg-zinc-700/40 text-zinc-400",
            )}
          >
            <Icons.tv className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold text-white">
              {epg.live ? "EPG real activo" : "Parrilla de demostración"}
            </div>
            <div className="truncate text-[12px] text-zinc-500">
              {epg.live
                ? `${num(epg.summary.channelCount)} canales · ${epg.summary.activeSources} fuente${epg.summary.activeSources === 1 ? "" : "s"}${epg.summary.lastUpdated ? ` · ${ago(epg.summary.lastUpdated)}` : ""}`
                : epg.sources.length
                  ? `${epg.sources.length} fuente${epg.sources.length === 1 ? "" : "s"} sin datos descargados`
                  : "Añade una fuente XMLTV para ver tu guía real"}
            </div>
          </div>
          <button
            onClick={() => epg.refresh()}
            disabled={busy || active === 0}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-semibold active:scale-95 disabled:opacity-40",
              "bg-blue-600 text-white",
            )}
          >
            <Icons.refresh className={cn("h-4 w-4", busy && "animate-spin")} />
            {epg.sources.length > 1 ? "Todas" : "Actualizar"}
          </button>
        </div>
      </div>

      {/* Fuentes */}
      {epg.sources.map((s) => (
        <SourceCard key={s.id} source={s} onPick={() => pick(s.id)} onHelp={onHelp} />
      ))}

      {epg.sources.length === 0 && (
        <div className="rounded-2xl border border-dashed border-white/12 px-4 py-6 text-center">
          <div className="text-[15px] font-semibold text-white">Aún no hay fuentes</div>
          <p className="mx-auto mt-1 max-w-[270px] text-[12.5px] leading-snug text-zinc-500">
            Elige una de la lista de abajo, pega tu propia URL o importa un archivo .xml / .xml.gz.
          </p>
        </div>
      )}

      <AddSource onPick={() => pick()} onHelp={onHelp} />

      {/* Opciones */}
      <div className="overflow-hidden rounded-2xl bg-white/[0.04]">
        <div className="border-b border-white/8 px-4 py-3">
          <div className="mb-1 flex items-center justify-between">
            <label className="text-[12px] font-semibold uppercase tracking-wide text-zinc-500">
              Proxy (para URLs bloqueadas por CORS)
            </label>
            <button onClick={onHelp} className="flex items-center gap-1 text-[12px] font-semibold text-blue-500">
              <Icons.help className="h-3.5 w-3.5" /> Ayuda
            </button>
          </div>
          <input
            value={epg.proxy}
            onChange={(e) => epg.setProxy(e.target.value)}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="https://tu-worker.workers.dev/?url={url}"
            className="w-full rounded-xl bg-black/40 px-3 py-2.5 text-[13px] text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          />
          <p className="mt-1.5 text-[11.5px] leading-snug text-zinc-600">
            Opcional. Primero se intenta la descarga directa y, si falla, se reintenta por este proxy. Usa{" "}
            <span className="text-zinc-400">{"{url}"}</span> donde deba ir la dirección del EPG.
          </p>
        </div>

        <div className="flex items-center gap-3 border-b border-white/8 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="text-[15px] text-white">Actualización diaria</div>
            <div className="text-[12px] text-zinc-500">
              Vuelve a descargar las fuentes activas si tienen más de 12 h o les falta el día de hoy.
            </div>
          </div>
          <Toggle on={epg.autoUpdate} onChange={epg.setAutoUpdate} />
        </div>

        {epg.log.length > 0 && (
          <div className="border-b border-white/8">
            <button
              onClick={() => setShowLog((v) => !v)}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-left active:bg-white/5"
            >
              <span className="flex-1 text-[13px] font-semibold text-zinc-300">Registro de actividad</span>
              <span className="text-[12px] text-zinc-600">{epg.log.length}</span>
              <Icons.chevron className={cn("h-4 w-4 text-zinc-600 transition-transform", showLog && "rotate-90")} />
            </button>
            {showLog && (
              <div className="max-h-44 overflow-y-auto bg-black/40 px-4 py-2">
                {epg.log.map((l, i) => (
                  <div key={i} className="flex gap-2 py-0.5 text-[11px] leading-snug">
                    <span className="shrink-0 tabular-nums text-zinc-600">
                      {new Date(l.t).toLocaleTimeString("es-ES", { hour12: false })}
                    </span>
                    <span
                      className={cn(
                        l.kind === "err" ? "text-red-400" : l.kind === "ok" ? "text-emerald-400" : "text-zinc-400",
                      )}
                    >
                      {l.msg}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex items-start gap-3 px-4 py-3">
          <button
            onClick={epg.clearCache}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-white/8 px-3 py-2 text-[13px] font-semibold text-zinc-300 active:scale-95"
          >
            <Icons.trash className="h-4 w-4 text-red-400" />
            Vaciar caché
          </button>
          <span className="text-[11.5px] leading-snug text-zinc-600">
            Los datos se guardan en este dispositivo (IndexedDB). Las fuentes se conservan.
          </span>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".xml,.gz,.xmltv,application/gzip,application/x-gzip,application/xml,text/xml"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) epg.importFile(f, fileTarget.current);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/* ============================ tarjeta de fuente ============================ */

function SourceCard({
  source: s,
  onPick,
  onHelp,
}: {
  source: EpgSource;
  onPick: () => void;
  onHelp: () => void;
}) {
  const epg = useEpg();
  const st: SourceStatus = epg.status[s.id] ?? { state: "idle" };
  const meta = epg.metas[s.id];
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [name, setName] = useState(s.name);
  const [url, setUrl] = useState(s.url);

  const busy = st.state === "busy";
  const stale = meta && Date.now() - meta.fetchedAt > 24 * 3600000;
  const dot = busy
    ? "bg-blue-500 animate-live"
    : st.state === "error"
      ? "bg-red-500"
      : meta
        ? stale
          ? "bg-amber-400"
          : "bg-emerald-500"
        : "bg-zinc-600";

  const sub = busy
    ? PHASE[st.phase ?? ""] ?? st.phase ?? "Trabajando…"
    : meta
      ? `${num(meta.channelCount)} canales · ${num(meta.slotCount)} programas · ${ago(meta.fetchedAt)}`
      : s.kind === "file"
        ? "Archivo sin cargar"
        : "Sin descargar todavía";

  const ratio = st.total ? Math.min(1, (st.bytes ?? 0) / st.total) : st.ratio ?? 0;

  const save = () => {
    const changedUrl = s.kind === "url" && url.trim() !== s.url;
    epg.updateSource(s.id, { name: name.trim() || s.name, ...(s.kind === "url" ? { url: url.trim() } : {}) });
    setEditing(false);
    if (changedUrl) epg.refresh(s.id);
  };

  return (
    <div className={cn("overflow-hidden rounded-2xl bg-white/[0.04]", !s.enabled && "opacity-70")}>
      <div className="flex items-center gap-3 px-4 py-3">
        <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", dot)} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold text-white">{s.name}</div>
          <div className="truncate text-[12px] text-zinc-500">
            {s.kind === "url" ? host(s.url) : "archivo importado"} · {sub}
          </div>
        </div>
        <Toggle on={s.enabled} onChange={(v) => {
          epg.updateSource(s.id, { enabled: v });
          if (v && !meta && s.kind === "url") epg.refresh(s.id);
        }} />
      </div>

      {busy && (
        <div className="border-t border-white/8 px-4 py-3">
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-semibold text-blue-400">{PHASE[st.phase ?? ""] ?? st.phase}</span>
            <span className="tabular-nums text-zinc-500">
              {st.total ? `${MB(st.bytes ?? 0)} / ${MB(st.total)}` : st.bytes ? MB(st.bytes) : ""}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className={cn(
                "h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-300",
                !st.total && st.phase === "descarga" && "animate-pulse",
              )}
              style={{ width: `${st.total || st.phase !== "descarga" ? Math.max(5, ratio * 100) : 40}%` }}
            />
          </div>
          {st.note && <div className="mt-1.5 text-[11.5px] text-zinc-500">{st.note}</div>}
          <button onClick={epg.abort} className="mt-2 text-[12px] font-semibold text-zinc-400 underline underline-offset-2">
            Cancelar
          </button>
        </div>
      )}

      {st.state === "error" && !busy && (
        <div className="border-t border-white/8 bg-red-500/[0.07] px-4 py-3">
          <div className="flex items-start gap-2">
            <Icons.alert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-semibold text-red-300">{st.error}</div>
              {st.hint && <p className="mt-1 text-[12.5px] leading-snug text-red-200/70">{st.hint}</p>}
              {!!st.attempts?.length && (
                <div className="mt-2 rounded-lg bg-black/30 px-2.5 py-1.5 font-mono text-[10.5px] leading-relaxed text-zinc-400">
                  {st.attempts.map((a, i) => (
                    <div key={i} className="break-words">{a}</div>
                  ))}
                </div>
              )}
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  onClick={onPick}
                  className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[12.5px] font-semibold text-white active:scale-95"
                >
                  <Icons.upload className="h-4 w-4" /> Importar archivo
                </button>
                <button
                  onClick={onHelp}
                  className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-[12.5px] font-semibold text-white active:scale-95"
                >
                  <Icons.help className="h-4 w-4" /> Cómo solucionarlo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {editing && (
        <div className="space-y-2 border-t border-white/8 px-4 py-3">
          <Field label="Nombre" value={name} onChange={setName} placeholder="Nombre de la fuente" />
          {s.kind === "url" && (
            <Field label="URL" value={url} onChange={setUrl} placeholder="https://…xml.gz" mono />
          )}
          <div className="flex gap-2 pt-1">
            <button onClick={save} className="rounded-lg bg-blue-600 px-3.5 py-2 text-[13px] font-semibold text-white active:scale-95">
              Guardar
            </button>
            <button
              onClick={() => {
                setEditing(false);
                setName(s.name);
                setUrl(s.url);
              }}
              className="rounded-lg bg-white/8 px-3.5 py-2 text-[13px] font-medium text-zinc-300"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {confirm ? (
        <div className="flex items-center gap-2 border-t border-white/8 bg-red-500/[0.07] px-4 py-2.5">
          <span className="flex-1 text-[13px] text-red-200">¿Eliminar «{s.name}» y sus datos?</span>
          <button onClick={() => setConfirm(false)} className="rounded-lg bg-white/10 px-3 py-1.5 text-[12.5px] font-medium text-zinc-200">
            No
          </button>
          <button
            onClick={() => void epg.removeSource(s.id)}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-[12.5px] font-semibold text-white active:scale-95"
          >
            Eliminar
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-3 divide-x divide-white/8 border-t border-white/8">
          <CardAction
            icon={<Icons.refresh className={cn("h-4 w-4", busy && "animate-spin")} />}
            label={s.kind === "file" ? "Reimportar" : "Actualizar"}
            disabled={busy}
            onClick={() => (s.kind === "file" ? onPick() : epg.refresh(s.id))}
          />
          <CardAction icon={<Icons.edit className="h-4 w-4" />} label="Editar" onClick={() => setEditing((v) => !v)} />
          <CardAction
            icon={<Icons.trash className="h-4 w-4 text-red-400" />}
            label="Eliminar"
            danger
            onClick={() => setConfirm(true)}
          />
        </div>
      )}
    </div>
  );
}

function CardAction({
  icon,
  label,
  onClick,
  disabled,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex items-center justify-center gap-1.5 py-2.5 text-[12.5px] font-semibold text-blue-500 active:bg-white/5 disabled:opacity-40",
        danger && "text-red-400",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  mono,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  mono?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11.5px] font-semibold uppercase tracking-wide text-zinc-500">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className={cn(
          "w-full rounded-xl bg-black/40 px-3 py-2.5 text-[14px] text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-blue-500/50",
          mono && "text-[13px]",
        )}
      />
    </label>
  );
}

/* ============================ añadir fuente ============================ */

function AddSource({ onPick, onHelp }: { onPick: () => void; onHelp: () => void }) {
  const epg = useEpg();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [probing, setProbing] = useState(false);
  const [result, setResult] = useState<ProbeResult | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const have = new Set(epg.sources.map((s) => s.url));
  const valid = /^https?:\/\/\S+\.\S+/i.test(url.trim());

  const test = async () => {
    if (!valid) return setErr("Escribe una URL válida que empiece por https://");
    setErr(null);
    setResult(null);
    setProbing(true);
    setResult(await epg.probe(url.trim()));
    setProbing(false);
  };

  const add = () => {
    if (!valid) return setErr("Escribe una URL válida que empiece por https://");
    if (have.has(url.trim())) return setErr("Esa URL ya está en tu lista de fuentes");
    const id = epg.addSource({ name, url });
    epg.refresh(id);
    setName("");
    setUrl("");
    setResult(null);
    setErr(null);
  };

  return (
    <div className="overflow-hidden rounded-2xl bg-white/[0.04]">
      <div className="flex items-center gap-2 border-b border-white/8 px-4 py-3">
        <Icons.plus className="h-4 w-4 text-blue-500" />
        <span className="text-[15px] font-semibold text-white">Añadir fuente</span>
      </div>

      <div className="px-4 pb-1 pt-3">
        <div className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-zinc-500">
          Sugeridas
        </div>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {PRESETS.map((p) => {
            const added = have.has(p.url);
            return (
              <button
                key={p.url}
                disabled={added}
                onClick={() => {
                  setUrl(p.url);
                  setName(p.name);
                  setResult(null);
                  setErr(null);
                }}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium",
                  added
                    ? "bg-emerald-500/15 text-emerald-400"
                    : url === p.url
                      ? "bg-white text-black"
                      : "bg-white/8 text-zinc-300",
                )}
              >
                <span>{p.flag}</span>
                {p.name}
                {added && <Icons.check className="h-3.5 w-3.5" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2 px-4 py-3">
        <Field label="Nombre (opcional)" value={name} onChange={setName} placeholder="Ej. Mi guía de España" />
        <Field
          label="URL del EPG (XMLTV .xml o .xml.gz)"
          value={url}
          onChange={(v) => {
            setUrl(v);
            setResult(null);
            setErr(null);
          }}
          placeholder="https://iptv-epg.org/files/epg-es.xml.gz"
          mono
        />
        {err && <p className="text-[12px] font-medium text-red-400">{err}</p>}

        {result && (
          <div
            className={cn(
              "rounded-xl px-3 py-2.5 text-[12.5px] leading-snug",
              result.ok ? "bg-emerald-500/10 text-emerald-300" : "bg-red-500/10 text-red-300",
            )}
          >
            <div className="flex items-start gap-2">
              {result.ok ? <Icons.check className="mt-0.5 h-4 w-4 shrink-0" /> : <Icons.alert className="mt-0.5 h-4 w-4 shrink-0" />}
              <div className="min-w-0">
                <div className="font-semibold">{result.message}</div>
                {!result.ok && result.hint && <p className="mt-1 text-red-200/70">{result.hint}</p>}
                {!result.ok && !!result.attempts.length && (
                  <div className="mt-1.5 font-mono text-[10.5px] text-zinc-400">
                    {result.attempts.map((a, i) => (
                      <div key={i}>{a}</div>
                    ))}
                  </div>
                )}
                {!result.ok && (result.kind === "cors" || result.kind === "proxy" || result.kind === "network") && (
                  <button onClick={onHelp} className="mt-2 font-semibold text-white underline underline-offset-2">
                    Ver cómo solucionarlo
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            onClick={test}
            disabled={probing || !url.trim()}
            className="flex items-center justify-center gap-2 rounded-xl bg-white/8 py-3 text-[14.5px] font-semibold text-white active:scale-[0.98] disabled:opacity-40"
          >
            <Icons.link className={cn("h-4 w-4 text-blue-400", probing && "animate-pulse")} />
            {probing ? "Probando…" : "Probar URL"}
          </button>
          <button
            onClick={add}
            disabled={!url.trim()}
            className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-[14.5px] font-semibold text-white shadow-lg shadow-blue-900/40 active:scale-[0.98] disabled:opacity-40"
          >
            <Icons.download className="h-4 w-4" />
            Añadir
          </button>
        </div>
      </div>

      <button
        onClick={onPick}
        className="flex w-full items-center gap-3 border-t border-white/8 px-4 py-3 text-left active:bg-white/5"
      >
        <Icons.upload className="h-5 w-5 text-blue-400" />
        <span className="flex-1">
          <span className="block text-[14.5px] font-semibold text-white">Importar archivo</span>
          <span className="block text-[12px] text-zinc-500">.xml o .xml.gz desde Archivos · siempre funciona</span>
        </span>
        <Icons.chevron className="h-4 w-4 text-zinc-600" />
      </button>
    </div>
  );
}

/* ============================== guía de ayuda ============================== */

export function ProxyHelp() {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(WORKER_CODE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      /* noop */
    }
  };

  return (
    <div className="space-y-5 px-4 pb-4">
      <div>
        <h2 className="text-[22px] font-bold tracking-tight text-white">¿Por qué no se descarga?</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-zinc-300">
          Safari (y cualquier navegador) impide que una web lea un archivo de <b>otro servidor</b> si ese servidor no lo
          autoriza con la cabecera <span className="font-mono text-[12.5px] text-zinc-400">Access-Control-Allow-Origin</span>{" "}
          (política CORS). Servidores como <span className="text-white">iptv-epg.org</span> y{" "}
          <span className="text-white">epgshare01.online</span> no la envían, así que <b>la URL es correcta</b> pero el
          navegador bloquea la lectura. Los proxies públicos gratuitos están hoy caídos o limitados.
        </p>
      </div>

      <HelpBlock n="1" title="Importar el archivo (siempre funciona)">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Abre la URL del EPG en Safari: se descarga el <span className="font-mono text-[12.5px]">.xml.gz</span> en Archivos → Descargas.</li>
          <li>Vuelve aquí y pulsa <b>Importar archivo</b>; elige el archivo descargado.</li>
          <li>La app lo descomprime y lo lee por partes (cabe aunque pese 45 MB).</li>
        </ol>
      </HelpBlock>

      <HelpBlock n="2" title="Tu propio proxy gratuito (se actualiza solo)">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Crea una cuenta gratis en <span className="text-white">dash.cloudflare.com</span> → Workers &amp; Pages → <b>Create Worker</b>.</li>
          <li>Pulsa <b>Edit code</b>, borra lo que haya y pega este código:</li>
        </ol>
        <div className="relative mt-2">
          <pre className="max-h-48 overflow-auto rounded-xl bg-black/50 p-3 font-mono text-[10.5px] leading-relaxed text-emerald-200/90">
            {WORKER_CODE}
          </pre>
          <button
            onClick={copy}
            className="absolute right-2 top-2 flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1.5 text-[11.5px] font-semibold text-white active:scale-95"
          >
            {copied ? <Icons.check className="h-3.5 w-3.5 text-emerald-400" /> : <Icons.copy className="h-3.5 w-3.5" />}
            {copied ? "Copiado" : "Copiar"}
          </button>
        </div>
        <ol start={3} className="mt-2 list-decimal space-y-1 pl-5">
          <li>Pulsa <b>Deploy</b> y copia la dirección <span className="font-mono text-[12.5px]">https://…workers.dev</span>.</li>
          <li>
            En la app, en <b>Proxy</b>, escribe:
            <div className="mt-1 break-all rounded-lg bg-black/40 px-2.5 py-1.5 font-mono text-[11.5px] text-blue-300">
              https://TU-WORKER.workers.dev/?url={"{url}"}
            </div>
          </li>
          <li>Vuelve a pulsar <b>Actualizar</b>. El código solo acepta los dominios de la lista <span className="font-mono text-[12.5px]">PERMITIDOS</span>; añade los tuyos.</li>
        </ol>
        <p className="mt-2 text-[12px] text-zinc-500">
          El plan gratuito permite 100.000 peticiones al día. El Worker no guarda nada: solo reenvía el archivo añadiendo CORS.
        </p>
      </HelpBlock>

      <HelpBlock n="3" title="Usar una fuente que ya permita CORS">
        <p>
          Cualquier servidor que envíe <span className="font-mono text-[12.5px]">Access-Control-Allow-Origin: *</span>{" "}
          funciona directamente sin proxy (por ejemplo, tu propio hosting o un repositorio público con archivos «raw»).
          Usa <b>Probar URL</b> para comprobarlo antes de añadirla.
        </p>
      </HelpBlock>
    </div>
  );
}

function HelpBlock({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white/[0.04] p-4">
      <div className="mb-2 flex items-center gap-2.5">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-blue-600 text-[12px] font-bold text-white">{n}</span>
        <h3 className="text-[15.5px] font-semibold text-white">{title}</h3>
      </div>
      <div className="text-[13.5px] leading-relaxed text-zinc-300">{children}</div>
    </div>
  );
}
