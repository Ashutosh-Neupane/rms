import React, { useState, useEffect, useRef, ChangeEvent } from 'react';
import { X, Plus, Minus, Check, MessageSquarePlus } from 'lucide-react';
import { OrderItem, usePOSStore } from '../store/pos-store';
import { cn } from '@trevo/ui';
import { formatCurrency } from '@trevo/core';
import { Button, Dialog, DialogContent, Input, ItemThumb } from '@trevo/ui';
import { db } from '@trevo/core';
import { t } from '../i18n';

interface Variant {
  id: string;
  name: string;
  price: number;
}

interface Addon {
  id: string;
  name: string;
  price: number;
  category: 'sides' | 'drinks' | 'desserts';
}

interface ItemLinkRow {
  item: string;
}

interface ProductItemDocument {
  name: string;
  image?: string | null;
  item_name?: string;
  custom_pos_add_on_items?: ItemLinkRow[];
  custom_pos_item_variants?: ItemLinkRow[];
}

interface ProductDialogProps {
  onClose: () => void;
  editMode?: boolean;
  initialVariant?: Variant;
  initialAddons?: Array<Omit<Addon, 'category'>>;
  initialQuantity?: number;
  itemToReplace?: OrderItem;
}

const ProductDialog: React.FC<ProductDialogProps> = ({
  onClose,
  editMode = false,
  initialVariant,
  initialAddons = [],
  initialQuantity,
  itemToReplace
}) => {
  const { 
    selectedItem, 
    addToOrder, 
    removeFromOrder, 
    setSelectedItem, 
    activeOrders,
    menuItems,
    categories,
  } = usePOSStore();
  

  // State for the full item doc (used for all dialog content)
  const [itemDoc, setItemDoc] = useState<ProductItemDocument | null>(null);
  const [, setIsItemLoading] = useState(false);
  const [, setItemError] = useState<string | null>(null);

  // Fetch Item doc when dialog opens or selectedItem changes
  useEffect(() => {
    if (!selectedItem) {
      setItemDoc(null);
      setItemError(null);
      setIsItemLoading(false);
      return;
    }
    setIsItemLoading(true);
    setItemError(null);
    db.getDoc<ProductItemDocument>('Item', selectedItem.item)
      .then((doc) => {
        setItemDoc(doc);
      })
      .catch(() => {
        setItemError('Failed to fetch item details');
        setItemDoc(null);
      })
      .finally(() => {
        setIsItemLoading(false);
      });
  }, [selectedItem]);

  
  const addonDetails: Array<Omit<Addon, 'category'>> = itemDoc?.custom_pos_add_on_items?.map((entry) => {
    const menuAddon = menuItems.find((menuItem) => menuItem.item === entry.item);
    return menuAddon
      ? {
          id: menuAddon.item,
          name: menuAddon.item_name,
          price: Number(menuAddon.price),
        }
      : {
          id: entry.item,
          name: entry.item,
          price: 0,
        };
  }) || [];

  // The dish that owns the variants (e.g. Momo). Picking a variant switches the
  // selected item to that variant (e.g. Chicken Momo), whose own Item has no
  // variant list, so the list is kept from the dish that was opened first.
  const [variantSourceDoc, setVariantSourceDoc] = useState<ProductItemDocument | null>(null);
  useEffect(() => {
    if (!variantSourceDoc && Array.isArray(itemDoc?.custom_pos_item_variants) && itemDoc.custom_pos_item_variants.length) {
      setVariantSourceDoc(itemDoc);
    }
  }, [itemDoc, variantSourceDoc]);

  const variantDetails: Variant[] = variantSourceDoc?.custom_pos_item_variants?.map((entry) => {
    const menuVariant = menuItems.find((menuItem) => menuItem.item === entry.item);
    return menuVariant
      ? {
          id: menuVariant.item,
          name: menuVariant.item_name,
          price: Number(menuVariant.price),
        }
      : {
          id: entry.item,
          name: entry.item,
          price: 0,
        };
  }) || [];

  const [selectedAddons, setSelectedAddons] = useState<Array<{ id: string; name: string; price: number }>>(initialAddons);
  const [quantity, setQuantity] = useState<string>(editMode ? initialQuantity?.toString() || '0' : '0');
  const [comments, setComments] = useState<string>(itemToReplace?.comment || '');
  // The note field stays a one-line "add" row until it is wanted (or already has text).
  const [noteOpened, setNoteOpened] = useState(false);
  // New lines of a dish with variants: how many of each (2 Chicken + 1 Veg in one go).
  const [variantQty, setVariantQty] = useState<Record<string, number>>({});
  const dialogRef = useRef<HTMLDivElement>(null);

  // Find existing item in cart based on current selections and comments
  const existingCartItem = selectedItem ? activeOrders.find(
    order => order.id === selectedItem.id &&
    (!order.selectedVariant || order.selectedVariant.id === initialVariant?.id) &&
    (!order.selectedAddons || (order.selectedAddons.length === selectedAddons.length && 
      order.selectedAddons.every(addon => 
        selectedAddons.some(selAddon => selAddon.id === addon.id)
      ))) &&
    ((!order.comment && !comments) || (order.comment?.trim() === comments?.trim()))
  ) : null;

  // Initialize quantity and comments for new additions
  useEffect(() => {
    if (!editMode && selectedItem) {
      setQuantity('1');
      setComments('');
    }
  }, [selectedItem, editMode]);

  const [, setAddonItemCodes] = useState<string[]>([]);
  const [isAddonLoading, setIsAddonLoading] = useState(false);
  const [addonError, setAddonError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedItem) {
      setAddonItemCodes([]);
      setAddonError(null);
      setIsAddonLoading(false);
      return;
    }
    setIsAddonLoading(true);
    setAddonError(null);
    db.getDoc<ProductItemDocument>('Item', selectedItem.item)
      .then((doc) => {
        if (Array.isArray(doc.custom_pos_add_on_items)) {
          const codes = doc.custom_pos_add_on_items
            .map((entry) => entry.item)
            .filter(Boolean);
          setAddonItemCodes(codes);
        } else {
          setAddonItemCodes([]);
        }
      })
      .catch(() => {
        setAddonError('Failed to fetch add-ons');
        setAddonItemCodes([]);
      })
      .finally(() => {
        setIsAddonLoading(false);
      });
  }, [selectedItem]);


  // Handle click outside to close dialog
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dialogRef.current && !dialogRef.current.contains(event.target as Node)) {
        handleClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Phone keyboard: when it opens (the visible area shrinks), keep the note field in view.
  useEffect(() => {
    const vv = window.visualViewport;
    const keepNoteVisible = () => {
      const el = document.activeElement;
      if (el instanceof HTMLElement && el.id === 'product-notes') el.scrollIntoView({ block: 'nearest' });
    };
    vv?.addEventListener('resize', keepNoteVisible);
    window.addEventListener('resize', keepNoteVisible);
    return () => {
      vv?.removeEventListener('resize', keepNoteVisible);
      window.removeEventListener('resize', keepNoteVisible);
    };
  }, []);

  // Handle escape key to close dialog
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  if (!selectedItem) return null;

  // A dish with variants is ordered as one of its variants, never as itself.
  const mustPickVariant = variantDetails.length > 0 && selectedItem.item === variantSourceDoc?.name;

  // Always get price from menuItems for the main item
  const basePrice = selectedItem?.price ? Number(selectedItem.price) : 0;
  const numericQuantity = quantity === '' ? 0 : parseFloat(quantity);
  const addonsTotal = selectedAddons.reduce((sum, addon) => sum + addon.price, 0);
  const multiVariant = variantDetails.length > 0 && !editMode;
  const priceOf = (id: string) => Number(menuItems.find((m) => m.item === id)?.price ?? 0);
  const variantCount = Object.values(variantQty).reduce((a, b) => a + b, 0);
  const total = multiVariant
    ? Object.entries(variantQty).reduce((sum, [id, q]) => sum + (priceOf(id) + addonsTotal) * q, 0)
    : (basePrice + addonsTotal) * numericQuantity;
  const bumpVariant = (id: string, delta: number) =>
    setVariantQty((cur) => {
      const next = Math.max(0, Math.min(99, (cur[id] ?? 0) + delta));
      const rest = { ...cur };
      delete rest[id];
      return next ? { ...rest, [id]: next } : rest;
    });

  const handleQuantityChange = (value: string) => {
    // Only allow valid numbers and one decimal point
    const isValid = /^\d*\.?\d*$/.test(value);
    if (!isValid) return;

    if (value === '') {
      setQuantity('');
      return;
    }

    setQuantity(value);
  };

  const handleIncrement = () => {
    const currentNum = quantity === '' ? 0 : parseFloat(quantity);
    if (currentNum < 99) {
      setQuantity(Math.round((currentNum + 1) * 1000) / 1000 + '');
    }
  };

  const handleDecrement = () => {
    const currentNum = quantity === '' ? 0 : parseFloat(quantity);
    if (currentNum > 0) {
      setQuantity(Math.round((currentNum - 1) * 1000) / 1000 + '');
    }
  };

  const addAddons = (qty: number) => {
    selectedAddons.forEach(addon => {
      const menuAddon = menuItems.find(item => item.item === addon.id);
      addToOrder(
        menuAddon
          ? { ...menuAddon, quantity: qty, price: addon.price }
          : ({
              id: addon.id, name: addon.name, price: addon.price, quantity: qty, image: null,
              item: addon.id, item_name: addon.name, course: '', description: '',
              special_dish: 0 as 0 | 1, tax_rate: 0,
            } as OrderItem)
      );
    });
  };

  const handleAddVariants = () => {
    const comment = comments.trim() || undefined;
    Object.entries(variantQty).forEach(([id, qty]) => {
      const menuVariant = menuItems.find((m) => m.item === id);
      if (menuVariant && qty > 0) addToOrder({ ...menuVariant, quantity: qty, price: Number(menuVariant.price), comment });
    });
    if (variantCount) addAddons(variantCount);
    handleClose();
  };

  const handleAddToOrder = () => {
    if (multiVariant) return handleAddVariants();
    const numericQuantity = typeof quantity === 'string' ? parseFloat(quantity) : quantity;
    if (isNaN(numericQuantity) || numericQuantity <= 0) {
      return; // Don't add to order if quantity is 0 or invalid
    }
    if (mustPickVariant) {
      return;
    }

    if (editMode && itemToReplace?.uniqueId) {
      // Remove the old item first
      removeFromOrder(itemToReplace.uniqueId);
    }

    // Add main item as a cart line
    const trimmedComment = comments.trim();
    const orderItem: OrderItem = {
      ...selectedItem,
      quantity: numericQuantity,
      price: basePrice,
      comment: trimmedComment || undefined
    };
    addToOrder(orderItem);

    addAddons(numericQuantity);

    handleClose();
  };

  const handleClose = () => {
    setSelectedItem(null);
    onClose();
  };

  const handleAddonToggle = (addon: Omit<Addon, 'category'>) => {
    setSelectedAddons(current => 
      current.some(item => item.id === addon.id)
        ? current.filter(item => item.id !== addon.id)
        : [...current, addon]
    );
  };

  // Handler to switch to a variant item
  const handleVariantClick = (variantId: string) => {
    const menuVariant = menuItems.find((menuItem) => menuItem.item === variantId);
    if (menuVariant) {
      setSelectedItem(menuVariant);
    }
  };

  const showNote = noteOpened || !!comments;
  // No "loading" row: it flashed for every dish, even ones with no add-ons.
  const hasAddons = !!addonError || addonDetails.length > 0;
  const canAdd = multiVariant ? variantCount > 0 : numericQuantity > 0 && !mustPickVariant;

  const title = multiVariant ? variantSourceDoc?.item_name || selectedItem.item_name : selectedItem.item_name;
  const stepBtn = 'h-9 w-9 rounded-full [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11';

  return (
    <Dialog open={true} onOpenChange={handleClose}>
      <DialogContent
        ref={dialogRef}
        variant="xlarge"
        className="flex max-h-dialog-max-h w-full flex-col overflow-hidden bg-white p-0 md:max-w-xl"
        showCloseButton={false}
      >
        {/* Dish: small photo, name, course, price */}
        <div className="flex shrink-0 items-center gap-3 border-b border-gray-100 p-3 pe-2 sm:p-4 sm:pe-3">
          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg sm:h-16 sm:w-16">
            <ItemThumb
              src={itemDoc?.image}
              courseName={selectedItem.course}
              courseIcon={categories.find((c) => c.name === selectedItem.course)?.icon}
              iconClassName="h-6 w-6"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="line-clamp-2 text-lg font-semibold leading-6 text-gray-900">{title}</h2>
            <p className="truncate text-sm text-gray-500">
              {selectedItem.course_label || selectedItem.course}
              {!multiVariant && !mustPickVariant && basePrice > 0 && (
                <>
                  {(selectedItem.course_label || selectedItem.course) && ' · '}
                  <span className="tabular-nums">{formatCurrency(basePrice)}</span>
                </>
              )}
            </p>
          </div>
          <Button onClick={handleClose} variant="ghost" size="icon" aria-label="Close" className="self-start text-gray-500">
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Options */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 sm:p-4">
          {variantDetails.length > 0 && (
            <section>
              <h3 className="mb-1.5 text-sm font-semibold text-gray-900">
                {t('product_dialog.variants')}
                {multiVariant && <span className="ms-2 text-xs font-normal text-gray-500">Tap to add · pick as many as you need</span>}
              </h3>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {variantDetails.map((variant) => {
                  const price = priceOf(variant.id);
                  if (!multiVariant) {
                    return (
                      <Button variant="plain" size="auto"
                        key={variant.id}
                        type="button"
                        onClick={() => handleVariantClick(variant.id)}
                        aria-pressed={variant.id === selectedItem?.item}
                        className={cn(
                          'min-h-11 w-full justify-between gap-2 rounded-lg border px-3 py-2',
                          variant.id === selectedItem?.item ? 'border-primary bg-primary-50' : 'border-gray-200 hover:border-primary-200'
                        )}
                      >
                        <span className="truncate font-medium">{variant.name}</span>
                        <span className="shrink-0 text-sm tabular-nums text-gray-500">{formatCurrency(price)}</span>
                      </Button>
                    );
                  }
                  const q = variantQty[variant.id] ?? 0;
                  return (
                    <div
                      key={variant.id}
                      className={cn('flex items-center gap-2 rounded-lg border py-1 pe-1 ps-3 transition', q ? 'border-primary bg-primary-50' : 'border-gray-200')}
                    >
                      <Button variant="plain" size="auto" type="button" onClick={() => bumpVariant(variant.id, 1)} className="min-w-0 flex-1 flex-col items-start self-stretch justify-center">
                        <span className="w-full truncate text-sm font-medium leading-5">{variant.name}</span>
                        <span className="text-xs tabular-nums leading-4 text-gray-500">{formatCurrency(price)}</span>
                      </Button>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button type="button" variant="outline" size="icon" className={stepBtn} disabled={!q} aria-label={`One less ${variant.name}`} onClick={() => bumpVariant(variant.id, -1)}>
                          <Minus className="h-4 w-4" />
                        </Button>
                        <span className="w-6 text-center text-sm font-semibold tabular-nums" aria-live="polite">{q}</span>
                        <Button type="button" variant="outline" size="icon" className={stepBtn} aria-label={`One more ${variant.name}`} onClick={() => bumpVariant(variant.id, 1)}>
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {!multiVariant && (
            <section className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-gray-900">{t('product_dialog.quantity')}</h3>
              <div className="flex items-center gap-1.5">
                <Button onClick={handleDecrement} variant="outline" size="icon" className={stepBtn} aria-label="Decrease quantity">
                  <Minus className="h-4 w-4" />
                </Button>
                <Input
                  type="number"
                  min="0"
                  max="99"
                  inputMode="decimal"
                  aria-label={t('product_dialog.quantity')}
                  value={quantity}
                  onChange={(e) => handleQuantityChange(e.target.value)}
                  onBlur={() => { if (quantity === '') setQuantity('0'); }}
                  className="h-9 w-14 px-1 text-center font-semibold tabular-nums [@media(pointer:coarse)]:h-11"
                />
                <Button onClick={handleIncrement} variant="outline" size="icon" className={stepBtn} aria-label="Increase quantity">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </section>
          )}

          {hasAddons && (
            <section>
              <h3 className="mb-1.5 text-sm font-semibold text-gray-900">{t('product_dialog.addons')}</h3>
              {isAddonLoading ? (
                <p className="text-sm text-gray-500">{t('product_dialog.loading_addons')}</p>
              ) : addonError ? (
                <p className="text-sm text-red-600">{addonError}</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {addonDetails.map((addon) => {
                    const on = selectedAddons.some((item) => item.id === addon.id);
                    return (
                      <Button variant="outline" size="sm"
                        key={addon.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => handleAddonToggle({ id: addon.id, name: addon.name, price: Number(addon.price) })}
                        className={cn(
                          'gap-1.5 rounded-full px-3 shadow-none',
                          on && 'border-primary bg-primary-50 text-primary-700 hover:bg-primary-100 hover:text-primary-700'
                        )}
                      >
                        {on ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4 text-gray-400" />}
                        <span>{addon.name}</span>
                        <span className={cn('text-xs tabular-nums', on ? 'text-primary-700' : 'text-gray-500')}>+{formatCurrency(Number(addon.price))}</span>
                      </Button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          <section>
            {showNote ? (
              <>
                <label htmlFor="product-notes" className="mb-1.5 block text-sm font-semibold text-gray-900">{t('product_dialog.special_instructions')}</label>
                <Input
                  id="product-notes"
                  autoFocus={noteOpened}
                  placeholder={t('product_dialog.special_instructions_placeholder')}
                  value={comments}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setComments(e.target.value)}
                  onFocus={(e) => {
                    // Wait for the phone keyboard to open, then keep the field above it.
                    const el = e.currentTarget;
                    window.setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
                  }}
                />
                {multiVariant && <p className="mt-1 text-xs text-gray-500">Applies to every variant added now. For different notes, add them one at a time.</p>}
              </>
            ) : (
              <Button
                type="button"
                variant="plain"
                size="auto"
                onClick={() => { setNoteOpened(true); }}
                className="min-h-11 w-full gap-2 rounded-lg border border-dashed border-gray-300 px-3 text-sm font-medium text-gray-600 hover:border-primary-200 hover:text-primary-700"
              >
                <MessageSquarePlus className="h-4 w-4" />
                {t('product_dialog.special_instructions')}
              </Button>
            )}
          </section>
        </div>

        {/* Always-visible total and add */}
        <div className="flex shrink-0 items-center gap-3 border-t border-gray-200 bg-white px-3 py-2.5 sm:px-4">
          <div className="min-w-0">
            <p className="text-xs leading-4 text-gray-500">{t('product_dialog.total')}</p>
            <p className="text-lg font-semibold tabular-nums leading-6">{formatCurrency(total)}</p>
          </div>
          <Button onClick={handleAddToOrder} className="ms-auto min-w-40" size="lg" disabled={!canAdd}>
            {multiVariant
              ? variantCount
                ? `Add ${variantCount} item${variantCount > 1 ? 's' : ''}`
                : 'Pick a variant'
              : mustPickVariant
                ? 'Pick a variant'
                : editMode || existingCartItem
                  ? t('product_dialog.update_order')
                  : t('product_dialog.add_to_order')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ProductDialog; 