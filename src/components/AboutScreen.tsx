import {
  ArrowLeft,
  Bug,
  Database,
  ExternalLink,
  Film,
  Info,
  Layers,
  ShieldCheck,
  Tv,
  UserRound,
} from 'lucide-react';
import { buildBugReportUrl } from '@/services/bugReport';
import type { CatalogManifest } from '@/types/media';

export interface AboutScreenProps {
  manifest: CatalogManifest;
  onBack: () => void;
}

function formatSpanishDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return ' Catálogo actual';
  }
  return new Intl.DateTimeFormat('es-CL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

export function AboutScreen({ manifest, onBack }: AboutScreenProps) {
  const moviesTotal =
    manifest.counts.movies.popular + manifest.counts.movies.extended;
  const animeTotal =
    manifest.counts.anime.popular + manifest.counts.anime.extended;
  const grandTotal = moviesTotal + animeTotal;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden flex items-center justify-center bg-slate-950 px-4 py-3 sm:py-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_12%,_rgba(99,102,241,0.22),_rgba(15,23,42,0)_60%)]"
      />

      <section
        aria-label="Acerca de PosterTime"
        className="relative z-10 w-full max-w-2xl max-h-full flex flex-col rounded-3xl border border-slate-800/90 bg-slate-900/85 p-5 sm:p-7 shadow-2xl backdrop-blur-md overflow-hidden"
      >
        {/* Cabecera fija con botón Volver */}
        <header className="shrink-0 flex items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-800/80">
          <div className="inline-flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center rounded-xl bg-indigo-500/15 border border-indigo-500/30 p-2 text-indigo-400">
              <Info className="h-5 w-5" />
            </span>
            <div>
              <h1
                aria-label="Acerca de PosterTime"
                className="text-xl sm:text-2xl font-black tracking-tight text-white leading-tight"
              >
                Acerca de Poster<span className="text-indigo-400">Time</span>
              </h1>
              <p className="text-xs text-slate-400">
                Catálogo versión {manifest.version} actualizado el{' '}
                {formatSpanishDate(manifest.generatedAt)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBack}
            aria-label="Volver"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/80 hover:bg-slate-800 hover:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Volver</span>
          </button>
        </header>

        {/* Contenido desplazable sin barra visible */}
        <div className="no-scrollbar flex-1 min-h-0 overflow-y-auto space-y-4">
          {/* Resumen del catálogo estático */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/65 p-3 text-center">
              <Layers className="h-4 w-4 text-indigo-400 mx-auto mb-1" />
              <p className="text-lg sm:text-xl font-black text-white leading-none">
                {grandTotal}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Obras curadas</p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/65 p-3 text-center">
              <Film className="h-4 w-4 text-indigo-400 mx-auto mb-1" />
              <p className="text-lg sm:text-xl font-black text-white leading-none">
                {moviesTotal}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Películas</p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/65 p-3 text-center">
              <Tv className="h-4 w-4 text-violet-400 mx-auto mb-1" />
              <p className="text-lg sm:text-xl font-black text-white leading-none">
                {animeTotal}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Series de Anime</p>
            </div>
          </div>

          {/* Uso de APIs y arquitectura sin consumo en partida */}
          <article className="rounded-2xl border border-slate-800/90 bg-slate-950/60 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Database className="h-4 w-4 text-indigo-400 shrink-0" />
              <h2>Fuentes de datos y uso de APIs</h2>
            </div>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              PosterTime funciona como una aplicación estática que no realiza
              consultas a APIs externas mientras juegas. Toda la información
              cronológica y las direcciones públicas de los pósteres fueron
              recopiladas y filtradas previamente mediante herramientas offline.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 flex flex-col justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-white mb-1">
                    The Movie Database
                  </p>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Este producto utiliza datos de la API de TMDB pero no está
                    avalado ni certificado por TMDB.
                  </p>
                </div>
                <a
                  href="https://www.themoviedb.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-400 hover:text-indigo-300 w-fit"
                >
                  <span>Visitar TMDB</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 flex flex-col justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-white mb-1">
                    AniList GraphQL
                  </p>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Metadatos públicos de series de televisión de anime
                    curados priorizando el año de estreno de su primera
                    temporada.
                  </p>
                </div>
                <a
                  href="https://anilist.co/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-400 hover:text-violet-300 w-fit"
                >
                  <span>Visitar AniList</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </article>

          {/* Privacidad y derechos */}
          <article className="rounded-2xl border border-slate-800/90 bg-slate-950/60 p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              <h2>Privacidad y propiedad intelectual</h2>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              El juego es de uso personal y gratuito, sin registro de cuentas,
              cookies de rastreo ni envío de datos personales a servidores
              externos. Todas las imágenes promocionales, títulos y marcas
              pertenecen a sus respectivos estudios, productoras y titulares de
              derechos, mostrándose únicamente con fines culturales e
              informativos.
            </p>
          </article>

          {/* Crédito del autor y reporte de bugs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <article className="rounded-2xl border border-slate-800/90 bg-slate-950/60 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <UserRound className="h-4 w-4 text-amber-400 shrink-0" />
                <h2>Creado por</h2>
              </div>
              <a
                href="https://pahumada.cl"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-300 hover:text-amber-200"
              >
                <span>pahumada.cl</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </article>

            <article className="rounded-2xl border border-slate-800/90 bg-slate-950/60 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Bug className="h-4 w-4 text-rose-400 shrink-0" />
                <h2>¿Encontraste un fallo?</h2>
              </div>
              <a
                href={buildBugReportUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-300 hover:text-rose-200"
              >
                <span>Reportar bug</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </article>
          </div>
        </div>
      </section>
    </div>
  );
}
