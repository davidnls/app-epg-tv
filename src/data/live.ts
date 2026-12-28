import { Inflate } from "pako";
import type { Category, Channel, Program } from "@/types";
import { dayKey } from "@/lib/time";

/* ==================================================================== *
 *  Motor XMLTV en STREAMING
 *  descarga → gunzip → parseo incremental → solo se guardan los días útiles
 *  (un EPG de 45 MB de XML nunca se carga entero en memoria)
 * ==================================================================== */

export type LiveChannel = {
  id: string;
  name: string;
  icon?: string;
  num?: number;
  groups: string[];
};

export type LiveSlot = {
  ch: string;
  s: number; // epoch ms inicio
  e: number; // epoch ms fin
  t: string; // título
  d?: string; // descripción
  c?: string; // categorías unidas con " | "
  r?: string; // clasificación por edad
  st?: string; // subtítulo
  sn?: number; // temporada
  ep?: number; // episodio
  live?: boolean;
  isNew?: boolean;
};

export type LiveDay = { key: string; sourceId: string; date: string; slots: LiveSlot[] };

export type CachedState = {
  sourceId: string;
  url: string;
  fetchedAt: number;
  bytes: number;
  gzipped: boolean;
  via: string;
  channelCount: number;
  slotCount: number;
  totalSeen: number;
  dates: string[];
  channels: LiveChannel[];
};

export type FetchProgress = {
  phase: "conexión" | "descarga" | "análisis" | "guardado" | "listo";
  bytes?: number;
  total?: number;
  ratio?: number;
  note?: string;
};

/* ------------------------------ errores ------------------------------ */

export type EpgErrorKind =
  | "cors"
  | "network"
  | "http"
  | "html"
  | "format"
  | "mixed"
  | "gzip"
  | "empty"
  | "timeout"
  | "abort"
  | "proxy";

export class EpgError extends Error {
  kind: EpgErrorKind;
  hint: string;
  attempts: string[];
  constructor(kind: EpgErrorKind, message: string, hint = "", attempts: string[] = []) {
    super(message);
    this.kind = kind;
    this.hint = hint;
    this.attempts = attempts;
  }
}

const HINTS: Record<EpgErrorKind, string> = {
  cors:
    "El servidor responde, pero no permite que una web lea el archivo (bloqueo CORS). Es una limitación del navegador, no un fallo de la URL. Solución: importa el archivo descargado o usa tu propio proxy.",
  network:
    "No se pudo conectar con el servidor. Revisa la URL, tu conexión o si el servidor está caído.",
  http: "El servidor respondió con un error. Comprueba que la dirección es exacta.",
  html: "El servidor devolvió una página web en lugar del XMLTV (enlace roto, proxy bloqueado o pide inicio de sesión).",
  format: "El contenido descargado no es un XMLTV válido (<tv>…</tv>).",
  mixed: "La app va por HTTPS y esa URL es HTTP: el navegador bloquea contenido mixto. Usa la versión https:// de la URL.",
  gzip: "El archivo .gz está dañado o incompleto. Vuelve a descargarlo.",
  empty: "El archivo es válido pero no contiene canales o programas para los próximos días.",
  timeout: "El servidor tardó demasiado en responder o la descarga se quedó parada.",
  abort: "Operación cancelada.",
  proxy: "El proxy configurado no respondió bien. Revisa su dirección o prueba sin proxy.",
};

export const errorHint = (k: EpgErrorKind) => HINTS[k];

/* --------------------------- utilidades --------------------------- */

const yieldUI = () => new Promise<void>((r) => setTimeout(r, 0));

