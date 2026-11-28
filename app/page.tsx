"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { prettyTitle } from "./lib/format";
import { useStored, writeStored } from "./lib/storage";

type Movie = {
  movieId: number;
  title?: string | null;
  poster_url?: string | null;
  avg_rating?: number;
};

const POOL_KEY = "personalized_recs_pool_v1";
const EMPTY: unknown[] = [];

const STEPS = [
  {
    n: "1",
    title: "Rate a few movies",
    body: "Pick from 250 well-known films spread across genres and decades. Ten or more ratings works best.",
  },
  {
    n: "2",
    title: "We build your taste vector",
    body: "Your ratings are combined with movie embeddings learned by ALS matrix factorization on 20 million MovieLens ratings.",
  },
  {
    n: "3",
    title: "Get your ranked list",
    body: "All 26,744 movies are scored against your taste. Filter by decade, runtime, language or genre.",
  },
];

export default function HomePage() {
  const [pool] = useStored<unknown[]>(POOL_KEY, EMPTY);
  const hasPersonalized = Array.isArray(pool) && pool.length > 0;
  const [popular, setPopular] = useState<Movie[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/recommend")
      .then((r) => r.json())
      .then((d) => setPopular((d.recs || []) as Movie[]))
      .catch(() => setPopular([]))
      .finally(() => setLoaded(true));
  }, []);

  const posters = useMemo(
    () => popular.filter((m) => typeof m.poster_url === "string" && m.poster_url.length > 0).slice(0, 40),
    [popular]
  );

  // The list is rendered twice so the CSS animation loops seamlessly
  const marqueeItems = useMemo(() => [...posters, ...posters], [posters]);

  function clearPersonalization() {
    writeStored(POOL_KEY, null);
    writeStored("watched_v1", null);
  }

  return (
    <main className="text-white">
      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pt-14 pb-10 sm:px-6 sm:pt-20">
        <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-zinc-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Collaborative filtering · ALS · MovieLens 20M
        </div>

        <h1 className="mt-5 max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-6xl">
          Find your next favourite{" "}
          <span className="bg-gradient-to-r from-amber-300 via-orange-400 to-rose-500 bg-clip-text text-transparent">
            movie
          </span>
        </h1>

        <p className="mt-5 max-w-2xl text-base text-zinc-300 sm:text-lg">
          Rate a handful of films and get a personalized ranking of the whole catalog, powered by a matrix
          factorization model trained on 20 million real ratings. No account needed.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/rate"
            className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-black shadow-lg shadow-white/10 transition hover:bg-zinc-200"
          >
            Start rating →
          </Link>

          {hasPersonalized && (
            <>
              <Link
                href="/results"
                className="rounded-full border border-white/20 bg-white/5 px-6 py-3 text-sm font-semibold transition hover:bg-white/10"
              >
                View my recommendations
              </Link>
              <button
                onClick={clearPersonalization}
                className="rounded-full px-4 py-3 text-sm text-zinc-400 transition hover:text-white"
              >
                Start over
              </button>
            </>
          )}
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.n} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm">
              <div className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-sm font-semibold">
                {s.n}
              </div>
              <h2 className="mt-3 font-semibold">{s.title}</h2>
              <p className="mt-1 text-sm text-zinc-400">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Popular carousel */}
      <section className="mt-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-lg font-semibold">Highest-rated popular movies</h2>
          <p className="text-sm text-zinc-400">From MovieLens, by Bayesian-weighted average rating. Not personalized.</p>
        </div>

        {!loaded ? (
          <div className="mx-auto mt-6 flex max-w-6xl gap-4 overflow-hidden px-4 sm:px-6">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] w-[130px] shrink-0 animate-pulse rounded-xl bg-white/10 sm:w-[160px]" />
            ))}
          </div>
        ) : posters.length > 0 ? (
          <div className="relative mt-4 w-full overflow-hidden">
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-[#07070a] to-transparent sm:w-32" />
            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-[#07070a] to-transparent sm:w-32" />
            <div className="marquee-track gap-4 py-4">
              {marqueeItems.map((m, idx) => (
                <PosterCard key={`${m.movieId}-${idx}`} m={m} />
              ))}
            </div>
          </div>
        ) : null}
      </section>
    </main>
  );
}

function PosterCard({ m }: { m: Movie }) {
  const [ok, setOk] = useState(true);
  const title = prettyTitle(m.title);

  return (
    <div className="group w-[130px] shrink-0 sm:w-[160px]">
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/10 bg-zinc-900 shadow-lg shadow-black/40 transition duration-300 group-hover:-translate-y-1 group-hover:border-white/30">
        {ok && m.poster_url ? (
          <img
            src={m.poster_url}
            alt={title || "Movie poster"}
            className="h-full w-full object-cover"
            loading="lazy"
            onError={() => setOk(false)}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-3 text-center text-xs text-zinc-400">
            {title}
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-2 pt-8 opacity-0 transition group-hover:opacity-100">
          <div className="text-xs font-semibold leading-tight">{title}</div>
          {m.avg_rating ? <div className="text-[11px] text-amber-300">★ {m.avg_rating.toFixed(2)} / 5</div> : null}
        </div>
      </div>
    </div>
  );
}
