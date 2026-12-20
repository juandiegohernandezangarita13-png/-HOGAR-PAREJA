import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Check,
  ArrowRight,
  Search,
  ChevronDown,
  ChevronRight,
  ShoppingBag,
  ScanLine,
  User,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CATEGORIES, CATEGORY_LIST, detectCategoryAndShelfLife } from '../data/shelfLifeRules';
import { CategoryIcon } from './ui/CategoryIcon';

export const ShoppingList: React.FC = () => {
  const {
    shoppingItems,
    addShoppingItem,
    toggleShoppingItem,
    removeShoppingItem,
    clearCompletedShoppingItems,
    moveCompletedToPantry,
    setActiveTab,
    t,
    getCategoryName,
    getProductName,
    language,
  } = useApp();

  const [inputName, setInputName] = useState('');
  const [inputCategory, setInputCategory] = useState<string>('');
  const [inputQuantity, setInputQuantity] = useState(1);
  const [inputUnit, setInputUnit] = useState(language === 'pl' ? 'szt' : 'ud');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilterCategory, setSelectedFilterCategory] = useState<string>('all');
  const [completedOpen, setCompletedOpen] = useState(true);
  const quickInputRef = useRef<HTMLInputElement>(null);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputName.trim();
    if (!trimmed) return;

    const autoCategory = inputCategory || detectCategoryAndShelfLife(trimmed).categoryId;

    addShoppingItem({
      name: trimmed,
      categoryId: autoCategory,
      quantity: inputQuantity,
      unit: inputUnit,
    });

    setInputName('');
    setInputCategory('');
    setInputQuantity(1);
  };

  // Filtrado
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shoppingItems.filter((item) => {
      const matchesSearch =
        !q ||
        getProductName(item).toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        (item.rawName?.toLowerCase().includes(q) ?? false);
      const matchesCat =
        selectedFilterCategory === 'all' || item.categoryId === selectedFilterCategory;
      return matchesSearch && matchesCat;
    });
  }, [shoppingItems, searchQuery, selectedFilterCategory, getProductName]);

  const pendingItems = filteredItems.filter((i) => !i.isCompleted);
  const completedItems = filteredItems.filter((i) => i.isCompleted);

  // Agrupación de pendientes por categoría / pasillo
  const groupedPending = useMemo(() => {
    const groups = new Map<string, typeof pendingItems>();
    for (const item of pendingItems) {
      const catId = item.categoryId || 'otros';
      const arr = groups.get(catId) || [];
      arr.push(item);
      groups.set(catId, arr);
    }
    return Array.from(groups.entries());
  }, [pendingItems]);

  const activeCategoryIds = useMemo(
    () => Array.from(new Set(shoppingItems.map((i) => i.categoryId))),
    [shoppingItems]
  );

  return (
    <div className="space-y-5">
      {/* Cabecera de sección limpia */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            {t.shoppingTitle}
          </h1>
          <p className="text-xs text-muted mt-0.5 tabular-nums">
            {pendingItems.length} {t.shoppingPendingCount} · {completedItems.length}{' '}
            {t.shoppingCompletedCount}
          </p>
        </div>

        {completedItems.length > 0 && (
          <button
            type="button"
            onClick={moveCompletedToPantry}
            className="min-h-[44px] sm:min-h-[36px] px-3.5 py-2 rounded-row bg-accent hover:bg-accent-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-colors duration-150 cursor-pointer shrink-0"
          >
            <span>{t.moveToPantryBtn}</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* Barra rápida siempre accesible para añadir producto sin fricción */}
      <form
        onSubmit={handleAddItem}
        className="bg-surface border border-hairline rounded-sheet p-2.5 sm:p-3 space-y-2"
      >
        <div className="flex items-center gap-2">
          <input
            ref={quickInputRef}
            type="text"
            value={inputName}
            onChange={(e) => setInputName(e.target.value)}
            placeholder={t.addItemPlaceholder}
            className="flex-1 min-h-[44px] px-3 rounded-row bg-paper border border-hairline text-sm text-ink placeholder:text-muted/70 focus:bg-surface focus:border-accent transition-colors duration-150"
          />
          <button
            type="submit"
            disabled={!inputName.trim()}
            className="min-w-[44px] min-h-[44px] px-3.5 rounded-row bg-accent hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-colors duration-150 cursor-pointer shrink-0"
            aria-label={t.addBtn}
          >
            <Plus className="w-4 h-4" strokeWidth={2} />
            <span className="hidden sm:inline">{t.addBtn}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={inputCategory}
            onChange={(e) => setInputCategory(e.target.value)}
            className="flex-1 min-w-[140px] min-h-[36px] px-2.5 py-1 rounded-row bg-paper border border-hairline text-xs text-ink"
          >
            <option value="">{t.categoryAuto}</option>
            {CATEGORY_LIST.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {getCategoryName(cat.id)}
              </option>
            ))}
          </select>

          <div className="flex items-center bg-paper border border-hairline rounded-row overflow-hidden">
            <input
              type="number"
              min={1}
              max={99}
              value={inputQuantity}
              onChange={(e) => setInputQuantity(Math.max(1, Number(e.target.value)))}
              className="w-12 min-h-[36px] px-2 text-xs font-medium text-center bg-transparent text-ink tabular-nums"
              aria-label="Cantidad"
            />
            <span className="h-4 w-px bg-hairline" />
            <select
              value={inputUnit}
              onChange={(e) => setInputUnit(e.target.value)}
              className="min-h-[36px] px-2 text-xs text-muted bg-transparent"
              aria-label="Unidad"
            >
              <option value="ud">{t.qtyUnit}</option>
              <option value="szt">szt</option>
              <option value="kg">kg</option>
              <option value="g">g</option>
              <option value="L">L</option>
              <option value="pack">pack</option>
            </select>
          </div>
        </div>
      </form>

      {/* Búsqueda y filtros por categoría */}
      {shoppingItems.length > 0 && (
        <div className="space-y-2.5">
          <div className="relative">
            <Search
              className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.75}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full min-h-[40px] pl-9 pr-3 rounded-row bg-surface border border-hairline text-sm text-ink placeholder:text-muted/70 focus:border-accent transition-colors duration-150"
            />
          </div>

          {activeCategoryIds.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-thin pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedFilterCategory('all')}
                className={`min-h-[34px] px-3 rounded-full text-xs font-medium whitespace-nowrap border transition-colors duration-150 cursor-pointer ${
                  selectedFilterCategory === 'all'
                    ? 'bg-ink text-white border-ink'
                    : 'bg-surface text-muted border-hairline hover:text-ink'
                }`}
              >
                {t.filterAll} <span className="tabular-nums">({shoppingItems.length})</span>
              </button>
              {activeCategoryIds.map((catId) => (
                <button
                  key={catId}
                  type="button"
                  onClick={() => setSelectedFilterCategory(catId)}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-medium whitespace-nowrap border inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                    selectedFilterCategory === catId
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
      )}

      {/* Lista de pendientes agrupada por categoría / pasillo */}
      {pendingItems.length === 0 ? (
        <div className="bg-surface border border-hairline rounded-sheet px-6 py-10 text-center">
          <div className="w-10 h-10 rounded-full bg-subtle text-muted flex items-center justify-center mx-auto mb-3">
            <ShoppingBag className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <p className="text-sm font-medium text-ink">{t.emptyShoppingTitle}</p>
          <p className="text-xs text-muted mt-1 max-w-xs mx-auto">
            {t.emptyShoppingSubtitle}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => quickInputRef.current?.focus()}
              className="min-h-[44px] sm:min-h-[36px] px-3.5 py-2 rounded-row bg-accent hover:bg-accent-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-colors duration-150 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              <span>{t.addBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('scanner')}
              className="min-h-[44px] sm:min-h-[36px] px-3.5 py-2 rounded-row bg-surface hover:bg-subtle text-ink border border-hairline text-xs font-medium inline-flex items-center gap-1.5 active:scale-[0.98] transition-colors duration-150 cursor-pointer"
            >
              <ScanLine className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
              <span>{t.tabScanner}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedPending.map(([catId, groupItems]) => {
            const cat = CATEGORIES[catId] || CATEGORIES.otros;
            return (
              <section key={catId} className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
                    <CategoryIcon categoryId={cat.id} className="w-3.5 h-3.5 text-accent" />
                    <span>{getCategoryName(cat.id)}</span>
                  </h2>
                  <span className="text-[11px] text-muted tabular-nums">
                    {groupItems.length}
                  </span>
                </div>

                <div className="bg-surface border border-hairline rounded-sheet divide-y divide-hairline overflow-hidden">
                  {groupItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 hover:bg-subtle/50 transition-colors duration-150"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        {/* Área táctil >= 44x44 */}
                        <button
                          type="button"
                          onClick={() => toggleShoppingItem(item.id)}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-row cursor-pointer group shrink-0 active:scale-[0.95] transition-transform duration-150"
                          aria-label={getProductName(item)}
                        >
                          <span className="w-5 h-5 rounded-[6px] border-[1.5px] border-muted/50 group-hover:border-accent flex items-center justify-center transition-colors duration-150" />
                        </button>

                        <div className="min-w-0 flex-1 py-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[14px] font-medium text-ink truncate">
                              {getProductName(item)}
                            </span>
                          </div>
                          {(item.addedBy || item.notes) && (
                            <div className="flex items-center gap-2 mt-0.5 text-[11px] text-muted truncate">
                              {item.addedBy && (
                                <span className="inline-flex items-center gap-1 shrink-0">
                                  <User className="w-3 h-3" strokeWidth={1.75} />
                                  {item.addedBy}
                                </span>
                              )}
                              {item.notes && <span className="truncate">· {item.notes}</span>}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-xs font-medium text-muted bg-subtle px-2 py-1 rounded-[6px] tabular-nums">
                          {item.quantity} {item.unit}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeShoppingItem(item.id)}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-row text-muted/70 hover:text-danger hover:bg-danger-soft active:scale-[0.96] transition-colors duration-150 cursor-pointer"
                          title={t.deleteItem}
                          aria-label={t.deleteItem}
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Sección colapsable de Comprados */}
      {completedItems.length > 0 && (
        <section className="pt-2 space-y-2">
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => setCompletedOpen((prev) => !prev)}
              className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink transition-colors duration-150 cursor-pointer"
            >
              {completedOpen ? (
                <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
              )}
              <span>
                {t.inCartHeader}{' '}
                <span className="tabular-nums">({completedItems.length})</span>
              </span>
            </button>

            <button
              type="button"
              onClick={clearCompletedShoppingItems}
              className="min-h-[36px] px-2 text-xs font-medium text-muted hover:text-danger transition-colors duration-150 cursor-pointer"
            >
              {t.clearCompleted}
            </button>
          </div>

          {completedOpen && (
            <div className="bg-surface/70 border border-hairline rounded-sheet divide-y divide-hairline overflow-hidden">
              {completedItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-2 py-1 text-muted"
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleShoppingItem(item.id)}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-row cursor-pointer shrink-0 active:scale-[0.95] transition-transform duration-150"
                      aria-label={getProductName(item)}
                    >
                      <span className="w-5 h-5 rounded-[6px] bg-accent border border-accent flex items-center justify-center text-white">
                        <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                      </span>
                    </button>

                    <span className="line-through text-sm truncate">
                      {getProductName(item)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-xs tabular-nums px-1.5">
                      {item.quantity} {item.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeShoppingItem(item.id)}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-row text-muted/60 hover:text-danger hover:bg-danger-soft transition-colors duration-150 cursor-pointer"
                      aria-label={t.deleteItem}
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
