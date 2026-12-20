import React, { useEffect, useRef, useState } from 'react';
import { Megaphone, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

const ADSENSE_CLIENT_ID = 'ca-pub-1165320002460420';
const ADSENSE_SLOT_ID =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_ADSENSE_SLOT_ID?.trim() || '';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

interface AdSenseSlotProps {
  slotId: string;
  format?: 'auto' | 'horizontal';
  className?: string;
}

const AdSenseSlot: React.FC<AdSenseSlotProps> = ({
  slotId,
  format = 'horizontal',
  className = '',
}) => {
  const pushedRef = useRef(false);

  useEffect(() => {
    if (pushedRef.current || !slotId) return;
    pushedRef.current = true;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // Ignorar errores si AdBlock está activo o el script aún no termina de cargar
    }
  }, [slotId]);

  return (
    <ins
      className={`adsbygoogle block ${className}`}
      style={{ display: 'block' }}
      data-ad-client={ADSENSE_CLIENT_ID}
      data-ad-slot={slotId}
      data-ad-format={format}
      data-full-width-responsive="true"
    />
  );
};

/**
 * Espacio publicitario inferior discreto conectado a Google AdSense (ca-pub-1165320002460420).
 */
export const BottomAdBanner: React.FC = () => {
  const { t } = useApp();
  const [minimized, setMinimized] = useState(false);

  if (minimized) {
    return (
      <div className="fixed bottom-[72px] sm:bottom-4 right-4 z-30 safe-bottom">
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="min-h-[36px] bg-surface hover:bg-subtle text-muted hover:text-ink text-[11px] font-medium py-1 px-2.5 rounded-full border border-hairline flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          title={t.adTitle}
        >
          <Megaphone className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
          <span>{t.adBadge}</span>
        </button>
      </div>
    );
  }

  return (
    <>
      {/* 1. Versión Móvil encima de la barra inferior */}
      <div className="sm:hidden fixed bottom-[65px] left-0 right-0 z-30 px-3 pointer-events-none safe-bottom">
        <div className="max-w-md mx-auto pointer-events-auto bg-surface/95 backdrop-blur-md text-ink rounded-row border border-hairline px-3 py-1.5">
          {ADSENSE_SLOT_ID ? (
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-muted">
                  {t.adBadge}
                </span>
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  className="min-w-[32px] min-h-[32px] -mr-1.5 flex items-center justify-center text-muted hover:text-ink rounded-row transition-colors duration-150 cursor-pointer"
                  aria-label="Cerrar anuncio"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>
              <div className="min-h-[50px] overflow-hidden rounded-[6px] bg-subtle/60">
                <AdSenseSlot slotId={ADSENSE_SLOT_ID} format="horizontal" />
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="text-[9px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded bg-subtle text-muted border border-hairline shrink-0">
                  {t.adBadge}
                </span>
                <p className="text-[11px] text-muted truncate">
                  {t.adSamplePromo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMinimized(true)}
                className="min-w-[36px] min-h-[36px] -mr-1 flex items-center justify-center text-muted hover:text-ink rounded-row transition-colors duration-150 cursor-pointer shrink-0"
                aria-label="Cerrar anuncio"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Versión Escritorio */}
      <aside aria-label={t.adTitle} className="hidden sm:block max-w-3xl mx-auto w-full px-4 my-4">
        <div className="bg-surface text-ink rounded-row px-4 py-3 border border-hairline">
          {ADSENSE_SLOT_ID ? (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-muted">
                  {t.adBadge} · Google AdSense
                </span>
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  className="p-1 text-muted hover:text-ink rounded-row hover:bg-subtle transition-colors duration-150 cursor-pointer"
                  title="Ocultar"
                >
                  <X className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
              <div className="min-h-[90px] overflow-hidden rounded-[6px] bg-subtle/60">
                <AdSenseSlot slotId={ADSENSE_SLOT_ID} format="horizontal" />
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded bg-subtle text-muted border border-hairline shrink-0">
                  {t.adBadge}
                </span>
                <p className="text-xs text-muted truncate">
                  {t.adSamplePromo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMinimized(true)}
                className="p-1.5 text-muted hover:text-ink rounded-row hover:bg-subtle transition-colors duration-150 cursor-pointer shrink-0"
                title="Ocultar"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
