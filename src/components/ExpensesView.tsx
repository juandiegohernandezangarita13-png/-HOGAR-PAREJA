import React, { useMemo, useState } from 'react';
import { Receipt, ScanLine, Store, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CategoryIcon } from './ui/CategoryIcon';

type PeriodFilter = '7d' | '30d' | 'all';

export const ExpensesView: React.FC = () => {
  const { pantryItems, getProductName, getCategoryName, setActiveTab, t } = useApp();
  const [period, setPeriod] = useState<PeriodFilter>('30d');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const pricedItems = useMemo(() => {
    const now = Date.now();
    const daysMs = period === '7d' ? 7 * 86400000 : period === '30d' ? 30 * 86400000 : Infinity;

    return pantryItems
      .filter((item) => typeof item.price === 'number' && item.price > 0)
      .filter((item) => {
        if (daysMs === Infinity) return true;
        const ts = new Date(item.purchaseDate).getTime();
        if (Number.isNaN(ts)) return true;
        return now - ts <= daysMs;
      })
      .sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate));
  }, [pantryItems, period]);

  const categoriesPresent = useMemo(
    () => Array.from(new Set(pricedItems.map((i) => i.categoryId))),
    [pricedItems]
  );

  const visibleItems = useMemo(() => {
    if (selectedCategory === 'all') return pricedItems;
    return pricedItems.filter((i) => i.categoryId === selectedCategory);
  }, [pricedItems, selectedCategory]);

  const totalSpent = useMemo(
    () => visibleItems.reduce((sum, item) => sum + (item.price || 0), 0),
    [visibleItems]
  );

  // Agrupación cronológica por fecha de compra
  const groupedByDate = useMemo(() => {
    const map = new Map<string, typeof visibleItems>();
    for (const item of visibleItems) {
      const date = item.purchaseDate || '—';
      const arr = map.get(date) || [];
      arr.push(item);
      map.set(date, arr);
    }
    return Array.from(map.entries());
  }, [visibleItems]);

  // Resumen por persona
  const byPerson = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of visibleItems) {
      const who = item.addedBy || '—';
      map.set(who, (map.get(who) || 0) + (item.price || 0));
    }
    return Array.from(map.entries()).filter(([who]) => who !== '—');
  }, [visibleItems]);

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">
          {t.expensesTitle}
        </h1>
        <p className="text-xs text-muted mt-0.5">{t.expensesSubtitle}</p>
      </div>

      {/* Resumen superior sereno */}
      <div className="bg-surface border border-hairline rounded-sheet p-4">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
              {t.expensesTotalLabel}
            </span>
            <p className="text-2xl font-semibold text-ink tabular-nums mt-0.5">
              {totalSpent.toFixed(2)} <span className="text-sm font-medium text-muted">PLN</span>
            </p>
          </div>

          <div className="text-right">
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
              {t.expensesItemsLabel}
            </span>
            <p className="text-lg font-semibold text-ink tabular-nums mt-0.5">
              {visibleItems.length}
            </p>
          </div>
        </div>

        {byPerson.length > 0 && (
          <div className="mt-3 pt-3 border-t border-hairline flex items-center gap-3 flex-wrap">
            {byPerson.map(([person, amount]) => (
              <div
                key={person}
                className="inline-flex items-center gap-1.5 text-xs text-muted bg-paper px-2.5 py-1 rounded-full border border-hairline"
              >
                <User className="w-3 h-3 text-accent" strokeWidth={1.75} />
                <span className="font-medium text-ink">{person}:</span>
                <span className="tabular-nums font-semibold text-ink">
                  {amount.toFixed(2)} zł
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filtros por periodo y categoría */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: '7d', label: t.expensesPeriod7d },
              { id: '30d', label: t.expensesPeriod30d },
              { id: 'all', label: t.expensesPeriodAll },
            ] as Array<{ id: PeriodFilter; label: string }>
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`min-h-[36px] px-3 rounded-full text-xs font-medium border transition-colors duration-150 cursor-pointer ${
                period === p.id
                  ? 'bg-ink text-white border-ink'
                  : 'bg-surface text-muted border-hairline hover:text-ink'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {categoriesPresent.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-thin pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`min-h-[34px] px-3 rounded-full text-xs font-medium whitespace-nowrap border transition-colors duration-150 cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-accent text-white border-accent'
                  : 'bg-surface text-muted border-hairline hover:text-ink'
              }`}
            >
              {t.filterAll}
            </button>
            {categoriesPresent.map((catId) => (
              <button
                key={catId}
                type="button"
                onClick={() => setSelectedCategory(catId)}
                className={`min-h-[34px] px-3 rounded-full text-xs font-medium whitespace-nowrap border inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                  selectedCategory === catId
                    ? 'bg-accent text-white border-accent'
                    : 'bg-surface text-muted border-hairline hover:text-ink'
                }`}
              >
                <CategoryIcon categoryId={catId} className="w-3.5 h-3.5" />
                <span>{getCategoryName(catId)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Lista cronológica */}
      {visibleItems.length === 0 ? (
        <div className="bg-surface border border-hairline rounded-sheet px-6 py-10 text-center">
          <div className="w-10 h-10 rounded-full bg-subtle text-muted flex items-center justify-center mx-auto mb-3">
            <Receipt className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <p className="text-sm font-medium text-ink">{t.expensesEmptyTitle}</p>
          <p className="text-xs text-muted mt-1 max-w-xs mx-auto">
            {t.expensesEmptySubtitle}
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('scanner')}
            className="mt-4 min-h-[44px] sm:min-h-[36px] px-3.5 py-2 rounded-row bg-accent hover:bg-accent-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-colors duration-150 cursor-pointer"
          >
            <ScanLine className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{t.expensesScanAction}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([date, dateItems]) => {
            const dayTotal = dateItems.reduce((s, i) => s + (i.price || 0), 0);
            return (
              <section key={date} className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted tabular-nums">
                    {date}
                  </span>
                  <span className="text-[11px] font-semibold text-ink tabular-nums">
                    {dayTotal.toFixed(2)} zł
                  </span>
                </div>

                <div className="bg-surface border border-hairline rounded-sheet divide-y divide-hairline overflow-hidden">
                  {dateItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="w-8 h-8 rounded-row bg-subtle text-muted flex items-center justify-center shrink-0">
                          <CategoryIcon categoryId={item.categoryId} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[14px] font-medium text-ink truncate">
                            {getProductName(item)}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] text-muted mt-0.5 truncate">
                            {item.sourceReceiptStore && (
                              <span className="inline-flex items-center gap-1">
                                <Store className="w-3 h-3" strokeWidth={1.75} />
                                {item.sourceReceiptStore}
                              </span>
                            )}
                            {item.addedBy && (
                              <span className="inline-flex items-center gap-1">
                                <User className="w-3 h-3" strokeWidth={1.75} />
                                {item.addedBy}
                              </span>
                            )}
                            <span className="tabular-nums">
                              {item.quantity} {item.unit}
                            </span>
                          </div>
                        </div>
                      </div>

                      <span className="text-sm font-semibold text-ink tabular-nums shrink-0">
                        {(item.price || 0).toFixed(2)} zł
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
