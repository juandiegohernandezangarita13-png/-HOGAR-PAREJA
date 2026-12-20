import React from 'react';
import {
  ShoppingCart,
  Package,
  ScanLine,
  Receipt,
  Users,
  ShoppingBag,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Language } from '../i18n/translations';

const LANGUAGES: Array<{ code: Language; label: string }> = [
  { code: 'pl', label: 'PL' },
  { code: 'es', label: 'ES' },
  { code: 'en', label: 'EN' },
];

export const Header: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    stats,
    syncStatus,
    connectedDevices,
    householdCode,
    setShowShareModal,
    language,
    setLanguage,
    t,
  } = useApp();

  const statusDotClass =
    syncStatus === 'synced'
      ? 'bg-accent'
      : syncStatus === 'connecting'
      ? 'bg-warning'
      : 'bg-muted/50';

  const navItems: Array<{
    id: 'shopping' | 'pantry' | 'scanner' | 'expenses';
    label: string;
    icon: React.ReactNode;
    badge?: number;
    badgeTone?: 'accent' | 'warning';
  }> = [
    {
      id: 'shopping',
      label: t.tabShopping,
      icon: <ShoppingCart className="w-4 h-4" strokeWidth={1.75} />,
      badge: stats.shoppingPending > 0 ? stats.shoppingPending : undefined,
      badgeTone: 'accent',
    },
    {
      id: 'pantry',
      label: t.tabPantry,
      icon: <Package className="w-4 h-4" strokeWidth={1.75} />,
      badge:
        stats.pantryExpired + stats.pantryExpiringSoon > 0
          ? stats.pantryExpired + stats.pantryExpiringSoon
          : undefined,
      badgeTone: 'warning',
    },
    {
      id: 'scanner',
      label: t.tabScanner,
      icon: <ScanLine className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'expenses',
      label: t.tabExpenses,
      icon: <Receipt className="w-4 h-4" strokeWidth={1.75} />,
    },
  ];

  return (
    <header className="sticky top-0 z-40 bg-paper/95 backdrop-blur-md border-b border-hairline safe-top">
      <div className="max-w-4xl mx-auto px-4">
        <div className="flex items-center justify-between h-14 gap-2">
          {/* Identidad + Estado de túnel privado */}
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
            <div className="w-8 h-8 rounded-row bg-accent flex items-center justify-center text-white shrink-0">
              <ShoppingBag className="w-4 h-4" strokeWidth={1.75} />
            </div>

            <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
              <span className="font-semibold text-[15px] tracking-tight text-ink whitespace-nowrap">
                ComprAI
              </span>

              <button
                type="button"
                onClick={() => setShowShareModal(true)}
                className="min-h-[32px] px-2 py-1 inline-flex items-center gap-1.5 rounded-full bg-surface border border-hairline hover:bg-subtle active:scale-[0.98] transition-colors duration-150 cursor-pointer min-w-0 max-w-[104px] sm:max-w-none"
                title={t.shareModalTitle}
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotClass}`} />
                <span className="text-[11px] font-medium text-muted truncate tabular-nums">
                  {householdCode}
                </span>
                {connectedDevices > 1 && (
                  <span className="text-[10px] font-semibold text-accent tabular-nums shrink-0">
                    · {connectedDevices}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Navegación Desktop + Controles */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Tabs en escritorio */}
            <nav className="hidden sm:flex items-center gap-1 mr-1" aria-label="Navegación principal">
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-row text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer ${
                      isActive
                        ? 'bg-accent-soft text-accent font-semibold'
                        : 'text-muted hover:text-ink hover:bg-subtle'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span
                        className={`text-[11px] px-1.5 py-0.2 rounded-full tabular-nums font-semibold ${
                          item.badgeTone === 'warning'
                            ? 'bg-warning-soft text-warning'
                            : isActive
                            ? 'bg-accent text-white'
                            : 'bg-subtle text-ink'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Selector de idioma sobrio */}
            <div
              className="flex items-center bg-subtle p-0.5 rounded-row border border-hairline"
              role="group"
              aria-label="Idioma"
            >
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLanguage(lang.code)}
                  className={`min-w-[30px] min-h-[30px] px-1.5 rounded-[6px] text-[11px] font-semibold transition-colors duration-150 cursor-pointer ${
                    language === lang.code
                      ? 'bg-surface text-ink border border-hairline/80'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>

            {/* Botón Pareja / Hogar (44x44 en móvil) */}
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-[34px] sm:px-2.5 flex items-center justify-center gap-1.5 rounded-row border border-hairline bg-surface hover:bg-subtle text-ink active:scale-[0.98] transition-colors duration-150 cursor-pointer"
              title={t.shareModalTitle}
              aria-label={t.coupleMobile}
            >
              <Users className="w-4 h-4 text-accent" strokeWidth={1.75} />
              <span className="hidden md:inline text-xs font-medium">{t.coupleMobile}</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
