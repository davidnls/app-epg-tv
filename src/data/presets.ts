export type Preset = { name: string; url: string; flag: string; note?: string };

/** Fuentes públicas XMLTV de ejemplo (la app permite cualquier otra URL) */
export const PRESETS: Preset[] = [
  { name: "España", url: "https://iptv-epg.org/files/epg-es.xml.gz", flag: "🇪🇸", note: "iptv-epg.org · 7 MB" },
  { name: "España (epgshare01)", url: "https://epgshare01.online/epgshare01/epg_ripper_ES1.xml.gz", flag: "🇪🇸", note: "epgshare01 · 3 MB" },
  { name: "Portugal", url: "https://iptv-epg.org/files/epg-pt.xml.gz", flag: "🇵🇹" },
  { name: "México", url: "https://iptv-epg.org/files/epg-mx.xml.gz", flag: "🇲🇽" },
  { name: "Argentina", url: "https://iptv-epg.org/files/epg-ar.xml.gz", flag: "🇦🇷" },
  { name: "Colombia", url: "https://iptv-epg.org/files/epg-co.xml.gz", flag: "🇨🇴" },
  { name: "Chile", url: "https://iptv-epg.org/files/epg-cl.xml.gz", flag: "🇨🇱" },
  { name: "Reino Unido", url: "https://iptv-epg.org/files/epg-gb.xml.gz", flag: "🇬🇧" },
  { name: "Francia", url: "https://iptv-epg.org/files/epg-fr.xml.gz", flag: "🇫🇷" },
  { name: "Italia", url: "https://iptv-epg.org/files/epg-it.xml.gz", flag: "🇮🇹" },
  { name: "Alemania", url: "https://iptv-epg.org/files/epg-de.xml.gz", flag: "🇩🇪" },
];

export function nameFromUrl(url: string) {
  try {
    const u = new URL(url);
    const file = u.pathname.split("/").filter(Boolean).pop() || "";
    const base = file.replace(/\.(xml|gz|zip)+$/gi, "").replace(/\.xml$/i, "");
    const known = PRESETS.find((p) => p.url === url);
    if (known) return known.name;
    return `${u.hostname.replace(/^www\./, "")}${base ? " · " + base : ""}`;
  } catch {
    return "Fuente EPG";
  }
}

/** Código que el usuario puede desplegar gratis en Cloudflare Workers */
export const WORKER_CODE = `// Proxy CORS para tu guía de TV (Cloudflare Workers, plan gratuito)
const PERMITIDOS = ["iptv-epg.org", "epgshare01.online"]; // dominios que aceptas

export default {
  async fetch(request) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Expose-Headers": "Content-Length",
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });

    const objetivo = new URL(request.url).searchParams.get("url");
    if (!objetivo) return new Response("Falta ?url=", { status: 400, headers: cors });

    let destino;
    try { destino = new URL(objetivo); } catch { return new Response("URL inválida", { status: 400, headers: cors }); }
    if (!PERMITIDOS.some((d) => destino.hostname === d || destino.hostname.endsWith("." + d))) {
      return new Response("Dominio no permitido", { status: 403, headers: cors });
    }

    const r = await fetch(destino.href, { redirect: "follow" });
    const h = new Headers(r.headers);
    h.delete("set-cookie");
    for (const [k, v] of Object.entries(cors)) h.set(k, v);
    return new Response(r.body, { status: r.status, headers: h });
  },
};`;