export function minutesLocal(ms: number) {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

/** 20240501120000 +0200  |  20240501T120000Z  →  epoch ms */
export function parseXmltvDate(input: string): number {
  const s = (input || "").trim();
  const m =
    /^(\d{4})-?(\d{2})-?(\d{2})[T_ ]?(\d{2})?:?(\d{2})?:?(\d{2})?\s*([Zz]|[+-]\d{2}:?\d{2})?$/.exec(s);
  if (!m) return NaN;
  const asUTC = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  const zone = m[7];
  if (!zone || zone === "Z" || zone === "z") return asUTC;
  const sign = zone[0] === "-" ? -1 : 1;
  const digits = zone.slice(1).replace(":", "");
  const off = (+digits.slice(0, 2) * 60 + +digits.slice(2, 4)) * 60000;
  return asUTC - sign * off;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "…",
  ndash: "–",
  mdash: "—",
  aacute: "á",
  eacute: "é",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  uuml: "ü",
  Aacute: "Á",
  Eacute: "É",
  Iacute: "Í",
  Oacute: "Ó",
  Uacute: "Ú",
  ntilde: "ñ",
  Ntilde: "Ñ",
};

function decode(text: string) {
  if (!text) return "";
  let t = text;
  if (t.includes("<![CDATA[")) t = t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  if (t.includes("&")) {
    t = t
      .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
      .replace(/&([a-zA-Z]+);/g, (all, name) => ENTITIES[name] ?? all);
  }
  return t.replace(/\s+/g, " ").trim();
}

/** Atributo de una etiqueta de apertura (expresiones precompiladas: se llama 200 000 veces) */
const ATTR_RE: Record<string, RegExp> = {};
function attr(open: string, name: string): string | undefined {
  const re = (ATTR_RE[name] ||= new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
  const m = re.exec(open);
  if (!m) return undefined;
  const v = m[1] ?? m[2] ?? "";
  return v.includes("&") ? decode(v) : v;
}

function nameEnd(block: string, i: number, len: number) {
  const c = block.charCodeAt(i + len);
  return c === 62 || c === 32 || c === 10 || c === 9 || c === 13 || c === 47;
}

/** Contenido de la primera etiqueta <name>…</name> */
function inner(block: string, name: string): string | undefined {
  const o = `<${name}`;
  let i = block.indexOf(o);
  while (i >= 0 && !nameEnd(block, i, o.length)) i = block.indexOf(o, i + 1);
  if (i < 0) return undefined;
  const gt = block.indexOf(">", i);
  if (gt < 0 || block.charCodeAt(gt - 1) === 47) return "";
  const end = block.indexOf(`</${name}>`, gt);
  if (end < 0) return undefined;
  return decode(block.slice(gt + 1, end));
}

/** Todas las etiquetas <name …>…</name> (texto + etiqueta de apertura) */
function innerAll(block: string, name: string): { open: string; text: string }[] {
  const out: { open: string; text: string }[] = [];
  const o = `<${name}`;
  let i = block.indexOf(o);
  while (i >= 0) {
    if (nameEnd(block, i, o.length)) {
      const gt = block.indexOf(">", i);
      if (gt < 0) break;
      const open = block.slice(i, gt + 1);
      if (block.charCodeAt(gt - 1) !== 47) {
        const end = block.indexOf(`</${name}>`, gt);
        if (end < 0) break;
        const text = decode(block.slice(gt + 1, end));
        if (text) out.push({ open, text });
        i = block.indexOf(o, end);
        continue;
      }
      i = block.indexOf(o, gt);
      continue;
    }
    i = block.indexOf(o, i + 1);
  }
  return out;
}

/* ===================== PARSER INCREMENTAL XMLTV ===================== */

export class XmltvStream {
  channels: LiveChannel[] = [];
  slots: LiveSlot[] = [];
  seen = 0;
  checked = false;
  private buf = "";
  private head = "";

  constructor(private win: { min: number; max: number }) {}

  push(text: string) {
    if (!text) return;
    if (!this.checked) {
      this.head += text;
      if (this.head.length < 300 && !/<channel[\s>]|<programme[\s>]/.test(this.head)) {
        this.buf += text;
        return;
      }
      this.verifyRoot(this.head);
      this.checked = true;
      this.head = "";
    }
    this.buf += text;
    this.drain();
  }

  end() {
    if (!this.checked) this.verifyRoot(this.head || this.buf);
    this.drain();
  }

  private verifyRoot(sample: string) {
    const s = sample.replace(/^\uFEFF/, "").trimStart();
    if (/^<!doctype html|^<html|^<head|^<body/i.test(s)) throw new EpgError("html", "HTML recibido");
    if (/^[{[]/.test(s)) {
      let detail = s.slice(0, 140).replace(/\s+/g, " ");
      try {
        const j = JSON.parse(s.slice(0, 2000)) as Record<string, unknown>;
        detail = String(j.error || j.message || j.detail || detail);
      } catch {
        /* JSON truncado */
      }
      throw new EpgError("html", `Respuesta JSON del servidor/proxy: ${detail}`);
    }
    if (!/<tv[\s>]|<\?xml|<channel[\s>]|<programme[\s>]/i.test(s)) {
      throw new EpgError("format", `No parece XMLTV. Empieza por: «${s.slice(0, 60).replace(/\s+/g, " ")}»`);
    }
  }

  private drain() {
    const b = this.buf;
    let pos = 0;
    let keep = 0; // desde dónde se conserva el búfer para el siguiente trozo
    for (;;) {
      const ci = b.indexOf("<channel", pos);
      const pi = b.indexOf("<programme", pos);
      if (ci < 0 && pi < 0) {
        // sin más etiquetas: solo se guarda el final por si hay una etiqueta a medias
        keep = Math.max(pos, b.length - 24);
        break;
      }
      const prog = pi >= 0 && (ci < 0 || pi < ci);
      const at = prog ? pi : ci;
      const nameLen = prog ? 10 : 8;
      if (at + nameLen >= b.length) {
        keep = at; // aún no sabemos qué carácter sigue al nombre de la etiqueta
        break;
      }
      if (!nameEnd(b, at, nameLen)) {
        pos = at + nameLen; // p. ej. <channels> o <programmes>
        continue;
      }
      const gt = b.indexOf(">", at);
      if (gt < 0) {
        keep = at;
        break;
      }
      if (b.charCodeAt(gt - 1) === 47) {
        pos = gt + 1; // <programme …/> vacío
        continue;
      }
      const closeTag = prog ? "</programme>" : "</channel>";
      const end = b.indexOf(closeTag, gt);
      if (end < 0) {
        keep = at; // falta el resto del bloque: se espera al siguiente trozo
        break;
      }
      const block = b.slice(at, end);
      if (prog) this.programme(block);
      else this.channel(block);
      pos = end + closeTag.length;
    }
    this.buf = keep >= b.length ? "" : b.slice(keep);
  }

  private channel(block: string) {
    const gt = block.indexOf(">");
    const id = attr(block.slice(0, gt + 1), "id");
    if (!id) return;
    const names = innerAll(block, "display-name").map((n) => n.text);
    const icon = innerAll(block + "</icon>", "icon");
    let src: string | undefined;
    const im = /<icon\b[^>]*>/i.exec(block);
    if (im) src = attr(im[0], "src");
    void icon;
    const lcn = inner(block, "lcn");
    this.channels.push({
      id,
      name: names[0] || id,
      icon: src || undefined,
      num: lcn && /^\d+$/.test(lcn) ? +lcn : undefined,
      groups: innerAll(block, "category").map((c) => c.text),
    });
  }

  private programme(block: string) {
    this.seen++;
    const gt = block.indexOf(">");
    const open = block.slice(0, gt + 1);
    const ch = attr(open, "channel");
    const sr = attr(open, "start");
    if (!ch || !sr) return;
    const s = parseXmltvDate(sr);
    if (Number.isNaN(s)) return;
    const er = attr(open, "stop");
    let e = er ? parseXmltvDate(er) : NaN;
    if (Number.isNaN(e) || e <= s) e = s + 30 * 60000;
    // filtro temprano: lo que cae fuera de la ventana ni se analiza
    if (e <= this.win.min || s >= this.win.max) return;

    const cats = innerAll(block, "category").map((c) => c.text);
    let sn: number | undefined;
    let ep: number | undefined;
    for (const n of innerAll(block, "episode-num")) {
      if (/xmltv_ns/i.test(n.open)) {
        const p = n.text.split(".");
        const a = parseInt(p[0], 10);
        const b = parseInt(p[1], 10);
        if (!Number.isNaN(a)) sn = a + 1;
        if (!Number.isNaN(b)) ep = b + 1;
      } else {
        const m = /S(\d+)\s*E(\d+)/i.exec(n.text);
        if (m) {
          sn = +m[1];
          ep = +m[2];
        }
      }
    }
    const ratingBlock = inner(block, "rating");
    const desc = inner(block, "desc");
    this.slots.push({
      ch,
      s,
      e,
      t: inner(block, "title") || "Sin título",
      d: desc ? desc.slice(0, 420) : undefined,
      c: cats.length ? cats.slice(0, 4).join(" | ") : undefined,
      r: ratingBlock ? (inner(ratingBlock.includes("<") ? ratingBlock : `<value>${ratingBlock}</value>`, "value") ?? ratingBlock) : undefined,
      st: inner(block, "sub-title") || undefined,
      sn,
      ep,
      live: /<live\b/i.test(block) || undefined,
      isNew: /<new\s*\/?>/i.test(block) || undefined,
    });
  }
}

/* ============ lectura de bytes (gzip o texto) → parser ============ */

const gzMsg = (m?: string) =>
  !m || /buffer error|unexpected end/i.test(m)
    ? "Descarga incompleta: el archivo .gz está cortado"
    : `Archivo gzip dañado (${m})`;

async function pump(
  chunks: AsyncIterable<Uint8Array>,
  parser: XmltvStream,
  onBytes: (n: number) => void,
  stopEarly: () => boolean,
): Promise<{ bytes: number; gzipped: boolean; stopped: boolean }> {
  const dec = new TextDecoder("utf-8");
  let gz: boolean | null = null;
  let inflator: Inflate | null = null;
  let carry: Uint8Array | null = null;
  let bytes = 0;
  let last = performance.now();
  let stopped = false;

  const feed = (chunk: Uint8Array) => {
    if (gz) {
      inflator!.push(chunk, false);
      if (inflator!.err) throw new EpgError("gzip", gzMsg(inflator!.msg));
    } else parser.push(dec.decode(chunk, { stream: true }));
  };

  for await (let chunk of chunks) {
    bytes += chunk.length;
    onBytes(bytes);
    if (carry) {
      const merged = new Uint8Array(carry.length + chunk.length);
      merged.set(carry);
      merged.set(chunk, carry.length);
      chunk = merged;
      carry = null;
    }
    if (gz === null) {
      if (chunk.length < 2) {
        carry = chunk;
        continue;
      }
      gz = chunk[0] === 0x1f && chunk[1] === 0x8b;
      if (gz) {
        inflator = new Inflate();
        inflator.onData = (d: Uint8Array) => parser.push(dec.decode(d, { stream: true }));
      }
    }
    feed(chunk);
    if (stopEarly()) {
      stopped = true;
      break;
    }
    if (performance.now() - last > 30) {
      await yieldUI();
      last = performance.now();
    }
  }

  if (!stopped) {
    if (gz && inflator) {
      inflator.push(new Uint8Array(0), true);
      if (inflator.err) throw new EpgError("gzip", gzMsg(inflator.msg));
    }
    parser.push(dec.decode());
    parser.end();
  }
  return { bytes, gzipped: !!gz, stopped };
}

async function* readBody(res: Response): AsyncGenerator<Uint8Array> {
  if (!res.body) {
    yield new Uint8Array(await res.arrayBuffer());
    return;
  }
  const reader = res.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      if (value) yield value;
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* noop */
    }
  }
}

async function* readFile(file: File, signal?: AbortSignal): AsyncGenerator<Uint8Array> {
  const size = 1024 * 1024;
  for (let off = 0; off < file.size; off += size) {
    if (signal?.aborted) throw new EpgError("abort", "Cancelado");
    yield new Uint8Array(await file.slice(off, off + size).arrayBuffer());
  }
}

/* ------------------------ descarga con diagnóstico ------------------------ */

export type Window = { min: number; max: number };

export function defaultWindow(): Window {
  const m = new Date();
  m.setHours(0, 0, 0, 0);
  return { min: m.getTime(), max: m.getTime() + 6 * 86400000 };
}

export function buildProxyUrl(url: string, proxy: string) {
  const p = proxy.trim();
  if (!p) return url;
  return p.includes("{url}") ? p.replace("{url}", encodeURIComponent(url)) : p.replace(/\/$/, "") + "/?url=" + encodeURIComponent(url);
}

export type DownloadResult = {
  channels: LiveChannel[];
  slots: LiveSlot[];
  seen: number;
  bytes: number;
  gzipped: boolean;
  via: string;
};

async function oneAttempt(
  label: string,
  target: string,
  win: Window,
  onProgress: (p: FetchProgress) => void,
  outer: AbortSignal | undefined,
  probeOnly: boolean,
): Promise<DownloadResult> {
  const ctrl = new AbortController();
  const onOuter = () => ctrl.abort();
  outer?.addEventListener("abort", onOuter);
  let stalled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      stalled = true;
      ctrl.abort();
    }, ms);
  };

  const parser = new XmltvStream(win);
  try {
    onProgress({ phase: "conexión", note: label === "directa" ? target : `Vía ${label}` });
    arm(30000);
    let res: Response;
    try {
      res = await fetch(target, { cache: "no-store", redirect: "follow", signal: ctrl.signal });
    } catch (err) {
      if (outer?.aborted) throw new EpgError("abort", "Cancelado");
      if (stalled) throw new EpgError("timeout", "Sin respuesta del servidor");
      throw err; // TypeError → lo clasifica quien llama
    }
    if (!res.ok) throw new EpgError("http", `HTTP ${res.status}${res.statusText ? " · " + res.statusText : ""}`);
    const total = +(res.headers.get("content-length") || 0);
    let lastEmit = 0;

    const result = await pump(
      readBody(res),
      parser,
      (n) => {
        arm(25000);
        const now = performance.now();
        if (now - lastEmit > 120) {
          lastEmit = now;
          onProgress({
            phase: "descarga",
            bytes: n,
            total,
            ratio: total ? Math.min(1, n / total) : 0,
            note: `${parser.slots.length.toLocaleString("es-ES")} programas útiles · ${parser.channels.length} canales`,
          });
        }
      },
      () => probeOnly && parser.checked && (parser.channels.length > 0 || parser.seen > 0),
    );
    if (result.stopped) ctrl.abort();
    return {
      channels: parser.channels,
      slots: parser.slots,
      seen: parser.seen,
      bytes: result.bytes,
      gzipped: result.gzipped,
      via: label,
    };
  } catch (err) {
    if (err instanceof EpgError) throw err;
    if (outer?.aborted) throw new EpgError("abort", "Cancelado");
    if (stalled) throw new EpgError("timeout", "La descarga se quedó parada");
    if ((err as Error).name === "AbortError") throw new EpgError("abort", "Cancelado");
    throw err;
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", onOuter);
  }
}

