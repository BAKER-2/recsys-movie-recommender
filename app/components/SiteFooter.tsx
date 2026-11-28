export default function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-white/10 bg-black/40 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-zinc-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          Built by Baker Husein and Isla Haoues ·{" "}
          <a
            href="https://github.com/BAKER-2/recsys-movie-recommender"
            className="underline decoration-zinc-600 underline-offset-2 hover:text-white"
          >
            Source on GitHub
          </a>
        </p>
        <p>
          Ratings: MovieLens 20M (GroupLens). Metadata and posters: TMDB. This product uses the TMDB API but is
          not endorsed or certified by TMDB.
        </p>
      </div>
    </footer>
  );
}
