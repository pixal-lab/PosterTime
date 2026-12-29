import manifestData from '@data/manifest.json';
import type { CatalogManifest } from '@/types/media';

const manifest: CatalogManifest = manifestData;

export default function App() {
  const totalMovies =
    manifest.counts.movies.popular + manifest.counts.movies.extended;
  const totalAnime =
    manifest.counts.anime.popular + manifest.counts.anime.extended;

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900/80 p-8 text-center shadow-2xl">
        <span className="inline-block rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300 mb-4">
          Catálogo estático v{manifest.version}
        </span>
        <h1 className="text-3xl font-bold tracking-tight text-white mb-2">
          PosterTime
        </h1>
        <p className="text-sm text-slate-400 mb-6">
          Ordena pósteres de películas y series de anime en su posición
          cronológica correcta.
        </p>

        <div className="grid grid-cols-2 gap-3 text-left text-xs bg-slate-950/60 rounded-xl p-4 border border-slate-800/80">
          <div>
            <p className="text-slate-400">Películas en repo</p>
            <p className="text-lg font-semibold text-white">{totalMovies}</p>
          </div>
          <div>
            <p className="text-slate-400">Anime TV en repo</p>
            <p className="text-lg font-semibold text-white">{totalAnime}</p>
          </div>
        </div>
      </div>
    </main>
  );
}
