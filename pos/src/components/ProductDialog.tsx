import React, { useState, useEffect, useRef, ChangeEvent } from 'react';
import { X, Plus, Minus } from 'lucide-react';
import { OrderItem, usePOSStore } from '../store/pos-store';
import { cn } from '@ury/ui';
import { formatCurrency } from '@ury/core';
import { Button, Dialog, DialogContent, Input } from '@ury/ui';
import { db } from '@ury/core';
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
    menuItems
  } = usePOSStore();
  

  // State for the full item doc (used for all dialog content)
  const [itemDoc, setItemDoc] = useState<any | null>(null);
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
    db.getDoc('Item', selectedItem.item)
      .then((doc: any) => {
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

  
  const addonDetails = Array.isArray(itemDoc?.custom_pos_add_on_items)
    ? itemDoc.custom_pos_add_on_items
        .map((entry: any) => {
          const menuAddon = menuItems.find((menuItem: any) => menuItem.item === entry.item);
          return menuAddon
            ? {
                id: menuAddon.item,
                name: menuAddon.item_name,
                price: Number(menuAddon.price)
              }
            : {
                id: entry.item,
                name: entry.item,
                price: 0
              };
        })
        .filter(Boolean)
    : [];

  // The dish that owns the variants (e.g. Momo). Picking a variant switches the
  // selected item to that variant (e.g. Chicken Momo), whose own Item has no
  // variant list, so the list is kept from the dish that was opened first.
  const [variantSourceDoc, setVariantSourceDoc] = useState<any | null>(null);
  useEffect(() => {
    if (!variantSourceDoc && Array.isArray(itemDoc?.custom_pos_item_variants) && itemDoc.custom_pos_item_variants.length) {
      setVariantSourceDoc(itemDoc);
    }
  }, [itemDoc, variantSourceDoc]);

  const variantDetails = Array.isArray(variantSourceDoc?.custom_pos_item_variants)
    ? variantSourceDoc.custom_pos_item_variants
        .map((entry: any) => {
          const menuVariant = menuItems.find((menuItem: any) => menuItem.item === entry.item);
          return menuVariant
            ? {
                id: menuVariant.item,
                name: menuVariant.item_name,
                price: Number(menuVariant.price)
              }
            : {
                id: entry.item,
                name: entry.item,
                price: 0
              };
        })
        .filter(Boolean)
    : [];

  const [selectedAddons, setSelectedAddons] = useState<Array<{ id: string; name: string; price: number }>>(initialAddons);
  const [quantity, setQuantity] = useState<string>(editMode ? initialQuantity?.toString() || '0' : '0');
  const [comments, setComments] = useState<string>(itemToReplace?.comment || '');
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
    db.getDoc('Item', selectedItem.item)
      .then((doc: any) => {
        if (Array.isArray(doc.custom_pos_add_on_items)) {
          const codes = doc.custom_pos_add_on_items
            .map((entry: any) => entry.item)
            .filter(Boolean);
          setAddonItemCodes(codes);
        } else {
          setAddonItemCodes([]);
        }
      })
      .catch((_err: any) => {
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
      const { [id]: _drop, ...rest } = cur;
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
    const menuVariant = menuItems.find((m: any) => m.item === variantId);
    if (menuVariant) {
      setSelectedItem(menuVariant);
    }
  };

  const hasAddons = isAddonLoading || !!addonError || addonDetails.length > 0;
  const canAdd = multiVariant ? variantCount > 0 : numericQuantity > 0 && !mustPickVariant;
  const imageName = (itemDoc?.item_name || itemDoc?.name || selectedItem.item_name || '').slice(0, 2).toUpperCase();

  return (
    <Dialog open={true} onOpenChange={handleClose}>
      <DialogContent
        ref={dialogRef}
        variant="xlarge"
        className="bg-white w-full max-w-4xl lg:max-w-5xl xl:max-w-6xl max-h-dialog-max-h overflow-hidden flex flex-col md:flex-row p-0"
        showCloseButton={false}
      >
        {/* Photo */}
        <div className="relative h-40 shrink-0 md:h-auto md:w-2/5">
          {itemDoc?.image ? (
            <img src={itemDoc.image} alt="" className="h-full w-full object-cover md:rounded-l-lg" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary-50 to-gray-100 text-6xl font-semibold text-primary-200 md:rounded-l-lg">
              {imageName}
            </div>
          )}
          <Button onClick={handleClose} variant="outline" size="icon" aria-label="Close" className="absolute top-3 right-3 bg-white/95 shadow">
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Details */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-6 overflow-y-auto p-6">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">
                {multiVariant ? variantSourceDoc?.item_name || selectedItem.item_name : selectedItem.item_name}
              </h2>
              {(selectedItem.course_label || selectedItem.course) && (
                <span className="mt-1 inline-block text-sm font-medium text-primary-700">{selectedItem.course_label || selectedItem.course}</span>
              )}
            </div>

            {variantDetails.length > 0 && (
              <section>
                <h3 className="mb-2 font-semibold">
                  {t('product_dialog.variants')}
                  {multiVariant && <span className="ml-2 text-xs font-normal text-gray-500">Tap to add · pick as many as you need</span>}
                </h3>
                <div className="grid gap-2 xl:grid-cols-2">
                  {variantDetails.map((variant: any) => {
                    const price = priceOf(variant.id);
                    if (!multiVariant) {
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => handleVariantClick(variant.id)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-lg border p-3 text-left',
                            variant.id === selectedItem?.item ? 'border-primary bg-primary-50' : 'border-gray-200 hover:border-primary-200'
                          )}
                        >
                          <span className="font-medium">{variant.name}</span>
                          <span className="text-sm text-gray-500">{formatCurrency(price)}</span>
                        </button>
                      );
                    }
                    const q = variantQty[variant.id] ?? 0;
                    return (
                      <div
                        key={variant.id}
                        className={cn('flex items-center gap-3 rounded-lg border p-2 pl-3 transition', q ? 'border-primary bg-primary-50' : 'border-gray-200')}
                      >
                        <button type="button" onClick={() => bumpVariant(variant.id, 1)} className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 py-1 text-left">
                          <span className="truncate font-medium">{variant.name}</span>
                          <span className="shrink-0 text-sm text-gray-500">{formatCurrency(price)}</span>
                        </button>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button type="button" variant="outline" size="icon" className="h-9 w-9 rounded-full" disabled={!q} aria-label={`One less ${variant.name}`} onClick={() => bumpVariant(variant.id, -1)}>
                            <Minus className="h-4 w-4" />
                          </Button>
                          <span className="w-7 text-center font-semibold tabular-nums" aria-live="polite">{q}</span>
                          <Button type="button" variant="outline" size="icon" className="h-9 w-9 rounded-full" aria-label={`One more ${variant.name}`} onClick={() => bumpVariant(variant.id, 1)}>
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
              <section>
                <h3 className="mb-2 font-semibold">{t('product_dialog.quantity')}</h3>
                <div className="flex items-center gap-2">
                  <Button onClick={handleDecrement} variant="outline" size="icon" className="h-10 w-10 rounded-full" aria-label="Decrease quantity">
                    <Minus className="h-4 w-4" />
                  </Button>
                  <Input
                    type="number"
                    min="0"
                    max="99"
                    aria-label={t('product_dialog.quantity')}
                    value={quantity}
                    onChange={(e) => handleQuantityChange(e.target.value)}
                    onBlur={() => { if (quantity === '') setQuantity('0'); }}
                    className="w-16 text-center"
                  />
                  <Button onClick={handleIncrement} variant="outline" size="icon" className="h-10 w-10 rounded-full" aria-label="Increase quantity">
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </section>
            )}

            <section>
              <label htmlFor="product-notes" className="mb-2 block font-semibold">{t('product_dialog.special_instructions')}</label>
              <Input
                id="product-notes"
                placeholder={t('product_dialog.special_instructions_placeholder')}
                value={comments}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setComments(e.target.value)}
              />
              {multiVariant && <p className="mt-1 text-xs text-gray-500">Applies to every variant added now. For different notes, add them one at a time.</p>}
            </section>

            {hasAddons && (
              <section>
                <h3 className="mb-2 font-semibold">{t('product_dialog.addons')}</h3>
                {isAddonLoading ? (
                  <p className="text-sm text-gray-500">{t('product_dialog.loading_addons')}</p>
                ) : addonError ? (
                  <p className="text-sm text-red-600">{addonError}</p>
                ) : (
                  <div className="space-y-2">
                    {addonDetails.map((addon: any) => (
                      <button
                        key={addon.id}
                        type="button"
                        onClick={() => handleAddonToggle({ id: addon.id, name: addon.name, price: Number(addon.price) })}
                        className={cn(
                          'flex w-full items-center justify-between rounded-lg border p-3 text-left',
                          selectedAddons.some(item => item.id === addon.id) ? 'border-primary bg-primary-50' : 'border-gray-200 hover:border-primary-200'
                        )}
                      >
                        <span>{addon.name}</span>
                        <span className="text-sm text-gray-500">+{formatCurrency(Number(addon.price))}</span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Always-visible total */}
          <div className="flex items-center gap-4 border-t border-gray-200 bg-white p-4">
            <div className="min-w-0">
              <p className="text-xs text-gray-500">{t('product_dialog.total')}</p>
              <p className="text-xl font-semibold tabular-nums">{formatCurrency(total)}</p>
            </div>
            <Button onClick={handleAddToOrder} className="ml-auto min-w-44" size="lg" disabled={!canAdd}>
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
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ProductDialog; 