/** ¿El servidor existe aunque bloquee CORS? (petición «opaca») */
async function reachable(url: string): Promise<boolean> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 12000);
  try {
    await fetch(url, { mode: "no-cors", cache: "no-store", signal: c.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
    c.abort();
  }
}

async function classify(err: unknown, url: string): Promise<EpgError> {
  if (err instanceof EpgError) return err;
  const isHttpsPage = typeof location !== "undefined" && location.protocol === "https:";
  if (isHttpsPage && /^http:\/\//i.test(url)) return new EpgError("mixed", "Contenido mixto bloqueado");
  if (await reachable(url)) return new EpgError("cors", "Bloqueado por CORS");
  return new EpgError("network", (err as Error)?.message || "Sin conexión con el servidor");
}

export async function downloadEpg(opts: {
  url: string;
  proxy: string;
  win?: Window;
  signal?: AbortSignal;
  probeOnly?: boolean;
  onProgress: (p: FetchProgress) => void;
}): Promise<DownloadResult> {
  const win = opts.win ?? defaultWindow();
  const attempts: string[] = [];
  const plan: { label: string; url: string }[] = [{ label: "directa", url: opts.url }];
  if (opts.proxy.trim()) plan.push({ label: "proxy", url: buildProxyUrl(opts.url, opts.proxy) });

  let first: EpgError | null = null;
  for (const step of plan) {
    try {
      const r = await oneAttempt(step.label, step.url, win, opts.onProgress, opts.signal, !!opts.probeOnly);
      attempts.push(`✓ ${step.label}`);
      r.via = step.label;
      return r;
    } catch (err) {
      if (err instanceof EpgError && err.kind === "abort") throw err;
      let e = await classify(err, step.url === opts.url ? opts.url : opts.url);
      if (step.label === "proxy" && (e.kind === "network" || e.kind === "cors" || e.kind === "http")) {
        e = new EpgError("proxy", e.message, HINTS.proxy);
      }
      attempts.push(`✗ ${step.label}: ${e.message}`);
      if (!first) first = e;
      else if (first.kind === "cors" || first.kind === "network") first = first; // conserva la causa original
    }
  }
  const final = first ?? new EpgError("network", "Error desconocido");
  throw new EpgError(final.kind, final.message, HINTS[final.kind], attempts);
}

export async function readLocalFile(
  file: File,
  onProgress: (p: FetchProgress) => void,
  signal?: AbortSignal,
  win: Window = defaultWindow(),
): Promise<DownloadResult> {
  const parser = new XmltvStream(win);
  let last = 0;
  const r = await pump(
    readFile(file, signal),
    parser,
    (n) => {
      const now = performance.now();
      if (now - last > 120) {
        last = now;
        onProgress({
          phase: "descarga",
          bytes: n,
          total: file.size,
          ratio: n / file.size,
          note: `${parser.slots.length.toLocaleString("es-ES")} programas útiles`,
        });
      }
    },
    () => false,
  );
  return { channels: parser.channels, slots: parser.slots, seen: parser.seen, bytes: r.bytes, gzipped: r.gzipped, via: "archivo" };
}

export type ProbeResult = {
  ok: boolean;
  kind?: EpgErrorKind;
  message: string;
  hint?: string;
  attempts: string[];
  via?: string;
  gzipped?: boolean;
  channelsSeen?: number;
};

export async function probeUrl(url: string, proxy: string, signal?: AbortSignal): Promise<ProbeResult> {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) throw new Error("protocolo");
  } catch {
    return { ok: false, kind: "format", message: "La URL no es válida (debe empezar por https://)", attempts: [] };
  }
  try {
    const r = await downloadEpg({ url, proxy, signal, probeOnly: true, onProgress: () => undefined });
    return {
      ok: true,
      message: `Conexión correcta (${r.via}) · ${r.gzipped ? "archivo comprimido gzip" : "XML sin comprimir"} · XMLTV válido`,
      attempts: [],
      via: r.via,
      gzipped: r.gzipped,
      channelsSeen: r.channels.length,
    };
  } catch (e) {
    const err = e as EpgError;
    return {
      ok: false,
      kind: err.kind ?? "network",
      message: err.message,
      hint: err.hint ?? HINTS[err.kind ?? "network"],
      attempts: err.attempts ?? [],
    };
  }
}

