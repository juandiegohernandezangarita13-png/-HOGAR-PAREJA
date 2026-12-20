import React, { useEffect } from 'react';
import { Header } from './components/Header';
import { ShoppingList } from './components/ShoppingList';
import { PantryView } from './components/PantryView';
import { ReceiptScanner } from './components/ReceiptScanner';
import { ExpensesView } from './components/ExpensesView';
import { ShareHouseholdModal } from './components/ShareHouseholdModal';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import { BottomAdBanner } from './components/BottomAdBanner';
import { useApp } from './context/AppContext';
import { initializeNativeApp } from './services/nativePlugins';
import { ShoppingCart, Package, ScanLine, Receipt, ShieldCheck } from 'lucide-react';

export const App: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    stats,
    t,
    showPrivacyModal,
    setShowPrivacyModal,
  } = useApp();

  useEffect(() => {
    initializeNativeApp();
  }, []);

  const mobileTabs: Array<{
    id: 'shopping' | 'pantry' | 'scanner' | 'expenses';
    label: string;
    icon: React.ReactNode;
    badge?: number;
    badgeTone?: 'accent' | 'warning';
  }> = [
    {
      id: 'shopping',
      label: t.tabShopping,
      icon: <ShoppingCart className="w-5 h-5" strokeWidth={1.75} />,
      badge: stats.shoppingPending > 0 ? stats.shoppingPending : undefined,
      badgeTone: 'accent',
    },
    {
      id: 'pantry',
      label: t.tabPantry,
      icon: <Package className="w-5 h-5" strokeWidth={1.75} />,
      badge:
        stats.pantryExpired + stats.pantryExpiringSoon > 0
          ? stats.pantryExpired + stats.pantryExpiringSoon
          : undefined,
      badgeTone: 'warning',
    },
    {
      id: 'scanner',
      label: t.tabScanner,
      icon: <ScanLine className="w-5 h-5" strokeWidth={1.75} />,
    },
    {
      id: 'expenses',
      label: t.tabExpenses,
      icon: <Receipt className="w-5 h-5" strokeWidth={1.75} />,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink pb-32 sm:pb-10">
      <Header />
      <ShareHouseholdModal />
      <PrivacyPolicyModal
        isOpen={showPrivacyModal}
        onClose={() => setShowPrivacyModal(false)}
      />

      {/* Contenido Principal centrado (móvil nativo / escritorio contenido) */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-5 sm:py-7">
        {activeTab === 'shopping' && <ShoppingList />}
        {activeTab === 'pantry' && <PantryView />}
        {activeTab === 'scanner' && <ReceiptScanner />}
        {activeTab === 'expenses' && <ExpensesView />}
      </main>

      {/* Espacio publicitario discreto (Google AdSense) */}
      <BottomAdBanner />

      {/* Footer sobrio */}
      <footer className="mt-auto border-t border-hairline py-4 text-xs text-muted">
        <div className="max-w-3xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            <strong className="font-medium text-ink">{t.appName}</strong> · {t.footerDescription}
          </span>
          <button
            type="button"
            onClick={() => setShowPrivacyModal(true)}
            className="min-h-[44px] sm:min-h-[32px] px-2 inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
            <span>{t.privacyPolicy}</span>
          </button>
        </div>
      </footer>

      {/* Bottom Navigation móvil fija respetando safe-area-inset-bottom y área >= 44x44 */}
      <nav
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-md border-t border-hairline safe-bottom"
        aria-label="Navegación móvil"
      >
        <div className="grid grid-cols-4 h-16 max-w-md mx-auto px-1">
          {mobileTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 rounded-row transition-colors duration-150 active:scale-[0.97] cursor-pointer ${
                  isActive ? 'text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                <div className="relative">
                  {tab.icon}
                  {tab.badge !== undefined && (
                    <span
                      className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-semibold flex items-center justify-center tabular-nums ${
                        tab.badgeTone === 'warning'
                          ? 'bg-warning text-white'
                          : 'bg-accent text-white'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span className={`text-[11px] leading-none ${isActive ? 'font-semibold' : 'font-medium'}`}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export default App;
