/* Exportación a Calendario (.ics) con alarma incluida.
   iOS gestiona esa alarma aunque la app esté cerrada. */

export type IcsItem = {
  uid: string;
  title: string;
  description?: string;
  location?: string;
  start: number; // epoch ms
  end: number; // epoch ms
  lead: number; // minutos de antelación (0 = al empezar)
};

const esc = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Pliega líneas largas a 73 caracteres, como exige RFC 5545 */
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 73) {
    out.push(rest.slice(0, 73));
    rest = " " + rest.slice(73);
  }
  out.push(rest);
  return out.join("\r\n");
}

export function buildIcs(items: IcsItem[]) {
  const stamp = utc(Date.now());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Guia TV//Avisos//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Guía TV · mis avisos",
  ];
  for (const it of items) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${it.uid.replace(/[^A-Za-z0-9|._-]/g, "")}@guia-tv`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${utc(it.start)}`,
      `DTEND:${utc(Math.max(it.end, it.start + 60000))}`,
      `SUMMARY:${esc("📺 " + it.title)}`,
    );
    if (it.location) lines.push(`LOCATION:${esc(it.location)}`);
    if (it.description) lines.push(`DESCRIPTION:${esc(it.description)}`);
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(it.lead > 0 ? `${it.title} empieza en ${it.lead} min` : `${it.title} empieza ahora`)}`,
      `TRIGGER:${it.lead > 0 ? `-PT${it.lead}M` : "PT0S"}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Comparte el .ics con la hoja nativa (iOS: «Añadir a Calendario») o lo descarga */
export async function shareIcs(filename: string, content: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([content], filename, { type: "text/calendar" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: "Guía TV" });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return "downloaded";
}
