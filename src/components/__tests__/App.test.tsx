import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '@/App';
import type { CatalogManifest, MediaCard } from '@/types/media';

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

    await user.click(screen.getByRole('button', { name: /Jugar/i }));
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
    expect(screen.getByRole('button', { name: /Jugar/i })).toBeInTheDocument();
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

    await user.click(screen.getByRole('button', { name: /Jugar/i }));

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
});