/* ------------------- conversión al modelo de la app ------------------- */

function norm(input: string) {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const CAT_MAP: [RegExp, Category][] = [
  [/pelicul|(^|[^a-z])cine([^a-z]|$)|movie|film|cortometraj/, "Cine"],
  [/deport|sport|futbol|football|basket|baloncesto|motor|tenis|ciclismo|golf|olimpic|nba|boxing/, "Deportes"],
  [/informat|notici|(^|[^a-z])news([^a-z]|$)|actualidad|polit|eleccion|debate|parlamentario/, "Informativos"],
  [/document|(^|[^a-z])docu|nature|naturalez|ciencia|historia|viaje|divulgacion|arqueolog|astronom/, "Documentales"],
  [/infantil|(^|[^a-z])kid|children|animacion|dibujos|juvenil|(^|[^a-z])baby|preescolar/, "Infantil"],
  [/music|concierto|(^|[^a-z])opera([^a-z]|$)|canci/, "Música"],
  [/serie|episod|drama|telenov|novela|soap|ficcion|thriller|policia|comedia|sitcom/, "Series"],
  [/magac|magaz|talk|lifestyle|sociedad|corazon|entrevista|cocina|cronica|del corazon/, "Magacín"],
  [/entreten|entertainment|humor|reality|realidad|concurso|(^|[^a-z])game([^a-z]|$)|leisure|espectaculo|variedades|(^|[^a-z])show([^a-z]|$)|special|especial|programa/, "Entretenimiento"],
];

export function mapCategory(raw?: string): Category {
  if (!raw) return "Otros";
  const t = norm(raw);
  for (const [re, cat] of CAT_MAP) if (re.test(t)) return cat;
  return "Otros";
}

function ratingOf(raw?: string) {
  if (!raw) return "TP";
  const m = /(\d{1,2})/.exec(raw);
  if (!m) return "TP";
  const n = +m[1];
  return n < 3 ? "TP" : String(n);
}

function brandFor(id: string): [string, string] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const hue = h % 360;
  return [`hsl(${hue} 62% 46%)`, `hsl(${(hue + 28) % 360} 68% 20%)`];
}

