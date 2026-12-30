import type { UpcomingRelease } from "@/lib/types";

/** Escapes a value for an iCalendar TEXT property (RFC 5545 §3.3.11). */
const text = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Folds a content line at 75 octets without splitting a UTF-8 character. */
function fold(line: string): string {
  const enc = new TextEncoder();
  const parts: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    // Continuation lines start with a space, which counts towards the 75.
    if (bytes + n > (parts.length ? 74 : 75)) {
      parts.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}

const day = (iso: string) => iso.replace(/-/g, "");
const nextDay = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
};
const code = (s: number, e: number) => `S${String(s).padStart(2, "0")}E${String(e).padStart(2, "0")}`;

/**
 * A subscribable calendar named "SeriesVault": one all-day event per episode
 * (TMDB only has the date, in the show's home market). UIDs are stable, so a
 * moved air date updates the existing event instead of adding a new one.
 */
export function releasesToIcs(releases: UpcomingRelease[], siteUrl: string, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SeriesVault//Release calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:SeriesVault",
    "X-WR-CALDESC:New episodes of the series you watch",
    // Hints only: Google Calendar picks its own refresh interval.
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  for (const r of releases) {
    const url = `${siteUrl}/series/${r.tmdbId}`;
    const premiere = r.episode === 1 ? (r.season === 1 ? " · Series premiere" : " · Season premiere") : "";
    // TMDB fills unknown titles with "Episode N"; leave those out.
    const desc = [r.name && !/^Episode \d+$/.test(r.name) ? r.name : null, url].filter(Boolean).join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${r.tmdbId}-${r.season}-${r.episode}@seriesvault`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day(r.airDate)}`,
      `DTEND;VALUE=DATE:${nextDay(r.airDate)}`,
      `SUMMARY:${text(`${r.title} · ${code(r.season, r.episode)}${premiere}`)}`,
      `DESCRIPTION:${text(desc)}`,
      `URL:${url}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
