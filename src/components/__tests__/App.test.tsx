import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '@/App';
import type { StorageLike } from '@/services/dailyStorage';
import type { CatalogManifest, MediaCard } from '@/types/media';

function createMemoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const testManifest: CatalogManifest = {
  version: '0.1.0',
  generatedAt: '2026-12-29T00:00:00.000Z',
  counts: {
    movies: { popular: 450, extended: 1150 },
    anime: { popular: 400, extended: 600 },
  },
};

const demoCards: MediaCard[] = [
  {
    id: 'tmdb-101',
    title: 'Obra Secreta Alfa',
    originalTitle: 'Alpha',
    year: 1980,
    posterUrl: 'https://image.tmdb.org/t/p/w500/alfa.jpg',
    genres: ['Acción'],
    externalUrl: 'https://www.themoviedb.org/movie/101',
  },
  {
    id: 'tmdb-102',
    title: 'Obra Secreta Beta',
    originalTitle: 'Beta',
    year: 1995,
    posterUrl: 'https://image.tmdb.org/t/p/w500/beta.jpg',
    genres: ['Drama'],
    externalUrl: 'https://www.themoviedb.org/movie/102',
  },
  {
    id: 'tmdb-103',
    title: 'Obra Secreta Gamma',
    originalTitle: 'Gamma',
    year: 2005,
    posterUrl: 'https://image.tmdb.org/t/p/w500/gamma.jpg',
    genres: ['Ciencia ficción'],
    externalUrl: 'https://www.themoviedb.org/movie/103',
  },
  {
    id: 'tmdb-104',
    title: 'Obra Secreta Delta',
    originalTitle: 'Delta',
    year: 2015,
    posterUrl: 'https://image.tmdb.org/t/p/w500/delta.jpg',
    genres: ['Suspense'],
    externalUrl: 'https://www.themoviedb.org/movie/104',
  },
  {
    id: 'tmdb-105',
    title: 'Obra Secreta Epsilon',
    originalTitle: 'Epsilon',
    year: 2022,
    posterUrl: 'https://image.tmdb.org/t/p/w500/epsilon.jpg',
    genres: ['Animación'],
    externalUrl: 'https://www.themoviedb.org/movie/105',
  },
];

function findYearByPosterSrc(src: string): number {
  const found = demoCards.find((c) => c.posterUrl === src);
  if (!found) {
    throw new Error(`No se encontró carta demo para src=${src}`);
  }
  return found.year;
}

function getRenderedTimelineYears(): number[] {
  const track = screen.getByLabelText('Línea de tiempo');
  const articles = within(track).getAllByRole('article');
  return articles.map((article) => Number(article.getAttribute('data-year')));
}

