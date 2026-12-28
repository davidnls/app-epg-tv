import { useState } from "react";
import { useEpg } from "@/hooks/useEpg";
import { useNotifier } from "@/hooks/useNotifier";
import { DEFAULT_NOTIFY, useStore } from "@/hooks/useStore";
import { buildIcs, shareIcs } from "@/lib/ics";
import { dayLabel, fmt, fmtClock, whenLabel } from "@/lib/time";
import { primeAudio } from "@/lib/notify";
import { ChannelLogo, Icons, Row, Sheet, Toggle } from "@/components/ui";
import { ProxyHelp, SourcesManager } from "@/components/SourcesManager";
import { cn } from "@/utils/cn";

const LEADS = [
  { v: 0, label: "Al empezar" },
  { v: 5, label: "5 min" },
  { v: 10, label: "10 min" },
  { v: 15, label: "15 min" },
  { v: 30, label: "30 min" },
];

export function SettingsScreen({
  nowMin,
  onGoChannels,
  onOpenReminder,
}: {
  nowMin: number;
  onGoChannels: () => void;
  onOpenReminder: (programId: string) => void;
}) {
  const { settings, update, updateNotify, toggleFavorite, removeReminder, updateReminder } = useStore();
  const epg = useEpg();
  const notifier = useNotifier();
  const [helpOpen, setHelpOpen] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [calMsg, setCalMsg] = useState<string | null>(null);

  const { info } = notifier;
  const perm = info.permission;
  const needsInstall = info.ios && !info.standalone;

  const runTest = async (delay: number) => {
    primeAudio();
    setTestMsg(delay ? `Aviso de prueba en ${delay} s… puedes bloquear la pantalla.` : null);
    const ok = await notifier.test(delay);
    setTestMsg(
      ok
        ? "Aviso enviado al sistema. Si no lo ves, revisa los Ajustes de notificaciones de iOS."
        : "Mostrado dentro de la app. El sistema no lo entregó (permiso o instalación pendientes).",
    );
    setTimeout(() => setTestMsg(null), 7000);
  };

  const exportAll = async () => {
    const list = settings.reminders.filter((r) => r.end > Date.now());
    if (!list.length) return;
    const ics = buildIcs(
      list.map((r) => ({
        uid: r.programId,
        title: r.title,
        description: r.channelName,
        location: r.channelName,
        start: r.at,
        end: r.end,
        lead: r.lead,
      })),
    );
    const res = await shareIcs("guia-tv-avisos.ics", ics);
    if (res !== "cancelled") setCalMsg(res === "shared" ? "Elige «Calendario» para guardarlos" : "Archivo descargado: ábrelo para añadirlos");
    setTimeout(() => setCalMsg(null), 5000);
  };

  const upcoming = settings.reminders.filter((r) => r.end > Date.now() - 3600000);

  return (
    <div className="relative h-full">
      <div className="scroller absolute inset-0 bg-zinc-950">
        <div className="ios-blur sticky top-0 z-30 border-b border-white/8 px-4 pb-2 pt-1">
          <h1 className="text-[30px] font-bold tracking-tight text-white">Ajustes</h1>
        </div>

        {/* ---------------------------- Fuentes ---------------------------- */}
        <div className="mt-6">
          <h2 className="mb-1 px-4 text-[13px] font-bold uppercase tracking-wide text-zinc-500">Fuentes EPG · XMLTV</h2>
          <p className="mb-3 px-4 text-[12px] leading-snug text-zinc-600">
            Añade todas las que quieras: se combinan en una sola guía. Cada una se descarga, descomprime y se guarda en
            tu iPhone con los logos de los canales.
          </p>
          <div className="mx-4">
            <SourcesManager onHelp={() => setHelpOpen(true)} />
          </div>
        </div>

        {/* ------------------------------ Avisos ------------------------------ */}
        <div className="mt-8">
          <h2 className="mb-1 px-4 text-[13px] font-bold uppercase tracking-wide text-zinc-500">Avisos de inicio</h2>
          <p className="mb-3 px-4 text-[12px] leading-snug text-zinc-600">
            Marca un programa con «Recordarme» en su ficha y te avisaremos cuando empiece.
          </p>

          <div className="mx-4 space-y-3">
            {/* estado de permisos */}
            <div className="overflow-hidden rounded-2xl bg-white/[0.04]">
              <div className="flex items-center gap-3 px-4 py-3">
                <div
                  className={cn(
                    "grid h-10 w-10 shrink-0 place-items-center rounded-xl",
                    perm === "granted" ? "bg-emerald-500/15 text-emerald-400" : perm === "denied" ? "bg-red-500/15 text-red-400" : "bg-amber-500/15 text-amber-300",
                  )}
                >
                  <Icons.bell className="h-5 w-5" filled={perm === "granted"} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold text-white">
                    {perm === "granted"
                      ? "Notificaciones activadas"
                      : perm === "denied"
                        ? "Notificaciones bloqueadas"
                        : perm === "default"
                          ? "Notificaciones sin activar"
                          : needsInstall
                            ? "Requiere instalar la app"
                            : "No disponibles en este navegador"}
                  </div>
                  <div className="text-[12px] text-zinc-500">
                    {perm === "granted"
                      ? "Sonarán aunque la app esté en segundo plano."
                      : perm === "denied"
                        ? "Actívalas en Ajustes de iOS → Notificaciones → Guía TV."
                        : perm === "default"
                          ? "Toca el botón para permitir los avisos."
                          : "Solo verás el banner dentro de la app."}
                  </div>
                </div>
                {perm === "default" && (
                  <button
                    onClick={() => void notifier.enable()}
                    className="shrink-0 rounded-xl bg-blue-600 px-3.5 py-2 text-[13px] font-semibold text-white active:scale-95"
                  >
                    Activar
                  </button>
                )}
              </div>

              {needsInstall && (
                <div className="border-t border-white/8 bg-blue-500/[0.07] px-4 py-3">
                  <div className="mb-1 text-[13px] font-semibold text-blue-300">Instala la app en tu iPhone</div>
                  <ol className="list-decimal space-y-0.5 pl-5 text-[12.5px] leading-snug text-blue-100/70">
                    <li>En Safari toca <b>Compartir</b> <Icons.share className="inline h-3.5 w-3.5 align-text-bottom" />.</li>
                    <li>Elige <b>«Añadir a pantalla de inicio»</b>.</li>
                    <li>Abre Guía TV desde su icono y vuelve aquí a pulsar <b>Activar</b>.</li>
                  </ol>
                  <p className="mt-1.5 text-[11.5px] text-blue-100/50">
                    iOS solo permite notificaciones web a las apps instaladas (iOS 16.4 o superior).
                  </p>
                </div>
              )}
              {!info.secure && (
                <div className="border-t border-white/8 bg-amber-500/10 px-4 py-2.5 text-[12px] text-amber-200">
                  Las notificaciones necesitan que la página se sirva por HTTPS.
                </div>
              )}
            </div>

            {/* preferencias */}
            <div className="overflow-hidden rounded-2xl bg-white/[0.04]">
              <div className="border-b border-white/6 px-4 py-3">
                <div className="mb-2 text-[15px] text-white">Avisar por defecto</div>
                <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
                  {LEADS.map((l) => (
                    <button
                      key={l.v}
                      onClick={() => updateNotify({ lead: l.v })}
                      className={cn(
                        "shrink-0 rounded-full px-3 py-1.5 text-[12.5px] font-semibold",
                        settings.notify.lead === l.v ? "bg-blue-600 text-white" : "bg-white/8 text-zinc-400",
                      )}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
              <Row label="Sonido">
                <Toggle on={settings.notify.sound} onChange={(v) => { primeAudio(); updateNotify({ sound: v }); }} />
              </Row>
              <Row label="Vibración" last>
                <Toggle on={settings.notify.vibrate} onChange={(v) => updateNotify({ vibrate: v })} />
              </Row>
            </div>

            {/* prueba */}
            <div className="rounded-2xl bg-white/[0.04] p-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => void runTest(0)}
                  className="rounded-xl bg-white/8 py-2.5 text-[14px] font-semibold text-white active:scale-[0.98]"
                >
                  Probar ahora
                </button>
                <button
                  onClick={() => void runTest(8)}
                  className="rounded-xl bg-white/8 py-2.5 text-[14px] font-semibold text-white active:scale-[0.98]"
                >
                  Probar en 8 s
                </button>
              </div>
              {testMsg && <p className="mt-2 text-[12px] leading-snug text-zinc-400">{testMsg}</p>}
              <p className="mt-2 text-[11.5px] leading-snug text-zinc-600">
                Limitación de las web apps: el aviso del sistema solo se lanza mientras la app está abierta o recién
                pasada a segundo plano. Para un aviso <b className="text-zinc-400">garantizado con la app cerrada</b>,
                añade el programa al Calendario (icono de calendario en su ficha o el botón de abajo): iOS lo gestiona
                por sí mismo.
              </p>
            </div>

            {/* lista de recordatorios */}
            <div className="overflow-hidden rounded-2xl bg-white/[0.04]">
              <div className="flex items-center gap-2 border-b border-white/8 px-4 py-3">
                <span className="flex-1 text-[15px] font-semibold text-white">
                  Mis avisos <span className="font-normal text-zinc-500">· {upcoming.length}</span>
                </span>
                {upcoming.length > 0 && (
                  <button
                    onClick={exportAll}
                    className="flex items-center gap-1.5 rounded-lg bg-white/8 px-2.5 py-1.5 text-[12.5px] font-semibold text-blue-400 active:scale-95"
                  >
                    <Icons.calendar className="h-4 w-4" /> Calendario
                  </button>
                )}
              </div>
              {calMsg && <div className="border-b border-white/8 px-4 py-2 text-[12px] text-zinc-400">{calMsg}</div>}
              {upcoming.length === 0 && (
                <div className="px-4 py-6 text-center text-[13px] text-zinc-500">
                  Aún no has marcado ningún programa. Abre uno y toca <b className="text-zinc-300">Recordarme</b>.
                </div>
              )}
              {upcoming.map((r, i) => {
                const ch = epg.channelById(r.channelId);
                const state = r.missed ? "Perdido" : r.fired ? "Avisado" : "Pendiente";
                return (
                  <div
                    key={r.programId}
                    className={cn("flex items-center gap-3 px-4 py-2.5", i !== upcoming.length - 1 && "border-b border-white/6")}
                  >
                    {ch ? (
                      <ChannelLogo channel={ch} size={36} />
                    ) : (
                      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[22%] bg-zinc-800 text-zinc-500">
                        <Icons.tv className="h-4 w-4" />
                      </div>
                    )}
                    <button className="min-w-0 flex-1 text-left" onClick={() => onOpenReminder(r.programId)}>
                      <div className="truncate text-[14.5px] font-semibold text-white">{r.title}</div>
                      <div className="truncate text-[12px] text-zinc-500">
                        {r.channelName} · {whenLabel(r.at, settings.use24)} ·{" "}
                        {r.lead ? `${r.lead} min antes` : "al empezar"}
                      </div>
                    </button>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase",
                        r.missed
                          ? "bg-zinc-600/20 text-zinc-400"
                          : r.fired
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-blue-500/15 text-blue-400",
                      )}
                    >
                      {state}
                    </span>
                    <button
                      onClick={() => (r.fired ? updateReminder(r.programId, { fired: false, missed: false }) : removeReminder(r.programId))}
                      title={r.fired ? "Volver a programar" : "Quitar"}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/8 text-zinc-400 active:scale-90"
                    >
                      {r.fired ? <Icons.refresh className="h-4 w-4" /> : <Icons.close className="h-4 w-4" />}
                    </button>
                  </div>
                );
              })}
              {upcoming.some((r) => r.fired) && (
                <button
                  onClick={() => upcoming.filter((r) => r.fired).forEach((r) => removeReminder(r.programId))}
                  className="w-full border-t border-white/8 py-2.5 text-[12.5px] font-semibold text-zinc-400 active:bg-white/5"
                >
                  Limpiar los ya avisados
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ------------------------------ Guía ------------------------------ */}
        <Group title="Guía" footer="El formato de hora afecta a toda la aplicación.">
          <Row label="Formato 24 horas" value={settings.use24 ? "Activado" : "12 horas (AM/PM)"}>
            <Toggle on={settings.use24} onChange={(v) => update({ use24: v })} />
          </Row>
          <Row label="Ver solo mis canales" value={settings.onlyFavorites ? "Favoritos" : "Todos los canales"}>
            <Toggle on={settings.onlyFavorites} onChange={(v) => update({ onlyFavorites: v })} />
          </Row>
          <Row label="Hora local" value={`${fmt(nowMin, settings.use24)} · ${dayLabel(0)}`} last />
        </Group>

        {/* ---------------------------- Favoritos ---------------------------- */}
        <Group title="Mis canales" footer="Los favoritos aparecen primero en la pestaña «Ahora».">
          <Row label={`${settings.favorites.length} canales marcados`} onClick={onGoChannels}>
            <Icons.chevron className="h-4 w-4 text-zinc-600" />
          </Row>
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-3">
            {epg.channels.slice(0, 60).map((c) => (
              <button
                key={c.id}
                onClick={() => toggleFavorite(c.id)}
                className={cn(
                  "flex shrink-0 flex-col items-center gap-1 rounded-xl p-1.5 active:scale-95",
                  settings.favorites.includes(c.id) ? "bg-white/10" : "bg-white/[0.03]",
                )}
              >
                <ChannelLogo channel={c} size={38} />
                <Icons.star
                  className={cn("h-3.5 w-3.5", settings.favorites.includes(c.id) ? "text-amber-400" : "text-zinc-700")}
                  filled={settings.favorites.includes(c.id)}
                />
              </button>
            ))}
          </div>
        </Group>

        {/* ------------------------------ Datos ------------------------------ */}
        <Group
          title="Datos"
          footer={
            epg.live
              ? "Estás viendo la parrilla descargada de tus fuentes XMLTV. Se guarda en este dispositivo."
              : "Sin fuentes con datos: se muestra una parrilla de demostración generada localmente."
          }
        >
          <Row label="Temáticas de canales" value={`${epg.groups.length}`} />
          <Row
            label="Restablecer ajustes"
            onClick={() =>
              update({
                favorites: ["la1", "antena3", "telecinco", "cero", "tdp"],
                reminders: [],
                recent: [],
                onlyFavorites: false,
                use24: true,
                notify: DEFAULT_NOTIFY,
              })
            }
            last
          >
            <Icons.refresh className="h-4 w-4 text-zinc-600" />
          </Row>
        </Group>

        <div className="mt-6 px-4 pb-10 text-center">
          <div className="mx-auto mb-3 h-14 w-14 overflow-hidden rounded-[18px] shadow-lg shadow-blue-900/40">
            <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" className="h-full w-full" />
          </div>
          <div className="text-[17px] font-semibold text-white">Guía TV</div>
          <div className="text-[13px] text-zinc-500">Versión 2.0 · multi-fuente · avisos de inicio</div>
          <p className="mt-3 text-[12px] leading-relaxed text-zinc-600">
            Consulta la programación del día sin encender el televisor. Toca cualquier programa para ver su ficha y
            programar un aviso.
          </p>
          <p className="mt-1 text-[11px] text-zinc-700">Último reloj del sistema: {fmtClock(Date.now(), settings.use24)}</p>
        </div>
      </div>

      <Sheet open={helpOpen} onClose={() => setHelpOpen(false)}>
        <ProxyHelp />
      </Sheet>
    </div>
  );
}

function Group({ title, footer, children }: { title: string; footer?: string; children: React.ReactNode }) {
  return (
    <div className="mt-6">
      <h2 className="mb-2 px-4 text-[13px] font-bold uppercase tracking-wide text-zinc-500">{title}</h2>
      <div className="mx-4 overflow-hidden rounded-2xl bg-white/[0.04]">{children}</div>
      {footer && <p className="mt-2 px-4 text-[12px] leading-relaxed text-zinc-600">{footer}</p>}
    </div>
  );
}
