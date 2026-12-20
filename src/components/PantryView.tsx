import React, { useMemo, useState } from 'react';
import {
  Package,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Trash2,
  Plus,
  Minus,
  Search,
  Snowflake,
  Refrigerator,
  ShoppingBag,
  LayoutGrid,
  List,
  ArrowLeft,
  X,
  ChevronRight,
  Store,
  ScanLine,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CATEGORIES, getExpirationStatus, calculateExpirationDate } from '../data/shelfLifeRules';
import { StorageLocation, ExpirationStatus, PantryItem } from '../types';
import { CategoryIcon } from './ui/CategoryIcon';
import { BottomSheet } from './ui/BottomSheet';

export const PantryView: React.FC = () => {
  const {
    pantryItems,
    markPantryItemConsumed,
    removePantryItem,
    updatePantryItem,
    readdPantryItemToShopping,
    addPantryItem,
    setActiveTab,
    stats,
    t,
    getCategoryName,
    getProductName,
    language,
  } = useApp();

  const [viewMode, setViewMode] = useState<'gallery' | 'list'>('gallery');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [locationFilter, setLocationFilter] = useState<'all' | StorageLocation>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ExpirationStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState('frutas_verduras');
  const [newLoc, setNewLoc] = useState<StorageLocation>('fridge');
  const [newQty, setNewQty] = useState(1);
  const [newUnit, setNewUnit] = useState(language === 'pl' ? 'szt' : 'ud');
  const [newDays, setNewDays] = useState(7);

  const activeItems = useMemo(() => pantryItems.filter((i) => !i.consumed), [pantryItems]);

  const baseFilteredItems = useMemo(() => {
    return activeItems.filter((item) => {
      const matchesLoc = locationFilter === 'all' || item.location === locationFilter;
      const { status } = getExpirationStatus(item.expirationDate);
      const matchesStatus = statusFilter === 'all' || status === statusFilter;
      return matchesLoc && matchesStatus;
    });
  }, [activeItems, locationFilter, statusFilter]);

  const isSearching = searchQuery.trim().length > 0;
  const searchNormalized = searchQuery.trim().toLowerCase();

  const searchFilteredItems = useMemo(() => {
    if (!isSearching) return baseFilteredItems;
    return baseFilteredItems.filter((item) => {
      const localizedName = getProductName(item).toLowerCase();
      const nameMatch =
        localizedName.includes(searchNormalized) ||
        item.name.toLowerCase().includes(searchNormalized) ||
        (item.rawName?.toLowerCase().includes(searchNormalized) ?? false);
      const catNameMatch = getCategoryName(item.categoryId)
        .toLowerCase()
        .includes(searchNormalized);
      const storeMatch = item.sourceReceiptStore?.toLowerCase().includes(searchNormalized);
      return nameMatch || catNameMatch || storeMatch;
    });
  }, [baseFilteredItems, isSearching, searchNormalized, getProductName, getCategoryName]);

  const categoryScopedItems = useMemo(() => {
    return selectedCategoryId
      ? baseFilteredItems.filter((item) => item.categoryId === selectedCategoryId)
      : baseFilteredItems;
  }, [baseFilteredItems, selectedCategoryId]);

  const displayedItems = isSearching
    ? searchFilteredItems
    : selectedCategoryId
    ? categoryScopedItems
    : baseFilteredItems;

  const sortedItems = useMemo(() => {
    return [...displayedItems].sort(
      (a, b) => new Date(a.expirationDate).getTime() - new Date(b.expirationDate).getTime()
    );
  }, [displayedItems]);

  const categoryGalleryGroups = useMemo(() => {
    return Object.values(CATEGORIES)
      .map((cat) => {
        const catItems = baseFilteredItems.filter((i) => i.categoryId === cat.id);
        let expiredCount = 0;
        let warningCount = 0;

        catItems.forEach((item) => {
          const { status } = getExpirationStatus(item.expirationDate);
          if (status === 'expired') expiredCount++;
          else if (status === 'warning') warningCount++;
        });

        return {
          cat,
          items: catItems,
          count: catItems.length,
          expiredCount,
          warningCount,
        };
      })
      .filter((group) => group.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [baseFilteredItems]);

  const getLocationBadge = (loc: StorageLocation) => {
    switch (loc) {
      case 'fridge':
        return {
          icon: <Refrigerator className="w-3 h-3" strokeWidth={1.75} />,
          label: t.locationFridge,
        };
      case 'freezer':
        return {
          icon: <Snowflake className="w-3 h-3" strokeWidth={1.75} />,
          label: t.locationFreezer,
        };
      default:
        return {
          icon: <ShoppingBag className="w-3 h-3" strokeWidth={1.75} />,
          label: t.locationPantry,
        };
    }
  };

  const handleAdjustQuantity = (item: PantryItem, delta: number) => {
    const nextQty = Math.round((item.quantity + delta) * 100) / 100;
    if (nextQty <= 0) {
      markPantryItemConsumed(item.id);
      return;
    }
    updatePantryItem(item.id, { quantity: nextQty });
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const todayStr = new Date().toISOString().split('T')[0];

    addPantryItem({
      name: newName.trim(),
      categoryId: newCat,
      location: newLoc,
      quantity: newQty,
      unit: newUnit,
      purchaseDate: todayStr,
      expirationDate: calculateExpirationDate(todayStr, newDays),
    });

    setNewName('');
    setNewQty(1);
    setShowAddModal(false);
  };

  const renderPantryRow = (item: PantryItem) => {
    const exp = getExpirationStatus(item.expirationDate);
    const loc = getLocationBadge(item.location);
    const isLowStock = item.quantity <= 1;

    const statusBadgeClass =
      exp.status === 'expired'
        ? 'bg-danger-soft text-danger border-danger-border'
        : exp.status === 'warning'
        ? 'bg-warning-soft text-warning border-warning-border'
        : 'bg-accent-soft text-accent border-accent-border';

    const displayExpLabel =
      exp.status === 'expired'
        ? t.expiredDaysAgo.replace('{DAYS}', String(Math.abs(exp.daysRemaining)))
        : exp.daysRemaining === 0
        ? t.expiresToday
        : exp.daysRemaining <= 3
        ? t.expiresInDays.replace('{DAYS}', String(exp.daysRemaining))
        : t.goodForDays.replace('{DAYS}', String(exp.daysRemaining));

    return (
      <div
        key={item.id}
        className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-subtle/40 transition-colors duration-150"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-[14px] font-semibold text-ink leading-snug">
              {getProductName(item)}
            </h4>

            <span
              className={`text-[11px] font-medium px-2 py-0.5 rounded-full border inline-flex items-center gap-1 tabular-nums ${statusBadgeClass}`}
            >
              <Clock className="w-3 h-3" strokeWidth={1.75} />
              <span>{displayExpLabel}</span>
            </span>

            {isLowStock && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-subtle text-muted border border-hairline">
                {t.pantryLowStock}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap text-[11px] text-muted tabular-nums">
            <span className="inline-flex items-center gap-1">
              {loc.icon}
              {loc.label}
            </span>
            <span>· {getCategoryName(item.categoryId)}</span>
            <span>
              · {t.limitDate} {item.expirationDate}
            </span>
            {item.sourceReceiptStore && (
              <span className="inline-flex items-center gap-1 text-ink/80">
                · <Store className="w-3 h-3" strokeWidth={1.75} />
                {item.sourceReceiptStore}
              </span>
            )}
            {typeof item.price === 'number' && item.price > 0 && (
              <span className="font-medium text-ink">· {item.price.toFixed(2)} zł</span>
            )}
          </div>
        </div>

        {/* Controles cómodos: Stepper - / + y acciones */}
        <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
          <div className="inline-flex items-center bg-paper border border-hairline rounded-row overflow-hidden">
            <button
              type="button"
              onClick={() => handleAdjustQuantity(item, -1)}
              className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center text-muted hover:text-ink hover:bg-subtle active:scale-[0.95] transition-colors duration-150 cursor-pointer"
              aria-label="Restar cantidad"
            >
              <Minus className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
            <span className="px-2 text-xs font-semibold text-ink tabular-nums min-w-[54px] text-center">
              {item.quantity} {item.unit}
            </span>
            <button
              type="button"
              onClick={() => handleAdjustQuantity(item, 1)}
              className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center text-muted hover:text-ink hover:bg-subtle active:scale-[0.95] transition-colors duration-150 cursor-pointer"
              aria-label="Sumar cantidad"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => markPantryItemConsumed(item.id)}
            className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] px-2 flex items-center justify-center gap-1 rounded-row bg-accent-soft text-accent hover:bg-accent hover:text-white text-xs font-semibold active:scale-[0.97] transition-colors duration-150 cursor-pointer"
            title={t.actionConsumed}
            aria-label={t.actionConsumed}
          >
            <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden md:inline">{t.actionConsumed}</span>
          </button>

          <button
            type="button"
            onClick={() => readdPantryItemToShopping(item)}
            className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-row border border-hairline bg-surface text-muted hover:text-ink hover:bg-subtle active:scale-[0.97] transition-colors duration-150 cursor-pointer"
            title={t.actionRestock}
            aria-label={t.actionRestock}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => removePantryItem(item.id)}
            className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-row text-muted/70 hover:text-danger hover:bg-danger-soft active:scale-[0.97] transition-colors duration-150 cursor-pointer"
            title={t.deleteItem}
            aria-label={t.deleteItem}
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Cabecera limpia */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            {t.pantryTitle}
          </h1>
          <p className="text-xs text-muted mt-0.5 tabular-nums">
            {t.pantryItemsCountLabel.replace('{COUNT}', String(stats.pantryTotal))}
            {stats.pantryExpiringSoon + stats.pantryExpired > 0 && (
              <>
                {' · '}
                <span className="text-warning font-medium">
                  {stats.pantryExpiringSoon + stats.pantryExpired} {t.statusWarning.toLowerCase()}
                </span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="min-h-[44px] sm:min-h-[36px] px-3.5 py-2 rounded-row bg-accent hover:bg-accent-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-colors duration-150 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" strokeWidth={2} />
          <span>{t.addToPantryBtn}</span>
        </button>
      </div>

      {/* Aviso discreto solo si hay caducados o por caducar */}
      {(stats.pantryExpired > 0 || stats.pantryExpiringSoon > 0) && (
        <div className="bg-warning-soft border border-warning-border rounded-row px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-warning shrink-0" strokeWidth={1.75} />
            <p className="text-xs text-ink truncate">
              <strong className="font-semibold">{t.pantryUrgentBannerTitle}:</strong>{' '}
              <span className="tabular-nums">
                {t.pantryItemsCountLabel.replace(
                  '{COUNT}',
                  String(stats.pantryExpired + stats.pantryExpiringSoon)
                )}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setStatusFilter(stats.pantryExpired > 0 ? 'expired' : 'warning');
              setSelectedCategoryId(null);
              setViewMode('list');
            }}
            className="min-h-[34px] px-2.5 rounded-[6px] bg-surface border border-warning-border text-xs font-semibold text-warning hover:bg-paper transition-colors duration-150 cursor-pointer shrink-0"
          >
            {t.viewUrgentBtn}
          </button>
        </div>
      )}

      {/* Buscador + Conmutador Galería / Lista */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPantryPlaceholder}
            className="w-full min-h-[44px] sm:min-h-[40px] pl-9 pr-10 rounded-row bg-surface border border-hairline text-sm text-ink placeholder:text-muted/70 focus:border-accent transition-colors duration-150"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-w-[36px] min-h-[36px] absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center rounded-row text-muted hover:text-ink cursor-pointer"
              aria-label={t.pantryClearSearch}
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          )}
        </div>

        <div className="flex items-center bg-subtle p-0.5 rounded-row border border-hairline shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('gallery')}
            className={`min-w-[40px] min-h-[36px] px-2.5 rounded-[6px] inline-flex items-center gap-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer ${
              viewMode === 'gallery'
                ? 'bg-surface text-ink border border-hairline/80'
                : 'text-muted hover:text-ink'
            }`}
            title={t.pantryViewModeGallery}
          >
            <LayoutGrid className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span className="hidden sm:inline">{t.pantryViewModeGallery}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('list');
              setSelectedCategoryId(null);
            }}
            className={`min-w-[40px] min-h-[36px] px-2.5 rounded-[6px] inline-flex items-center gap-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer ${
              viewMode === 'list'
                ? 'bg-surface text-ink border border-hairline/80'
                : 'text-muted hover:text-ink'
            }`}
            title={t.pantryViewModeList}
          >
            <List className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span className="hidden sm:inline">{t.pantryViewModeList}</span>
          </button>
        </div>
      </div>

      {/* Filtros simples en chips: Ubicación y Estado */}
      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-thin pb-0.5">
        {(
          [
            { id: 'all', label: t.locationAll },
            { id: 'fridge', label: t.locationFridge },
            { id: 'freezer', label: t.locationFreezer },
            { id: 'pantry', label: t.locationPantry },
          ] as Array<{ id: 'all' | StorageLocation; label: string }>
        ).map((loc) => (
          <button
            key={loc.id}
            type="button"
            onClick={() => setLocationFilter(loc.id)}
            className={`min-h-[34px] px-3 rounded-full text-xs font-medium whitespace-nowrap border transition-colors duration-150 cursor-pointer ${
              locationFilter === loc.id
                ? 'bg-ink text-white border-ink'
                : 'bg-surface text-muted border-hairline hover:text-ink'
            }`}
          >
            {loc.label}
          </button>
        ))}

        <span className="h-4 w-px bg-hairline mx-1 shrink-0" />

        {(
          [
            { id: 'all', label: t.statusAll },
            { id: 'warning', label: t.statusWarning },
            { id: 'expired', label: t.statusExpired },
            { id: 'good', label: t.statusGood },
          ] as Array<{ id: 'all' | ExpirationStatus; label: string }>
        ).map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => setStatusFilter(st.id)}
            className={`min-h-[34px] px-3 rounded-full text-xs font-medium whitespace-nowrap border transition-colors duration-150 cursor-pointer ${
              statusFilter === st.id
                ? 'bg-accent text-white border-accent'
                : 'bg-surface text-muted border-hairline hover:text-ink'
            }`}
          >
            {st.label}
          </button>
        ))}
      </div>

      {/* Contenido principal */}
      {isSearching ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-medium text-muted tabular-nums">
              {t.pantrySearchResultsCount.replace('{COUNT}', String(sortedItems.length))}
            </span>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs font-medium text-accent hover:underline cursor-pointer"
            >
              {t.pantryClearSearch}
            </button>
          </div>

          {sortedItems.length === 0 ? (
            <div className="bg-surface border border-hairline rounded-sheet px-6 py-10 text-center">
              <p className="text-sm font-medium text-ink">{t.emptyPantryTitle}</p>
              <p className="text-xs text-muted mt-1">{t.emptyPantrySubtitle}</p>
            </div>
          ) : (
            <div className="bg-surface border border-hairline rounded-sheet divide-y divide-hairline overflow-hidden">
              {sortedItems.map(renderPantryRow)}
            </div>
          )}
        </div>
      ) : viewMode === 'gallery' && !selectedCategoryId ? (
        categoryGalleryGroups.length === 0 ? (
          <div className="bg-surface border border-hairline rounded-sheet px-6 py-10 text-center">
            <div className="w-10 h-10 rounded-full bg-subtle text-muted flex items-center justify-center mx-auto mb-3">
              <Package className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <p className="text-sm font-medium text-ink">{t.emptyPantryTitle}</p>
            <p className="text-xs text-muted mt-1 max-w-xs mx-auto">
              {t.emptyPantrySubtitle}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="min-h-[44px] sm:min-h-[36px] px-3.5 py-2 rounded-row bg-accent hover:bg-accent-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                <span>{t.addToPantryBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('scanner')}
                className="min-h-[44px] sm:min-h-[36px] px-3.5 py-2 rounded-row bg-surface hover:bg-subtle text-ink border border-hairline text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ScanLine className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
                <span>{t.tabScanner}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {categoryGalleryGroups.map(({ cat, count, expiredCount, warningCount }) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className="text-left bg-surface border border-hairline hover:border-accent/50 hover:bg-subtle/40 rounded-sheet p-3.5 flex flex-col justify-between gap-3 active:scale-[0.98] transition-all duration-150 cursor-pointer min-h-[104px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-8 h-8 rounded-row bg-accent-soft text-accent flex items-center justify-center">
                    <CategoryIcon categoryId={cat.id} className="w-4 h-4" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted/60" strokeWidth={1.75} />
                </div>

                <div>
                  <h3 className="text-[13px] font-semibold text-ink leading-snug line-clamp-1">
                    {getCategoryName(cat.id)}
                  </h3>
                  <div className="flex items-center gap-2 mt-1 text-[11px] tabular-nums">
                    <span className="text-muted">
                      {t.pantryItemsCountLabel.replace('{COUNT}', String(count))}
                    </span>
                    {expiredCount > 0 && (
                      <span className="text-danger font-medium">· {expiredCount}</span>
                    )}
                    {warningCount > 0 && (
                      <span className="text-warning font-medium">· {warningCount}</span>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-3">
          {selectedCategoryId && (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategoryId(null)}
                className="min-h-[40px] px-3 rounded-row bg-surface border border-hairline hover:bg-subtle text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{t.pantryBackToCategories}</span>
              </button>

              <span className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                <CategoryIcon categoryId={selectedCategoryId} className="w-4 h-4 text-accent" />
                {getCategoryName(selectedCategoryId)}
              </span>
            </div>
          )}

          {sortedItems.length === 0 ? (
            <div className="bg-surface border border-hairline rounded-sheet px-6 py-10 text-center">
              <p className="text-sm font-medium text-ink">{t.pantryItemsEmptyCategory}</p>
            </div>
          ) : (
            <div className="bg-surface border border-hairline rounded-sheet divide-y divide-hairline overflow-hidden">
              {sortedItems.map(renderPantryRow)}
            </div>
          )}
        </div>
      )}

      {/* Modal / BottomSheet para añadir manualmente a la despensa */}
      <BottomSheet
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title={t.manualModalTitle}
        maxWidthClass="sm:max-w-md"
      >
        <form onSubmit={handleManualAdd} className="p-4 space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">
              {t.productNameLabel}
            </label>
            <input
              type="text"
              required
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t.addItemPlaceholder}
              className="w-full min-h-[44px] px-3 rounded-row bg-paper border border-hairline text-sm text-ink focus:bg-surface focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                {t.categoryLabel}
              </label>
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                className="w-full min-h-[44px] px-2.5 rounded-row bg-paper border border-hairline text-xs text-ink"
              >
                {Object.values(CATEGORIES).map((c) => (
                  <option key={c.id} value={c.id}>
                    {getCategoryName(c.id)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                {t.locationLabel}
              </label>
              <select
                value={newLoc}
                onChange={(e) => setNewLoc(e.target.value as StorageLocation)}
                className="w-full min-h-[44px] px-2.5 rounded-row bg-paper border border-hairline text-xs text-ink"
              >
                <option value="fridge">{t.locationFridge}</option>
                <option value="freezer">{t.locationFreezer}</option>
                <option value="pantry">{t.locationPantry}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                {t.qtyUnit}
              </label>
              <input
                type="number"
                min={1}
                value={newQty}
                onChange={(e) => setNewQty(Math.max(1, Number(e.target.value)))}
                className="w-full min-h-[44px] px-2.5 rounded-row bg-paper border border-hairline text-sm text-ink tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                {t.qtyUnit}
              </label>
              <select
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                className="w-full min-h-[44px] px-2.5 rounded-row bg-paper border border-hairline text-xs text-ink"
              >
                <option value="ud">{t.qtyUnit}</option>
                <option value="szt">szt</option>
                <option value="kg">kg</option>
                <option value="g">g</option>
                <option value="L">L</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                {t.shelfLifeDaysLabel}
              </label>
              <input
                type="number"
                min={1}
                max={730}
                value={newDays}
                onChange={(e) => setNewDays(Math.max(1, Number(e.target.value)))}
                className="w-full min-h-[44px] px-2.5 rounded-row bg-paper border border-hairline text-sm text-ink tabular-nums"
              />
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="flex-1 min-h-[44px] rounded-row border border-hairline bg-surface hover:bg-subtle text-xs font-semibold text-ink cursor-pointer"
            >
              {t.cancelBtn}
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[44px] rounded-row bg-accent hover:bg-accent-hover text-xs font-semibold text-white cursor-pointer"
            >
              {t.saveToPantryBtn}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
};
