import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
}

/**
 * Contenedor modal/bottom-sheet accesible con backdrop y panel emparejados (220ms ease-out),
 * área táctil >= 44px en botón de cierre y soporte de safe-area en móvil.
 */
export const BottomSheet: React.FC<BottomSheetProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = 'sm:max-w-lg',
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      {/* Backdrop emparejado (220ms ease-out) */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-ink/35 backdrop-blur-[2px] animate-backdrop-in"
        aria-hidden="true"
      />

      {/* Panel emparejado (220ms ease-out) */}
      <div
        className={`relative z-10 w-full ${maxWidthClass} bg-surface border border-hairline rounded-t-sheet sm:rounded-sheet shadow-[0_12px_36px_rgba(23,23,23,0.12)] max-h-[92vh] flex flex-col overflow-hidden animate-sheet-up sm:animate-panel-in safe-bottom`}
      >
        {(title || subtitle) && (
          <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-hairline bg-surface shrink-0">
            <div className="min-w-0">
              {title && (
                <h3 className="text-[15px] font-semibold text-ink leading-snug truncate">
                  {title}
                </h3>
              )}
              {subtitle && (
                <p className="text-xs text-muted mt-0.5 leading-snug">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] -mr-2 -my-1.5 flex items-center justify-center rounded-row text-muted hover:text-ink hover:bg-subtle active:scale-[0.98] transition-colors duration-150 cursor-pointer shrink-0"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto scrollbar-thin">{children}</div>

        {footer && (
          <div className="px-4 py-3 border-t border-hairline bg-paper shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
