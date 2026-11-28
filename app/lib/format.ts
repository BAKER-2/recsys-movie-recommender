// MovieLens titles look like "Godfather, The (1972)". Turn them into "The Godfather".
export function prettyTitle(raw?: string | null): string {
  if (!raw) return "";
  let t = raw.replace(/\s*\(\d{4}\)\s*$/, "").trim();
  const m = t.match(/^(.*), (The|A|An|Les|La|Le|El|Il|Das|Der|Die)$/);
  if (m) t = `${m[2]} ${m[1]}`;
  return t;
}

export function formatRuntime(min?: number | null): string {
  if (!min) return "";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}h ${m.toString().padStart(2, "0")}m` : `${m}m`;
}

const LANGS: Record<string, string> = {
  en: "English", fr: "French", es: "Spanish", de: "German", it: "Italian",
  ja: "Japanese", ko: "Korean", zh: "Chinese", cn: "Cantonese", hi: "Hindi",
  ru: "Russian", sv: "Swedish", da: "Danish", pt: "Portuguese", nl: "Dutch",
  fa: "Persian", tr: "Turkish", ar: "Arabic", no: "Norwegian", fi: "Finnish",
  pl: "Polish", cs: "Czech", hu: "Hungarian", el: "Greek", he: "Hebrew",
  th: "Thai", ta: "Tamil", te: "Telugu", bn: "Bengali", id: "Indonesian",
};

export function languageName(code?: string | null): string {
  if (!code) return "";
  return LANGS[code] ?? code.toUpperCase();
}
