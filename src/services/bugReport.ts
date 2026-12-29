import { getDailyNumber } from '@/engine/daily';
import { formatFilterSummary, hasActiveFilters } from '@/engine/filters';
import type { GameSessionState } from '@/types/game';

export const GITHUB_ISSUES_NEW_URL =
  'https://github.com/pixal-lab/PosterTime/issues/new';

const VARIANT_LABEL: Record<GameSessionState['variant'], string> = {
  free: 'Libre',
  daily: 'Diario',
  timed: 'Contrarreloj',
};

const MODE_LABEL: Record<GameSessionState['mode'], string> = {
  movies: 'Películas',
  anime: 'Anime',
};

const DIFFICULTY_LABEL: Record<GameSessionState['difficulty'], string> = {
  popular: 'Populares',
  all: 'Todo',
};

/**
 * Construye un enlace a un nuevo GitHub Issue prellenado para reportar un bug.
 * Solo incluye datos de la partida (incluido el `seed`) cuando se pasa `session`.
 */
export function buildBugReportUrl(session?: GameSessionState | null): string {
  const sections: string[] = [
    '### Descripción del bug',
    'Describe brevemente qué ocurrió.',
    '',
    '### Pasos para reproducir',
    '1. ',
    '2. ',
  ];

  if (session) {
    const details: string[] = [
      `- **Modo de juego:** ${VARIANT_LABEL[session.variant]}`,
      `- **Categoría:** ${MODE_LABEL[session.mode]}`,
      `- **Dificultad:** ${DIFFICULTY_LABEL[session.difficulty]}`,
      `- **Seed:** \`${session.seed}\``,
      `- **Estado:** ${session.status}`,
      `- **Aciertos:** ${session.score}`,
      `- **Turnos jugados:** ${session.turns.length}`,
    ];

    if (session.variant === 'daily' && session.dailyDate) {
      details.push(
        `- **Reto diario:** #${getDailyNumber(session.dailyDate)} (${session.dailyDate})`,
      );
    }

    if (session.variant === 'timed' && session.timeLimitSeconds !== null) {
      details.push(
        `- **Duración contrarreloj:** ${session.timeLimitSeconds}s (restante: ${session.timeRemainingSeconds ?? 0}s)`,
      );
    }

    if (session.appliedFilters && hasActiveFilters(session.appliedFilters)) {
      details.push(
        `- **Filtros:** ${formatFilterSummary(session.mode, session.appliedFilters)}`,
      );
    }

    sections.push('', '### Datos de la partida', ...details);
  }

  const params = new URLSearchParams({
    labels: 'bug',
    title: '[Bug] ',
    body: sections.join('\n'),
  });

  return `${GITHUB_ISSUES_NEW_URL}?${params.toString()}`;
}
