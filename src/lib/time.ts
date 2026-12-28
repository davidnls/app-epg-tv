import { useEffect, useState } from "react";
import type { Program } from "@/types";

export const MIN_PER_DAY = 1440;

export function useNow(interval = 20000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), interval);
    return () => clearInterval(id);
  }, [interval]);
  return now;
}

export function minutesOf(d: Date) {
  return d.getHours() * 60 + d.getMinutes();
}

export function fmt(min: number, use24 = true) {
  const m = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (use24) return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  const ampm = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(mm).padStart(2, "0")} ${ampm}`;
}

export function timeRange(p: Program, use24 = true) {
  return `${fmt(p.start, use24)} – ${fmt(p.start + p.duration, use24)}`;
}

export function humanDur(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

export function isNow(p: Program, nowMin: number, day = 0) {
  if (day !== 0) return false;
  return p.start <= nowMin && p.start + p.duration > nowMin;
}

export function currentProgram(list: Program[], nowMin: number) {
  return list.find((p) => p.start <= nowMin && p.start + p.duration > nowMin);
}

export function nextProgram(list: Program[], nowMin: number) {
  return list.find((p) => p.start > nowMin);
}

export function progressOf(p: Program, nowMin: number) {
  return Math.min(1, Math.max(0, (nowMin - p.start) / p.duration));
}

const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function dayDate(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d;
}

export function dayLabel(offset: number) {
  if (offset === 0) return "Hoy";
  if (offset === 1) return "Mañana";
  if (offset === 2) return "Pasado mañana";
  const d = dayDate(offset);
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function dayShort(offset: number) {
  if (offset === 0) return "Hoy";
  if (offset === 1) return "Mañana";
  const d = dayDate(offset);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function dayWeekday(offset: number) {
  const d = dayDate(offset);
  return DAYS[d.getDay()].slice(0, 3);
}

export function liveClock(d: Date, use24 = true) {
  return fmt(minutesOf(d), use24);
}

/* ------------------------- fechas absolutas ------------------------- */

export function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

export function dayKeyFromOffset(offset: number) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return dayKey(d);
}

export function startOfDay(ts: number | Date = Date.now()) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Desfase en días (respecto a hoy) de una marca temporal */
export function offsetOf(ts: number) {
  return Math.round((startOfDay(ts) - startOfDay()) / 86400000);
}

export function programStartAt(p: Program) {
  if (p.startAt) return p.startAt;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + p.day);
  d.setMinutes(p.start);
  return d.getTime();
}

export function programEndAt(p: Program) {
  return p.endAt ?? programStartAt(p) + p.duration * 60000;
}

export function fmtClock(ts: number, use24 = true) {
  const d = new Date(ts);
  return fmt(d.getHours() * 60 + d.getMinutes(), use24);
}

export function whenLabel(ts: number, use24 = true) {
  const off = offsetOf(ts);
  const day = off === 0 ? "Hoy" : off === 1 ? "Mañana" : off === -1 ? "Ayer" : dayLabel(off);
  return `${day} · ${fmtClock(ts, use24)}`;
}
