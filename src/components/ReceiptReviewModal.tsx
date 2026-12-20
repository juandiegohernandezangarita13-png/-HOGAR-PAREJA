import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Store,
  AlertCircle,
  PackageCheck,
  Clock,
  Trash2,
  Plus,
  ShieldAlert,
  Hash,
  FileCode2,
  Check,
} from 'lucide-react';
import { ScannedReceiptResult, ScannedReceiptItem, StorageLocation } from '../types';
import { CATEGORIES, calculateExpirationDate, detectCategoryAndShelfLife } from '../data/shelfLifeRules';
import { generateReceiptHash } from '../services/ticket-parser';
import { translateManualProductName } from '../services/product-translator';
import { useApp } from '../context/AppContext';
import { BottomSheet } from './ui/BottomSheet';

interface ReceiptReviewModalProps {
  receiptData: ScannedReceiptResult;
  onClose: () => void;
}

export const ReceiptReviewModal: React.FC<ReceiptReviewModalProps> = ({
  receiptData,
  onClose,
}) => {
  const {
    addPantryItemsFromReceipt,
    shoppingItems,
    toggleShoppingItem,
    checkReceiptDuplicate,
    householdCode,
    t,
    getCategoryName,
    getProductName,
    language,
  } = useApp();

  const [storeName, setStoreName] = useState(receiptData.storeName || 'Biedronka');
  const [nip, setNip] = useState(receiptData.nip || '');
  const [receiptDate, setReceiptDate] = useState(
    receiptData.receiptDate || new Date().toISOString().split('T')[0]
  );
  const [receiptTime, setReceiptTime] = useState(receiptData.receiptTime || '00:00');
  const [items, setItems] = useState<ScannedReceiptItem[]>(receiptData.items);
  const [syncWithShoppingList, setSyncWithShoppingList] = useState(true);
  const [receiptHash, setReceiptHash] = useState(receiptData.receiptHash || '');
  const [isDuplicate, setIsDuplicate] = useState(false);
  const [isCheckingHash, setIsCheckingHash] = useState(true);
  const [showRawText, setShowRawText] = useState(false);

  const calculatedTotal =
    Math.round(
      items
        .filter((i) => i.selected)
        .reduce((sum, item) => sum + (Number(item.price) || 0), 0) * 100
    ) / 100;

  const ticketTotal = Number(receiptData.totalAmount || 0);
  const effectiveTotal = calculatedTotal > 0 ? calculatedTotal : ticketTotal;
  const totalDiff =
    ticketTotal > 0 ? Math.round((calculatedTotal - ticketTotal) * 100) / 100 : 0;
  const totalsMatch = ticketTotal <= 0 || Math.abs(totalDiff) <= 0.05;

  useEffect(() => {
    let active = true;
    (async () => {
      setIsCheckingHash(true);
      const hash = await generateReceiptHash({
        nip,
        fecha: receiptDate,
        hora: receiptTime,
        total: effectiveTotal,
      });
      if (!active) return;
      setReceiptHash(hash);

      const dup = await checkReceiptDuplicate(hash);
      if (!active) return;
      setIsDuplicate(dup);
      setIsCheckingHash(false);
    })();

    return () => {
      active = false;
    };
  }, [nip, receiptDate, receiptTime, effectiveTotal, checkReceiptDuplicate]);

  const handleToggleSelect = (id: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, selected: !item.selected } : item))
    );
  };

  const handleUpdateItem = (id: string, updates: Partial<ScannedReceiptItem>) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, ...updates };
        if (updates.normalizedName !== undefined) {
          updated.manuallyEdited = true;
          updated.translations = translateManualProductName(updates.normalizedName);
          const detected = detectCategoryAndShelfLife(updates.normalizedName);
          if (detected.categoryId !== 'otros') {
            updated.categoryId = detected.categoryId;
            updated.suggestedLocation = detected.suggestedLocation;
            updated.estimatedShelfLifeDays = detected.shelfLifeDays;
          }
        }
        return updated;
      })
    );
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleAddEmptyItem = () => {
    const newItem: ScannedReceiptItem = {
      id: `manual-${Date.now()}`,
      rawName: 'Manual',
      normalizedName: language === 'pl' ? 'Nowy produkt' : 'Nuevo producto',
      categoryId: 'otros',
      quantity: 1,
      unit: language === 'pl' ? 'szt' : 'ud',
      price: 0,
      suggestedLocation: 'pantry',
      estimatedShelfLifeDays: 14,
      selected: true,
    };
    setItems((prev) => [...prev, newItem]);
  };

  const handleSelectAll = (select: boolean) => {
    setItems((prev) => prev.map((item) => ({ ...item, selected: select })));
  };

  const selectedCount = items.filter((i) => i.selected).length;

  const handleConfirmImport = async () => {
    if (selectedCount === 0) return;

    const duplicateNow = await checkReceiptDuplicate(receiptHash);
    if (duplicateNow) {
      setIsDuplicate(true);
      return;
    }

    addPantryItemsFromReceipt(items, receiptDate, storeName, receiptHash);

    if (syncWithShoppingList) {
      items
        .filter((i) => i.selected)
        .forEach((scannedItem) => {
          const cleanName = scannedItem.normalizedName.toLowerCase();
          const match = shoppingItems.find((s) => {
            if (s.isCompleted) return false;
            const shopLocalized = getProductName(s).toLowerCase();
            const shopOriginal = s.name.toLowerCase();
            return (
              cleanName.includes(shopLocalized) ||
              shopLocalized.includes(cleanName) ||
              cleanName.includes(shopOriginal) ||
              shopOriginal.includes(cleanName)
            );
          });
          if (match) {
            toggleShoppingItem(match.id);
          }
        });
    }

    onClose();
  };

  const footerContent = (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
      <div className="text-[11px] text-muted flex items-center gap-1.5 tabular-nums truncate">
        <AlertCircle className="w-3.5 h-3.5 text-accent shrink-0" strokeWidth={1.75} />
        <span className="truncate">
          SHA-256: <code className="font-mono text-ink">{receiptHash.slice(0, 12)}...</code>
          {receiptData.processingTimeMs ? ` · ${receiptData.processingTimeMs} ms` : ''}
        </span>
      </div>

      <div className="flex items-center gap-2 justify-end">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] px-4 rounded-row border border-hairline bg-surface hover:bg-subtle text-xs sm:text-sm font-medium text-ink cursor-pointer"
        >
          {t.cancelBtn}
        </button>
        <button
          type="button"
          onClick={handleConfirmImport}
          disabled={selectedCount === 0 || isDuplicate || isCheckingHash}
          className="min-h-[44px] px-4 rounded-row bg-accent hover:bg-accent-hover disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-colors duration-150 cursor-pointer tabular-nums"
        >
          <PackageCheck className="w-4 h-4" strokeWidth={1.75} />
          <span>
            {isDuplicate
              ? t.duplicateBlockBtn
              : `${t.confirmToHouseholdPantryBtn} (${selectedCount})`}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <BottomSheet
      isOpen={true}
      onClose={onClose}
      title={t.reviewModalTitle}
      subtitle={`${t.reviewModalSubtitle}: ${householdCode}`}
      footer={footerContent}
      maxWidthClass="sm:max-w-3xl"
    >
      {/* Metadatos del ticket + Verificación Total vs Suma */}
      <div className="p-4 border-b border-hairline bg-paper space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="bg-surface border border-hairline rounded-row px-2.5 py-2">
            <label className="text-[10px] font-medium text-muted flex items-center gap-1 mb-0.5">
              <Store className="w-3 h-3" strokeWidth={1.75} />
              <span>{t.storeLabel}</span>
            </label>
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="w-full font-semibold text-ink bg-transparent focus:outline-none text-xs"
            />
          </div>

          <div className="bg-surface border border-hairline rounded-row px-2.5 py-2">
            <label className="text-[10px] font-medium text-muted flex items-center gap-1 mb-0.5">
              <Hash className="w-3 h-3" strokeWidth={1.75} />
              <span>{t.nipLabel}</span>
            </label>
            <input
              type="text"
              value={nip}
              placeholder="NIP"
              onChange={(e) => setNip(e.target.value)}
              className="w-full font-mono font-semibold text-ink bg-transparent focus:outline-none text-xs tabular-nums"
            />
          </div>

          <div className="bg-surface border border-hairline rounded-row px-2.5 py-2">
            <label className="text-[10px] font-medium text-muted flex items-center gap-1 mb-0.5">
              <Calendar className="w-3 h-3" strokeWidth={1.75} />
              <span>{t.receiptDateLabel}</span>
            </label>
            <input
              type="date"
              value={receiptDate}
              onChange={(e) => setReceiptDate(e.target.value)}
              className="w-full font-semibold text-ink bg-transparent focus:outline-none text-xs tabular-nums"
            />
          </div>

          <div className="bg-surface border border-hairline rounded-row px-2.5 py-2">
            <label className="text-[10px] font-medium text-muted flex items-center gap-1 mb-0.5">
              <Clock className="w-3 h-3" strokeWidth={1.75} />
              <span>{t.receiptTimeLabel}</span>
            </label>
            <input
              type="text"
              value={receiptTime}
              onChange={(e) => setReceiptTime(e.target.value)}
              className="w-full font-mono font-semibold text-ink bg-transparent focus:outline-none text-xs tabular-nums"
            />
          </div>
        </div>

        {/* Verificación visual: Suma de ítems vs Total del ticket */}
        <div className="flex items-center justify-between gap-3 bg-surface border border-hairline rounded-row px-3 py-2 text-xs tabular-nums">
          <div className="flex items-center gap-3 flex-wrap">
            <span>
              <span className="text-muted">Suma ítems: </span>
              <strong className="font-semibold text-ink">{calculatedTotal.toFixed(2)} zł</strong>
            </span>
            {ticketTotal > 0 && (
              <span>
                <span className="text-muted">{t.totalLabel}: </span>
                <strong className="font-semibold text-ink">{ticketTotal.toFixed(2)} zł</strong>
              </span>
            )}
          </div>
          {ticketTotal > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                totalsMatch
                  ? 'bg-accent-soft text-accent border-accent-border'
                  : 'bg-warning-soft text-warning border-warning-border'
              }`}
            >
              {totalsMatch
                ? 'Cuadra'
                : `Dif. ${totalDiff > 0 ? '+' : ''}${totalDiff.toFixed(2)} zł`}
            </span>
          )}
        </div>
      </div>

      {/* Alerta de Deduplicación SHA-256 */}
      {isDuplicate && (
        <div className="bg-danger-soft border-b border-danger-border px-4 py-3 flex items-center gap-2.5 text-danger text-xs">
          <ShieldAlert className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <div className="min-w-0">
            <strong className="font-semibold block">{t.duplicateAlertTitle}</strong>
            <span className="text-ink/80">
              {t.duplicateAlertText} (<code className="font-mono">{receiptHash.slice(0, 14)}...</code>)
            </span>
          </div>
        </div>
      )}

      {/* Barra de controles de selección */}
      <div className="px-4 py-2.5 bg-surface border-b border-hairline flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="font-semibold text-ink tabular-nums">
            {selectedCount} / {items.length} {t.activeItemsCount}
          </span>
          <button
            type="button"
            onClick={() => handleSelectAll(true)}
            className="text-accent hover:underline font-medium cursor-pointer"
          >
            {t.selectAllBtn}
          </button>
          <span className="text-hairline">·</span>
          <button
            type="button"
            onClick={() => handleSelectAll(false)}
            className="text-muted hover:text-ink cursor-pointer"
          >
            {t.deselectAllBtn}
          </button>
          <button
            type="button"
            onClick={handleAddEmptyItem}
            className="min-h-[32px] px-2.5 rounded-row bg-paper hover:bg-subtle border border-hairline text-ink font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-accent" strokeWidth={2} />
            <span>{t.addRowBtn}</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          {receiptData.rawTextPreview && (
            <button
              type="button"
              onClick={() => setShowRawText(!showRawText)}
              className="inline-flex items-center gap-1 text-muted hover:text-ink font-medium cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{showRawText ? t.hideOcrTextBtn : t.viewOcrTextBtn}</span>
            </button>
          )}
          <label className="hidden sm:inline-flex items-center gap-1.5 cursor-pointer text-muted">
            <input
              type="checkbox"
              checked={syncWithShoppingList}
              onChange={(e) => setSyncWithShoppingList(e.target.checked)}
              className="rounded text-accent"
            />
            <span>{t.syncWithShoppingListCheckbox}</span>
          </label>
        </div>
      </div>

      {showRawText && receiptData.rawTextPreview && (
        <div className="px-4 py-3 bg-ink text-paper font-mono text-[11px] max-h-36 overflow-y-auto border-b border-hairline whitespace-pre-wrap">
          {receiptData.rawTextPreview}
        </div>
      )}

      {/* Lista de Productos Extraídos con Edición en Línea */}
      <div className="p-3 sm:p-4">
        {items.length === 0 ? (
          <div className="text-center py-8 bg-paper rounded-sheet border border-dashed border-hairline p-6 space-y-3">
            <p className="font-semibold text-ink text-sm">{t.ocrEmptyHintTitle}</p>
            <p className="text-xs text-muted max-w-md mx-auto">{t.ocrEmptyHintText}</p>
            <button
              type="button"
              onClick={handleAddEmptyItem}
              className="min-h-[44px] inline-flex items-center gap-1.5 bg-accent hover:bg-accent-hover text-white font-semibold px-4 py-2 rounded-row text-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2} />
              <span>{t.addManualProductBtn}</span>
            </button>
          </div>
        ) : (
          <div className="bg-surface border border-hairline rounded-sheet divide-y divide-hairline overflow-hidden">
            {items.map((item) => {
              const expDate = calculateExpirationDate(receiptDate, item.estimatedShelfLifeDays);

              return (
                <div
                  key={item.id}
                  className={`p-3 space-y-2.5 transition-opacity duration-150 ${
                    item.selected ? 'opacity-100' : 'opacity-50 bg-paper/60'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleSelect(item.id)}
                      className="min-w-[44px] min-h-[44px] -ml-2 -mt-1 flex items-center justify-center rounded-row cursor-pointer shrink-0"
                      aria-label={item.normalizedName}
                    >
                      <span
                        className={`w-5 h-5 rounded-[6px] border flex items-center justify-center transition-colors duration-150 ${
                          item.selected
                            ? 'bg-accent border-accent text-white'
                            : 'border-muted/50 bg-surface'
                        }`}
                      >
                        {item.selected && <Check className="w-3.5 h-3.5" strokeWidth={2.2} />}
                      </span>
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <input
                        type="text"
                        value={item.normalizedName}
                        onChange={(e) =>
                          handleUpdateItem(item.id, { normalizedName: e.target.value })
                        }
                        placeholder={t.productNameLabel}
                        className="w-full min-h-[38px] px-2.5 rounded-row bg-paper border border-hairline text-sm font-semibold text-ink focus:bg-surface focus:border-accent"
                      />
                      <div className="flex items-center gap-2 text-[11px] text-muted truncate tabular-nums">
                        <span className="truncate">
                          OCR: <code className="font-mono text-ink/70">{item.rawName}</code>
                        </span>
                        <span className="shrink-0">· {t.limitDate} {expDate}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-row text-muted hover:text-danger hover:bg-danger-soft cursor-pointer shrink-0"
                      title={t.deleteItem}
                      aria-label={t.deleteItem}
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>

                  {/* Controles secundarios alineados */}
                  <div className="flex items-center gap-2 flex-wrap pl-9">
                    <div className="flex items-center bg-paper border border-hairline rounded-row px-2 min-h-[36px] text-xs">
                      <span className="text-[11px] text-muted mr-1">{t.qtyUnit}:</span>
                      <input
                        type="number"
                        step="any"
                        min="0.1"
                        value={item.quantity}
                        onChange={(e) =>
                          handleUpdateItem(item.id, {
                            quantity: Math.max(0.1, parseFloat(e.target.value) || 1),
                          })
                        }
                        className="w-12 text-center font-semibold text-ink bg-transparent focus:outline-none tabular-nums"
                      />
                    </div>

                    <div className="flex items-center bg-paper border border-hairline rounded-row px-2 min-h-[36px] text-xs">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.price ?? 0}
                        onChange={(e) =>
                          handleUpdateItem(item.id, {
                            price: Math.max(0, parseFloat(e.target.value) || 0),
                          })
                        }
                        className="w-16 text-right font-semibold text-accent bg-transparent focus:outline-none tabular-nums"
                      />
                      <span className="text-[11px] font-medium text-muted ml-1">zł</span>
                    </div>

                    <select
                      value={item.categoryId}
                      onChange={(e) => handleUpdateItem(item.id, { categoryId: e.target.value })}
                      className="min-h-[36px] text-xs px-2 rounded-row border border-hairline bg-paper text-ink max-w-[140px]"
                    >
                      {Object.values(CATEGORIES).map((c) => (
                        <option key={c.id} value={c.id}>
                          {getCategoryName(c.id)}
                        </option>
                      ))}
                    </select>

                    <select
                      value={item.suggestedLocation}
                      onChange={(e) =>
                        handleUpdateItem(item.id, {
                          suggestedLocation: e.target.value as StorageLocation,
                        })
                      }
                      className="min-h-[36px] text-xs px-2 rounded-row border border-hairline bg-paper text-ink"
                    >
                      <option value="fridge">{t.locationFridge}</option>
                      <option value="freezer">{t.locationFreezer}</option>
                      <option value="pantry">{t.locationPantry}</option>
                    </select>

                    <div className="flex items-center gap-1 bg-paper px-2 min-h-[36px] rounded-row border border-hairline text-xs">
                      <Clock className="w-3.5 h-3.5 text-muted" strokeWidth={1.75} />
                      <input
                        type="number"
                        min="1"
                        max="999"
                        value={item.estimatedShelfLifeDays}
                        onChange={(e) =>
                          handleUpdateItem(item.id, {
                            estimatedShelfLifeDays: Math.max(1, parseInt(e.target.value) || 1),
                          })
                        }
                        className="w-10 text-center font-semibold text-ink bg-transparent focus:outline-none tabular-nums"
                      />
                      <span className="text-muted text-[11px]">{t.daysShort}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
