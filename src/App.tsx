import { useCallback, useEffect, useState } from "react";
import { StoreProvider, useStore } from "@/hooks/useStore";
import { EpgProvider, useEpg } from "@/hooks/useEpg";
import { NotifierProvider, useNotifier } from "@/hooks/useNotifier";
import { useNow, minutesOf, liveClock } from "@/lib/time";
import type { Program, Reminder } from "@/types";
import { StatusBar, TabBar, type TabKey } from "@/components/ui";
import { ProgramSheet } from "@/components/ProgramSheet";
import { Toasts } from "@/components/Toasts";
import { NowScreen } from "@/screens/NowScreen";
import { GuideScreen } from "@/screens/GuideScreen";
import { ChannelsScreen } from "@/screens/ChannelsScreen";
import { SearchScreen } from "@/screens/SearchScreen";
import { SettingsScreen } from "@/screens/SettingsScreen";

export default function App() {
  return (
    <StoreProvider>
      <EpgProvider>
        <Root />
      </EpgProvider>
    </StoreProvider>
  );
}

function Root() {
  const epg = useEpg();
  const { settings } = useStore();
  const [tab, setTab] = useState<TabKey>("now");
  const [day, setDay] = useState(0);
  const [selected, setSelected] = useState<Program | null>(null);

  /** Abre la ficha del programa de un aviso (o va a Ajustes si ya no existe en la guía) */
  const openReminder = useCallback(
    (r: Reminder) => {
      const p = epg.findProgram(r);
      if (p) setSelected(p);
      else setTab("settings");
    },
    [epg.findProgram],
  );

  // Si la app se abrió tocando una notificación (?open=idPrograma)
  useEffect(() => {
    if (!epg.ready) return;
    const id = new URLSearchParams(location.search).get("open");
    if (!id) return;
    const r = settings.reminders.find((x) => x.programId === id);
    if (r) openReminder(r);
    history.replaceState(null, "", location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [epg.ready]);

  return (
    <NotifierProvider onOpen={openReminder}>
      <PhoneShell
        tab={tab}
        setTab={setTab}
        day={day}
        setDay={setDay}
        selected={selected}
        setSelected={setSelected}
        openReminder={openReminder}
      />
    </NotifierProvider>
  );
}

function PhoneShell({
  tab,
  setTab,
  day,
  setDay,
  selected,
  setSelected,
  openReminder,
}: {
  tab: TabKey;
  setTab: (t: TabKey) => void;
  day: number;
  setDay: (d: number) => void;
  selected: Program | null;
  setSelected: (p: Program | null) => void;
  openReminder: (r: Reminder) => void;
}) {
  const { settings } = useStore();
  const notifier = useNotifier();
  const now = useNow(15000);
  const nowMin = minutesOf(now);

  const openProgram = (p: Program) => setSelected(p);

  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-[radial-gradient(ellipse_at_30%_20%,#1e3a8a_0%,#0b0b10_55%,#050507_100%)] sm:p-8">
      <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-zinc-950 sm:h-[min(860px,calc(100dvh_-_2.5rem))] sm:w-[400px] sm:rounded-[3.1rem] sm:border-[11px] sm:border-black sm:shadow-[0_50px_100px_-20px_rgba(0,0,0,0.9),0_0_0_1px_rgba(255,255,255,0.08)]">
        {/* Isla dinámica */}
        <div className="absolute left-1/2 top-[9px] z-50 hidden h-[30px] w-[104px] -translate-x-1/2 items-center justify-end rounded-full bg-black pr-3 sm:flex">
          <span className="h-2 w-2 rounded-full bg-zinc-800 ring-1 ring-white/10" />
        </div>

        <StatusBar time={liveClock(now, settings.use24)} />

        <div className="relative min-h-0 flex-1">
          <div key={tab} className="animate-push h-full">
            {tab === "now" && (
              <NowScreen
                now={now}
                nowMin={nowMin}
                onOpen={openProgram}
                onGoGuide={() => setTab("guide")}
                onGoChannels={() => setTab("channels")}
                onGoSettings={() => setTab("settings")}
              />
            )}
            {tab === "guide" && (
              <GuideScreen
                day={day}
                setDay={setDay}
                nowMin={nowMin}
                onOpen={openProgram}
                onOpenChannelList={() => setTab("channels")}
                onOpenSettings={() => setTab("settings")}
              />
            )}
            {tab === "channels" && (
              <ChannelsScreen day={day} setDay={setDay} nowMin={nowMin} onOpen={openProgram} />
            )}
            {tab === "search" && (
              <SearchScreen day={day} setDay={setDay} nowMin={nowMin} onOpen={openProgram} />
            )}
            {tab === "settings" && (
              <SettingsScreen
                nowMin={nowMin}
                onGoChannels={() => setTab("channels")}
                onOpenReminder={(id) => {
                  const r = settings.reminders.find((x) => x.programId === id);
                  if (r) openReminder(r);
                }}
              />
            )}
          </div>
        </div>

        <TabBar active={tab} onChange={setTab} badges={{ now: notifier.pending }} />

        <ProgramSheet
          program={selected}
          nowMin={nowMin}
          day={selected?.day ?? 0}
          onClose={() => setSelected(null)}
          onSwitch={(p) => setSelected(p)}
        />

        <Toasts />
      </div>
    </div>
  );
}
