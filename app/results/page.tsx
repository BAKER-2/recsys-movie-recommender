"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatRuntime, languageName } from "../lib/format";
import { useStored } from "../lib/storage";

type Rec = {
  movieId: number;
  title?: string | null;
  poster_url?: string | null;
  overview?: string | null;
  year?: number | null;
  director?: string | null;
  runtime?: number | null;
  original_language?: string | null;
  genres?: string[] | null;
  score?: number;
};

type RuntimeMode = "any" | "short" | "long";

const SHOW = 50;
const NO_RECS: Rec[] = [];
const NO_IDS: number[] = [];

function decadeOf(year?: number | null) {
  if (!year) return null;
  return Math.floor(year / 10) * 10;
}

export default function ResultsPage() {
  const [storedPool, , loaded] = useStored<Rec[]>("personalized_recs_pool_v1", NO_RECS);
  const [watchedIds, setWatchedIds] = useStored<number[]>("watched_v1", NO_IDS);
  const pool = Array.isArray(storedPool) ? storedPool : NO_RECS;
  const watched = useMemo(() => new Set(watchedIds), [watchedIds]);

  const [decade, setDecade] = useState<number | "any">("any");
  const [runtimeMode, setRuntimeMode] = useState<RuntimeMode>("any");
  const [language, setLanguage] = useState<string>("any");
  const [genre, setGenre] = useState<string>("any");

  // Only the top of the pool carries TMDB metadata (year, runtime, language, genres)
  const enrichedCount = useMemo(() => pool.filter((r) => r.title).length, [pool]);

  const decades = useMemo(() => {
    const s = new Set<number>();
    pool.forEach((r) => {
      const d = decadeOf(r.year);
      if (d) s.add(d);
    });
    return Array.from(s).sort((a, b) => a - b);
  }, [pool]);

  const languages = useMemo(() => {
    const counts = new Map<string, number>();
    pool.forEach((r) => {
      if (r.original_language) counts.set(r.original_language, (counts.get(r.original_language) ?? 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([code]) => code);
  }, [pool]);

  const genres = useMemo(() => {
    const s = new Set<string>();
    pool.forEach((r) => (r.genres || []).forEach((g) => s.add(g)));
    return Array.from(s).sort();
  }, [pool]);

  const filtersOn = decade !== "any" || runtimeMode !== "any" || language !== "any" || genre !== "any";

  const visible = useMemo(() => {
    const passes = (r: Rec) => {
      if (watched.has(r.movieId)) return false;
      if (decade !== "any" && decadeOf(r.year) !== decade) return false;
      if (runtimeMode === "short" && !(r.runtime != null && r.runtime < 100)) return false;
      if (runtimeMode === "long" && !(r.runtime != null && r.runtime > 160)) return false;
      if (language !== "any" && r.original_language !== language) return false;
      if (genre !== "any" && !(r.genres || []).includes(genre)) return false;
      return true;
    };
    const out: Rec[] = [];
    for (const r of pool) {
      if (passes(r)) out.push(r);
      if (out.length >= SHOW) break;
    }
    return out;
  }, [pool, watched, decade, runtimeMode, language, genre]);

  function clearFilters() {
    setDecade("any");
    setRuntimeMode("any");
    setLanguage("any");
    setGenre("any");
  }

  const selectCls =
    "w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none transition focus:border-white/40";

  if (loaded && pool.length === 0) {
    return (
      <main className="mx-auto max-w-xl px-4 py-24 text-center text-white sm:px-6">
        <div className="text-5xl">🎬</div>
        <h1 className="mt-4 text-2xl font-bold">No recommendations yet</h1>
        <p className="mt-2 text-zinc-400">Rate a few movies first and we&apos;ll rank the whole catalog for you.</p>
        <Link
          href="/rate"
          className="mt-6 inline-block rounded-full bg-white px-6 py-3 text-sm font-semibold text-black hover:bg-zinc-200"
        >
          Start rating →
        </Link>
      </main>
    );
  }

  return (
    <main className="text-white">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Your recommendations</h1>
            <p className="mt-2 max-w-2xl text-sm text-zinc-400">
              Ranked by how well each movie matches your taste vector. Movies you rated or marked as watched are
              left out, and the list refills from further down your ranking.
            </p>
          </div>
          <Link
            href="/rate"
            className="shrink-0 self-start rounded-full border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-semibold transition hover:bg-white/10 sm:self-auto"
          >
            Rate more
          </Link>
        </div>

        {/* Filters */}
        <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              Decade
              <select
                value={decade}
                onChange={(e) => setDecade(e.target.value === "any" ? "any" : Number(e.target.value))}
                className={selectCls}
              >
                <option value="any">Any decade</option>
                {decades.map((d) => (
                  <option key={d} value={d}>
                    {d}s
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              Runtime
              <select
                value={runtimeMode}
                onChange={(e) => setRuntimeMode(e.target.value as RuntimeMode)}
                className={selectCls}
              >
                <option value="any">Any length</option>
                <option value="short">Short (under 100 min)</option>
                <option value="long">Long (over 160 min)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              Language
              <select value={language} onChange={(e) => setLanguage(e.target.value)} className={selectCls}>
                <option value="any">Any language</option>
                {languages.map((l) => (
                  <option key={l} value={l}>
                    {languageName(l)}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              Genre
              <select value={genre} onChange={(e) => setGenre(e.target.value)} className={selectCls}>
                <option value="any">Any genre</option>
                {genres.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
            <span>
              Showing {visible.length}
              {filtersOn ? ` matches from your top ${enrichedCount} picks` : ` of your top picks`}
              {watched.size > 0 ? ` · ${watched.size} marked watched` : ""}
            </span>
            <div className="flex gap-3">
              {filtersOn && (
                <button onClick={clearFilters} className="hover:text-white">
                  Clear filters
                </button>
              )}
              {watched.size > 0 && (
                <button onClick={() => setWatchedIds(null)} className="hover:text-white">
                  Reset watched
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Grid */}
        {visible.length === 0 && loaded ? (
          <div className="mt-12 text-center text-zinc-400">
            No movies match these filters.{" "}
            <button onClick={clearFilters} className="underline hover:text-white">
              Clear filters
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {visible.map((m, i) => (
              <RecCard key={m.movieId} m={m} rank={i + 1} onWatched={() => setWatchedIds([...watchedIds, m.movieId])} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

function RecCard({ m, rank, onWatched }: { m: Rec; rank: number; onWatched: () => void }) {
  const [imgOk, setImgOk] = useState(true);
  const title = m.title ?? `Movie #${m.movieId}`;
  const meta = [m.year, formatRuntime(m.runtime), languageName(m.original_language)].filter(Boolean).join(" · ");

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/70 transition duration-300 hover:-translate-y-1 hover:border-white/25 hover:shadow-xl hover:shadow-black/50">
      <div className="relative aspect-[2/3] overflow-hidden bg-zinc-800">
        {m.poster_url && imgOk ? (
          <img
            src={m.poster_url}
            alt={title}
            className="h-full w-full object-cover"
            loading="lazy"
            onError={() => setImgOk(false)}
          />
        ) : (
          <div className="flex h-full items-center justify-center p-4 text-center text-sm text-zinc-400">{title}</div>
        )}

        <div
          className={`absolute left-2 top-2 rounded-full px-2.5 py-1 text-xs font-bold ${
            rank <= 3 ? "bg-gradient-to-r from-amber-300 to-rose-500 text-black" : "bg-black/70 text-white"
          }`}
        >
          #{rank}
        </div>

        {m.overview && (
          <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black via-black/85 to-black/20 p-3 opacity-0 transition duration-300 group-hover:opacity-100">
            <p className="line-clamp-6 text-xs leading-relaxed text-zinc-200">{m.overview}</p>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3">
        <div className="line-clamp-2 text-sm font-semibold leading-tight" title={title}>
          {title}
        </div>
        {meta && <div className="mt-1 text-xs text-zinc-400">{meta}</div>}
        {m.director && <div className="mt-0.5 truncate text-xs text-zinc-500">Dir. {m.director}</div>}
        {m.genres && m.genres.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {m.genres.slice(0, 2).map((g) => (
              <span key={g} className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-zinc-300">
                {g}
              </span>
            ))}
          </div>
        )}
        <div className="flex-1" />
        <button
          onClick={onWatched}
          className="mt-3 w-full rounded-xl border border-white/15 py-2 text-xs text-zinc-300 transition hover:border-white/30 hover:bg-white/10 hover:text-white"
        >
          Seen it ✓
        </button>
      </div>
    </div>
  );
}
