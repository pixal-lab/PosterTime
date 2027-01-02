import type { ReactNode } from 'react';

export interface AppShellProps {
  header?: ReactNode;
  footer?: ReactNode;
  className?: string;
  bodyClassName?: string;
  /**
   * Solo usar como red de seguridad en listas dinámicas que puedan crecer
   * (ej. lobby con 8 jugadores en pantallas muy bajas). Por defecto: sin scroll vertical.
   */
  scrollableBody?: boolean;
  children: ReactNode;
}

/**
 * Contenedor estándar de pantalla completa (100dvh, cero scroll vertical por defecto).
 * Respeta las safe-areas de iOS/Android cuando `viewport-fit=cover` está activo.
 */
export function AppShell({
  header,
  footer,
  className = '',
  bodyClassName = '',
  scrollableBody = false,
  children,
}: AppShellProps) {
  return (
    <div
      className={`h-full w-full overflow-hidden flex flex-col bg-slate-950 text-white ${className}`}
    >
      {header && (
        <div className="shrink-0 pt-[env(safe-area-inset-top)]">{header}</div>
      )}

      <div
        className={`flex-1 min-h-0 flex flex-col ${
          scrollableBody
            ? 'overflow-y-auto overflow-x-hidden overscroll-y-contain'
            : 'overflow-hidden'
        } ${bodyClassName}`}
      >
        {children}
      </div>

      {footer && (
        <div className="shrink-0 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {footer}
        </div>
      )}
    </div>
  );
}