const GROUP_MAP: [RegExp, string][] = [
  [/deport|sport|futbol|dazn|eurosport|motogp|gol(?![a-z])/, "Deportes"],
  [/pelicul|(^|[^a-z])cine([^a-z]|$)|movie|serie|ficcion|cortometraj|hbo|axn|calle 13|syfy|sundance|paramount|cinema|film/, "Cine y series"],
  [/document|historia|naturalez|ciencia|viaje|nat geo|national geographic|discovery|dmax|odisea|bio/, "Documentales"],
  [/infantil|(^|[^a-z])kid|joven|animacion|clan|disney|nick|boing|cartoon|baby|dibujos/, "Infantil"],
  [/notici|informat|(^|[^a-z])news|actualidad|24 ?h|cnn|euronews|24 horas/, "Noticias"],
  [/music|musica|mtv|(^|[^a-z])vh1|radio/, "Música"],
];

export function groupFor(c: LiveChannel): string {
  const joined = norm((c.groups || []).join(" ") + " " + c.name);
  for (const [re, g] of GROUP_MAP) if (re.test(joined)) return g;
  return "Entretenimiento";
}

/** «ES - La 1 HD» → «La 1 HD» */
export function cleanName(name: string) {
  return name.replace(/^[A-Z]{2,3}\s*[-–:|]\s*/, "").trim() || name;
}