describe('Integración UI MVP — PosterTime', () => {
  it('permite cambiar categoría y dificultad en el Home comercial actualizando el botón Jugar', async () => {
    const user = userEvent.setup();
    render(<App manifest={testManifest} enablePreload={false} />);

    expect(
      screen.getByRole('button', { name: 'Jugar 450' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Todo/i }));
    expect(
      screen.getByRole('button', { name: 'Jugar 1600' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Anime/i }));
    expect(
      screen.getByRole('button', { name: 'Jugar 1000' }),
    ).toBeInTheDocument();

    // Abrir página "Acerca de" y verificar atribuciones y totales
    await user.click(screen.getByRole('button', { name: /Acerca de/i }));
    expect(
      screen.getByRole('heading', { name: /Acerca de PosterTime/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('2600')).toBeInTheDocument();
    expect(screen.getByText(/The Movie Database/i)).toBeInTheDocument();
    expect(screen.getByText(/AniList GraphQL/i)).toBeInTheDocument();

    // Regresar al Home
    await user.click(screen.getByRole('button', { name: /Volver/i }));
    expect(
      screen.getByRole('button', { name: 'Jugar 1000' }),
    ).toBeInTheDocument();
  });

  it('juega una partida completa probando zoom en carta misteriosa y en línea de tiempo, fallo reubicado, victoria y compartir', async () => {
    const user = userEvent.setup();
    const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText');
    const provider = vi.fn().mockResolvedValue(demoCards);

    render(
      <App
        manifest={testManifest}
        catalogProvider={provider}
        enablePreload={false}
        initialLives={3}
        targetScore={2}
        seed="ui-partida-fija"
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Jugar 450' }));
    expect(provider).toHaveBeenCalledWith('movies', 'popular');

    // Estado inicial: 1 carta ancla, 3 vidas, 0 de 2 aciertos
    expect(
      screen.getByLabelText('Vidas restantes: 3 de 3'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Aciertos: 0 de 2')).toBeInTheDocument();

    // 1) Zoom de carta misteriosa (no debe filtrar su título ni año)
    const mysteryImg = screen.getByAltText(
      'Póster misterioso actual',
    ) as HTMLImageElement;
    const mysteryCardObj = demoCards.find(
      (c) => c.posterUrl === mysteryImg.src,
    )!;
    expect(screen.queryByText(mysteryCardObj.title)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ampliar póster' }));
    const mysteryDialog = screen.getByRole('dialog', {
      name: 'Vista ampliada del póster',
    });
    expect(mysteryDialog).toBeInTheDocument();
    expect(
      within(mysteryDialog).queryByText(mysteryCardObj.title),
    ).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.queryByRole('dialog', { name: 'Vista ampliada del póster' }),
    ).not.toBeInTheDocument();

    // 2) Botón discreto de zoom sobre la carta ancla de la línea de tiempo (sí muestra su título y año)
    const track = screen.getByLabelText('Línea de tiempo');
    const anchorArticle = within(track).getAllByRole('article')[0];
    const anchorZoomBtn = within(anchorArticle).getByRole('button', {
      name: /Ver póster de/i,
    });
    await user.click(anchorZoomBtn);

    const timelineDialog = screen.getByRole('dialog', {
      name: 'Vista ampliada del póster',
    });
    expect(timelineDialog).toBeInTheDocument();
    const anchorYearStr = String(anchorArticle.getAttribute('data-year'));
    expect(within(timelineDialog).getByText(anchorYearStr)).toBeInTheDocument();

    await user.click(
      within(timelineDialog).getByRole('button', {
        name: 'Cerrar vista ampliada',
      }),
    );
    expect(
      screen.queryByRole('dialog', { name: 'Vista ampliada del póster' }),
    ).not.toBeInTheDocument();

    // Turno 1: forzar un fallo colocando la carta en el lado opuesto al año del ancla
    const initialYears = getRenderedTimelineYears();
    expect(initialYears).toHaveLength(1);
    const firstTurnYear = findYearByPosterSrc(mysteryImg.src);
    const wrongSlotIndex = firstTurnYear < initialYears[0] ? 1 : 0;

    await user.click(screen.getByTestId(`timeline-slot-${wrongSlotIndex}`));

    expect(
      screen.getByLabelText('Vidas restantes: 2 de 3'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('status', { name: 'Resultado del último turno' }),
    ).toHaveAttribute('data-turn-result', 'miss');

    // La línea ahora tiene 2 cartas ordenadas cronológicamente
    const yearsAfterMiss = getRenderedTimelineYears();
    expect(yearsAfterMiss).toHaveLength(2);
    expect(yearsAfterMiss[0]).toBeLessThanOrEqual(yearsAfterMiss[1]);

    // Turnos 2 y 3: colocar correctamente 2 cartas para ganar (targetScore = 2)
    for (let hit = 0; hit < 2; hit++) {
      const currentImg = screen.getByAltText(
        'Póster misterioso actual',
      ) as HTMLImageElement;
      const cardYear = findYearByPosterSrc(currentImg.src);
      const timelineYears = getRenderedTimelineYears();
      const validIdx = timelineYears.findIndex((y) => y >= cardYear);
      const slotIdx = validIdx === -1 ? timelineYears.length : validIdx;

      await user.click(screen.getByTestId(`timeline-slot-${slotIdx}`));
    }

    // Pantalla de Victoria con iconos SVG de secuencia (1 fallo, 2 aciertos)
    expect(
      screen.getByRole('heading', { name: 'Victoria' }),
    ).toBeInTheDocument();

    // Foco visual del error cometido (insignia roja de intento vs verde de año real, sin texto redundante)
    const errorSpotlight = screen.getByRole('region', {
      name: 'Detalle del error',
    });
    expect(
      errorSpotlight.querySelector('[data-error-badge="attempt"]'),
    ).not.toBeNull();
    expect(
      errorSpotlight.querySelector('[data-error-badge="actual"]'),
    ).toHaveTextContent(String(firstTurnYear));

    // Línea cronológica horizontal final con las 4 cartas (1 ancla + 1 error + 2 aciertos)
    const finalTimeline = screen.getByLabelText('Línea cronológica final');
    const finalCards = within(finalTimeline).getAllByRole('article');
    expect(finalCards).toHaveLength(4);
    const states = finalCards.map((c) => c.getAttribute('data-card-state'));
    expect(states.filter((s) => s === 'anchor')).toHaveLength(1);
    expect(states.filter((s) => s === 'miss')).toHaveLength(1);
    expect(states.filter((s) => s === 'hit')).toHaveLength(2);

    const turnSequence = screen.getByLabelText('Secuencia de turnos');
    const outcomes = Array.from(
      turnSequence.querySelectorAll('[data-outcome]'),
    ).map((el) => el.getAttribute('data-outcome'));
    expect(outcomes).toEqual(['miss', 'hit', 'hit']);

    // Compartir al portapapeles sin spoilers
    await user.click(screen.getByRole('button', { name: /Compartir/i }));
    expect(writeTextSpy).toHaveBeenCalledTimes(1);
    const copiedPayload = String(writeTextSpy.mock.calls[0][0]);
    expect(copiedPayload).toContain('http://postertime.pahumada.cl/');
    expect(copiedPayload).not.toContain('Obra Secreta');
    expect(screen.getByRole('button', { name: /Copiado/i })).toBeInTheDocument();

    // Volver al Home comercial
    await user.click(screen.getByRole('button', { name: 'Inicio' }));
    expect(screen.getByRole('button', { name: 'Jugar 450' })).toBeInTheDocument();
  });

  it('reemplaza automáticamente un póster con error de carga sin penalizar vidas y llega a derrota al agotar vidas', async () => {
    const user = userEvent.setup();
    const provider = vi.fn().mockResolvedValue(demoCards);

    render(
      <App
        manifest={testManifest}
        catalogProvider={provider}
        enablePreload={false}
        initialLives={1}
        targetScore={10}
        seed="ui-error-y-derrota"
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Jugar 450' }));

    const firstImg = screen.getByAltText(
      'Póster misterioso actual',
    ) as HTMLImageElement;
    const brokenSrc = firstImg.src;

    // Simular caída de imagen en el CDN
    fireEvent.error(firstImg);

    const replacedImg = screen.getByAltText(
      'Póster misterioso actual',
    ) as HTMLImageElement;
    expect(replacedImg.src).not.toBe(brokenSrc);
    expect(
      screen.getByLabelText('Vidas restantes: 1 de 1'),
    ).toBeInTheDocument();

    // Fallar el único intento para verificar pantalla de Fin de la partida
    const anchorYear = getRenderedTimelineYears()[0];
    const currentYear = findYearByPosterSrc(replacedImg.src);
    const wrongSlot = currentYear < anchorYear ? 1 : 0;

    await user.click(screen.getByTestId(`timeline-slot-${wrongSlot}`));
    expect(
      screen.getByRole('heading', { name: 'Fin de la partida' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Detalle del error' }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText('Línea cronológica final'),
    ).toBeInTheDocument();

    // Reiniciar desde la pantalla final
    await user.click(screen.getByRole('button', { name: /Rejugar/i }));
    expect(
      screen.getByLabelText('Vidas restantes: 1 de 1'),
    ).toBeInTheDocument();
  });

  it('muestra el crédito a pahumada.cl con enlace en el Home y en Acerca de', async () => {
    const user = userEvent.setup();
    render(<App manifest={testManifest} enablePreload={false} />);

    expect(
      screen.getByRole('link', { name: /pahumada\.cl/i }),
    ).toHaveAttribute('href', 'https://pahumada.cl');

    await user.click(screen.getByRole('button', { name: /Acerca de/i }));
    expect(
      screen.getByRole('link', { name: /pahumada\.cl/i }),
    ).toHaveAttribute('href', 'https://pahumada.cl');
  });

  it('juega el reto diario: sin reinicio, persiste el resultado, registra racha y no permite rejugarlo', async () => {
    const user = userEvent.setup();
    const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText');
    const provider = vi.fn().mockResolvedValue(demoCards);
    const storage = createMemoryStorage();
    const now = () => new Date(2026, 11, 30, 12, 0, 0); // Diario #2

    render(
      <App
        manifest={testManifest}
        catalogProvider={provider}
        enablePreload={false}
        targetScore={2}
        now={now}
        storage={storage}
      />,
    );

    // Aunque se elija "Todo", el diario usa siempre el catálogo Populares
    await user.click(screen.getByRole('button', { name: /Todo/i }));
    const dailyBtn = screen.getByRole('button', { name: 'Reto diario #2' });
    expect(dailyBtn).toHaveAttribute('data-daily-status', 'new');
    await user.click(dailyBtn);
    expect(provider).toHaveBeenCalledWith('movies', 'popular');

    // En el diario no existe el botón Reiniciar
    expect(
      screen.queryByRole('button', { name: 'Reiniciar' }),
    ).not.toBeInTheDocument();

    // Primera carta: acertar y salir a mitad del reto
    const placeCorrectly = async () => {
      const img = screen.getByAltText(
        'Póster misterioso actual',
      ) as HTMLImageElement;
      const year = findYearByPosterSrc(img.src);
      const years = getRenderedTimelineYears();
      const idx = years.findIndex((y) => y >= year);
      await user.click(
        screen.getByTestId(`timeline-slot-${idx === -1 ? years.length : idx}`),
      );
    };

    await placeCorrectly();
    expect(screen.getByLabelText('Aciertos: 1 de 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Inicio' }));

    // Al volver se retoma el mismo progreso
    expect(
      screen.getByRole('button', { name: 'Reto diario #2' }),
    ).toHaveAttribute('data-daily-status', 'in-progress');
    await user.click(screen.getByRole('button', { name: 'Reto diario #2' }));
    expect(screen.getByLabelText('Aciertos: 1 de 2')).toBeInTheDocument();
    expect(provider).toHaveBeenCalledTimes(1);

    await placeCorrectly();
    expect(screen.getByRole('heading', { name: 'Victoria' })).toBeInTheDocument();

    const statsRegion = screen.getByRole('region', {
      name: 'Estadísticas del reto diario',
    });
    expect(within(statsRegion).getByText('Diario #2')).toBeInTheDocument();
    expect(within(statsRegion).getByTestId('daily-streak')).toHaveTextContent('1');
    expect(within(statsRegion).getByTestId('daily-accuracy')).toHaveTextContent('100%');
    expect(within(statsRegion).getByText('12h 0m')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Compartir/i }));
    expect(String(writeTextSpy.mock.lastCall?.[0])).toContain('Diario #2');

    // Volver: el diario queda como jugado y reabrirlo muestra el resultado, no una nueva partida
    await user.click(screen.getByRole('button', { name: 'Inicio' }));
    const doneBtn = screen.getByRole('button', { name: 'Reto diario #2' });
    expect(doneBtn).toHaveAttribute('data-daily-status', 'done');
    await user.click(doneBtn);
    expect(screen.getByRole('heading', { name: 'Victoria' })).toBeInTheDocument();

    // "Libre" inicia una partida normal (con Reiniciar disponible)
    await user.click(screen.getByRole('button', { name: /Libre/i }));
    expect(screen.getByRole('button', { name: 'Reiniciar' })).toBeInTheDocument();
    expect(
      JSON.parse(storage.getItem('postertime:daily:stats:movies') ?? '{}'),
    ).toMatchObject({ played: 1, wins: 1, currentStreak: 1 });
  });

  it('incluye el link de reportar bug sin seed en Home y con seed en partida', async () => {
    const user = userEvent.setup();
    const provider = vi.fn().mockResolvedValue(demoCards);

    render(
      <App
        manifest={testManifest}
        catalogProvider={provider}
        enablePreload={false}
        seed="seed-bug-test"
      />,
    );

    const homeBugLink = screen.getByRole('link', { name: /Reportar bug/i });
    expect(homeBugLink.getAttribute('href')).not.toContain('seed-bug-test');
    expect(homeBugLink.getAttribute('href')).toContain(
      'https://github.com/pixal-lab/PosterTime/issues/new',
    );

    await user.click(screen.getByRole('button', { name: /Jugar 450/i }));
    const hudBugLink = screen.getByRole('link', { name: /Reportar bug/i });
    expect(hudBugLink.getAttribute('href')).toContain('seed-bug-test');
  });

  it('juega el modo contrarreloj de 30s con vidas infinitas y termina al llegar a 0', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({
        advanceTimers: vi.advanceTimersByTime,
      });
      const provider = vi.fn().mockResolvedValue(demoCards);

      render(
        <App
          manifest={testManifest}
          catalogProvider={provider}
          enablePreload={false}
          seed="ui-timed-seed"
        />,
      );

      await user.click(
        screen.getByRole('button', { name: 'Jugar contrarreloj 30s' }),
      );

      expect(screen.getByTestId('timed-clock')).toHaveTextContent('0:30');
      expect(screen.getByLabelText('Vidas infinitas')).toBeInTheDocument();

      // Avanzar 30 ticks de 1 segundo para terminar el reto
      await act(async () => {
        for (let i = 0; i < 30; i++) {
          await vi.advanceTimersByTimeAsync(1_000);
        }
      });

      expect(
        screen.getByRole('heading', { name: 'Tiempo terminado' }),
      ).toBeInTheDocument();
      const bugLink = screen.getByRole('link', { name: /Reportar bug/i });
      expect(bugLink.getAttribute('href')).toContain('ui-timed-seed');
    } finally {
      vi.useRealTimers();
    }
  });

  it('permite configurar filtros por década, género y reglas de partida en el modal', async () => {
    const user = userEvent.setup();
    const provider = vi.fn().mockResolvedValue(demoCards);

    render(
      <App
        manifest={testManifest}
        catalogProvider={provider}
        enablePreload={false}
        seed="ui-config-seed"
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Configurar partida' }));
    const dialog = screen.getByRole('dialog', { name: 'Configurar partida' });
    expect(dialog).toBeInTheDocument();

    // Elegir meta 5 cartas y 1 vida
    await user.click(within(dialog).getByRole('button', { name: 'Meta 5 cartas' }));
    await user.click(within(dialog).getByRole('button', { name: '1 vida' }));

    // Filtrar por década 90s y 2000s (coinciden 2 cartas demo: 1995 y 2005)
    await user.click(within(dialog).getByRole('button', { name: '90s' }));
    await user.click(within(dialog).getByRole('button', { name: '2000s' }));
    expect(
      await within(dialog).findByTestId('filtered-pool-count'),
    ).toHaveTextContent('2');

    // Con meta 5 y solo 2 cartas debe avisar y deshabilitar Jugar
    expect(within(dialog).getByRole('alert')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Listo' }));
    expect(screen.getByRole('button', { name: 'Jugar 2' })).toBeDisabled();
  });
});
