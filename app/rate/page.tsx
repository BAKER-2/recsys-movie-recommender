"use client";

import { useEffect, useMemo, useState } from "react";
import { prettyTitle } from "../lib/format";
import { useStored, writeStored } from "../lib/storage";

type Movie = {
  movieId: number;
  title: string;
  poster_url: string | null;
  year: number | null;
  director: string | null;
  genres_ml?: string | null;
};

type RatingsMap = Record<number, number>;
const NO_RATINGS: RatingsMap = {};

const TARGET = 10; // ratings we suggest before generating
const LABELS = ["", "Hated it", "Didn't like it", "It was OK", "Liked it", "Loved it"];

export default function RatePage() {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [ratings, setRatings] = useStored<RatingsMap>("ratings_v1", NO_RATINGS);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(20);

  useEffect(() => {
    fetch("/onboarding_250_diverse.json")
      .then((r) => r.json())
      .then((data) => setMovies(data))
      .finally(() => setLoading(false));
  }, []);

  const ratedCount = Object.keys(ratings).length;
  // A 3-star rating has weight 0 in the user vector, so at least one non-3 rating is needed
  const informative = Object.values(ratings).some((v) => v !== 3);
  const canGenerate = ratedCount > 0 && informative && !generating;
  const progress = Math.min(100, (ratedCount / TARGET) * 100);

  const visibleMovies = useMemo(() => movies.slice(0, Math.min(visibleCount, movies.length)), [movies, visibleCount]);
  const canLoadMore = visibleCount < movies.length;

  function setRating(movieId: number, value: number) {
    const copy = { ...ratings };
    if (copy[movieId] === value) delete copy[movieId]; // click the same star again to clear
    else copy[movieId] = value;
    setRatings(copy);
  }

  async function generate() {
    if (!canGenerate) return;
    setGenerating(true);
    setError(null);
    try {
      const payload = Object.entries(ratings).map(([movieId, rating]) => ({
        movieId: Number(movieId),
        rating: Number(rating),
      }));
      const res = await fetch("/api/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ratings: payload }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      // Store the full ranked pool so filters and "watched" can keep refilling the list
      writeStored("personalized_recs_pool_v1", data.recs || []);
      writeStored("watched_v1", null);
      window.location.href = "/results";
    } catch {
      setError("Something went wrong while generating recommendations. Please try again.");
      setGenerating(false);
    }
  }

  const hint =
    ratedCount === 0
      ? "Rate a few movies you've seen. Skip the ones you haven't."
      : !informative
      ? "3 stars is neutral and doesn't move the model. Rate at least one movie higher or lower."
      : ratedCount < TARGET
      ? `Good start. ${TARGET - ratedCount} more rating${TARGET - ratedCount === 1 ? "" : "s"} will sharpen your results.`
      : "Great, that's plenty. Rate more for even better picks, or generate now.";

  return (
    <main className="text-white">
      {/* Sticky progress + action bar */}
      <div className="sticky top-[57px] z-20 border-b border-white/10 bg-black/60 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-3">
              <h1 className="text-xl font-bold sm:text-2xl">Rate movies</h1>
              <span className="text-sm text-zinc-400">
                <span className="font-semibold text-white">{ratedCount}</span> rated
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-300 to-rose-500 transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-zinc-400">{hint}</p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {ratedCount > 0 && (
              <button
                onClick={() => setRatings({})}
                className="rounded-full px-4 py-2 text-sm text-zinc-400 transition hover:text-white"
              >
                Clear
              </button>
            )}
            <button
              onClick={generate}
              disabled={!canGenerate}
              className={`flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition ${
                canGenerate ? "bg-white text-black hover:bg-zinc-200" : "cursor-not-allowed bg-white/10 text-zinc-500"
              }`}
            >
              {generating && (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-black/30 border-t-black" />
              )}
              {generating ? "Scoring 26,744 movies…" : "Get recommendations"}
            </button>
          </div>
        </div>
        {error && <p className="mx-auto max-w-6xl px-4 pb-3 text-sm text-rose-400 sm:px-6">{error}</p>}
      </div>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] animate-pulse rounded-2xl bg-white/10" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {visibleMovies.map((m) => (
              <RateCard key={m.movieId} m={m} value={ratings[m.movieId] ?? 0} onRate={setRating} />
            ))}
          </div>
        )}

        {!loading && (
          <div className="mt-10 flex flex-col items-center gap-2">
            <button
              onClick={() => setVisibleCount((v) => Math.min(v + 10, movies.length))}
              disabled={!canLoadMore}
              className={`rounded-full px-6 py-3 text-sm font-semibold transition ${
                canLoadMore ? "border border-white/20 bg-white/5 hover:bg-white/10" : "cursor-not-allowed text-zinc-500"
              }`}
            >
              {canLoadMore ? "Show 10 more movies" : "That's all 250"}
            </button>
            <p className="text-xs text-zinc-500">
              Showing {visibleMovies.length} of {movies.length}
            </p>
          </div>
        )}
      </div>
    </main>
  );
}

function RateCard({ m, value, onRate }: { m: Movie; value: number; onRate: (id: number, v: number) => void }) {
  const [hover, setHover] = useState(0);
  const [imgOk, setImgOk] = useState(true);
  const title = prettyTitle(m.title);
  const shown = hover || value;

  return (
    <div
      className={`group overflow-hidden rounded-2xl border bg-zinc-900/70 transition duration-300 ${
        value ? "border-amber-400/60 shadow-lg shadow-amber-500/10" : "border-white/10 hover:border-white/25"
      }`}
    >
      <div className="relative aspect-[2/3] overflow-hidden bg-zinc-800">
        {m.poster_url && imgOk ? (
          <img
            src={m.poster_url}
            alt={title}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            loading="lazy"
            onError={() => setImgOk(false)}
          />
        ) : (
          <div className="flex h-full items-center justify-center p-4 text-center text-sm text-zinc-400">{title}</div>
        )}
        {value > 0 && (
          <div className="absolute right-2 top-2 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-black">
            {value}★
          </div>
        )}
      </div>

      <div className="p-3">
        <div className="truncate text-sm font-semibold" title={title}>
          {title}
        </div>
        <div className="mt-0.5 truncate text-xs text-zinc-400">
          {m.year ?? ""}
          {m.director ? ` · ${m.director}` : ""}
        </div>

        <div className="mt-2 flex items-center justify-between" onMouseLeave={() => setHover(0)}>
          <div className="flex text-xl leading-none">
            {[1, 2, 3, 4, 5].map((v) => (
              <button
                key={v}
                onClick={() => onRate(m.movieId, v)}
                onMouseEnter={() => setHover(v)}
                aria-label={`Rate ${title} ${v} out of 5`}
                className={`px-0.5 transition ${v <= shown ? "text-amber-400" : "text-zinc-600 hover:text-zinc-400"}`}
              >
                ★
              </button>
            ))}
          </div>
        </div>
        <div className="mt-1 h-4 text-[11px] text-zinc-500">{LABELS[shown]}</div>
      </div>
    </div>
  );
}