function shortOf(name: string) {
  if (name.length <= 5) return name;
  const words = name.replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 4);
  return words.slice(0, 2).map((w) => (/^\d+$/.test(w) ? w : w.slice(0, 3))).join("");
}

export function toChannels(list: LiveChannel[], startIndex = 0): Channel[] {
  return list.map((c, i) => {
    const name = cleanName(c.name);
    return {
      id: c.id,
      name,
      short: shortOf(name),
      number: c.num ?? startIndex + i + 1,
      group: groupFor(c),
      brand: brandFor(c.id),
      quality: /4k|uhd/i.test(name) ? "UHD" : "HD",
      icon: c.icon,
    } satisfies Channel;
  });
}

/** Agrupa por día local (los programas que cruzan medianoche aparecen en ambos días) */
export function groupSlotsByDay(slots: LiveSlot[]): Map<string, LiveSlot[]> {
  const map = new Map<string, LiveSlot[]>();
  const add = (key: string, s: LiveSlot) => {
    const arr = map.get(key);
    if (arr) arr.push(s);
    else map.set(key, [s]);
  };
  for (const s of slots) {
    const k1 = dayKey(new Date(s.s));
    add(k1, s);
    const k2 = dayKey(new Date(s.e - 1));
    if (k2 !== k1) add(k2, s);
  }
  for (const arr of map.values()) arr.sort((a, b) => a.s - b.s);
  return map;
}

export function slotsToPrograms(
  slots: LiveSlot[],
  date: string,
  dayOffset: number,
  channelIds: Set<string>,
): Record<string, Program[]> {
  const base = new Date(`${date}T00:00:00`).getTime();
  const out: Record<string, Program[]> = {};
  for (const s of slots) {
    if (!channelIds.has(s.ch)) continue;
    const startMin = Math.round((s.s - base) / 60000);
    const endMin = Math.round((s.e - base) / 60000);
    if (endMin <= 0 || startMin >= 1440) continue;
    const st = Math.max(0, startMin);
    const en = Math.min(1440, endMin);
    if (en - st < 1) continue;
    const cat = mapCategory(s.c);
    const prog: Program = {
      id: `${s.ch}|${s.s}`,
      channelId: s.ch,
      day: dayOffset,
      start: st,
      duration: en - st,
      title: s.t,
      sub: s.st,
      cat,
      desc: s.d || (s.c ? `${s.c.split(" | ")[0]} · emisión en directo según la parrilla del proveedor.` : "Sin descripción disponible."),
      rating: ratingOf(s.r),
      live: s.live,
      isNew: s.isNew,
      season: s.sn,
      episode: s.ep,
      startAt: s.s,
      endAt: s.e,
    };
    (out[s.ch] ||= []).push(prog);
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.start - b.start);
  return out;
}

/* ------------------------------ IndexedDB ------------------------------ */

const DB_NAME = "guia-tv-xmltv";
const STORE_DAYS = "days";
const STORE_META = "meta";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      // v1 era de una sola fuente: se recrea con el esquema multi-fuente
      if (db.objectStoreNames.contains(STORE_DAYS)) db.deleteObjectStore(STORE_DAYS);
      if (db.objectStoreNames.contains(STORE_META)) db.deleteObjectStore(STORE_META);
      const days = db.createObjectStore(STORE_DAYS, { keyPath: "key" });
      days.createIndex("sourceId", "sourceId", { unique: false });
      db.createObjectStore(STORE_META);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

const wrap = <T,>(r: IDBRequest<T>) =>
  new Promise<T>((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });

export const idb = {
  /** Sustituye de forma atómica toda la caché de una fuente */
  async saveSource(state: CachedState, days: LiveDay[]) {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction([STORE_DAYS, STORE_META], "readwrite");
      const ds = t.objectStore(STORE_DAYS);
      const cur = ds.index("sourceId").openKeyCursor(IDBKeyRange.only(state.sourceId));
      cur.onsuccess = () => {
        const c = cur.result;
        if (c) {
          ds.delete(c.primaryKey);
          c.continue();
        } else {
          for (const d of days) ds.put(d);
          t.objectStore(STORE_META).put(state, state.sourceId);
        }
      };
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  },
  async removeSource(sourceId: string) {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction([STORE_DAYS, STORE_META], "readwrite");
      const ds = t.objectStore(STORE_DAYS);
      const cur = ds.index("sourceId").openKeyCursor(IDBKeyRange.only(sourceId));
      cur.onsuccess = () => {
        const c = cur.result;
        if (c) {
          ds.delete(c.primaryKey);
          c.continue();
        }
      };
      t.objectStore(STORE_META).delete(sourceId);
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  },
  async loadAll(): Promise<{ metas: CachedState[]; days: LiveDay[] }> {
    const db = await openDB();
    const t = db.transaction([STORE_DAYS, STORE_META], "readonly");
    const [metas, days] = await Promise.all([
      wrap(t.objectStore(STORE_META).getAll() as IDBRequest<CachedState[]>),
      wrap(t.objectStore(STORE_DAYS).getAll() as IDBRequest<LiveDay[]>),
    ]);
    return { metas: metas.filter(Boolean), days };
  },
  async clearAll() {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction([STORE_DAYS, STORE_META], "readwrite");
      t.objectStore(STORE_DAYS).clear();
      t.objectStore(STORE_META).clear();
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
    });
  },
};
