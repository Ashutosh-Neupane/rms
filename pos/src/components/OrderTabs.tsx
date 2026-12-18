import { Plus, X, FilePlus2 as FilePlusCorner, FilePenLine } from 'lucide-react';
import { usePOSStore } from '../store/pos-store';
import { cn, Button, ScrollFade } from '@trevo/ui';
import { useRef, useEffect } from 'react';
import { useState } from 'react';
import { generateCartHash } from '../store/pos-store';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@trevo/ui';
import { t } from '../i18n';


const OrderTabs = ({ disabled }: { disabled?: boolean }) => {
  const store = usePOSStore();
  const { tabOrder, activeTabId, switchTab, addTab, closeTab, heldTabs, orderId } = store;
  
  const [confirmCloseTabId, setConfirmCloseTabId] = useState<string | null>(null);
  const [closeActionType, setCloseActionType] = useState<'discard' | 'unsaved'>('discard');
  
  const [draggedTabIndex, setDraggedTabIndex] = useState<number | null>(null);
  const [dragOverTabIndex, setDragOverTabIndex] = useState<number | null>(null);

  const handleCloseClick = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation();
    if (disabled) return;
    
    let state = usePOSStore.getState();
    if (state.activeTabId !== tabId) {
      switchTab(tabId);
      state = usePOSStore.getState();
    }
    
    if (state.activeOrders.length === 0) {
      closeTab(tabId);
    } else if (!state.isUpdatingOrder) {
      setCloseActionType('discard');
      setConfirmCloseTabId(tabId);
    } else {
      const currentHash = generateCartHash(state);
      if (currentHash !== state.originalCartHash) {
        setCloseActionType('unsaved');
        setConfirmCloseTabId(tabId);
      } else {
        closeTab(tabId);
      }
    }
  };
  
  const scrollContainerRef = useRef<HTMLElement>(null);
  const activeTabRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeTabRef.current && scrollContainerRef.current) {
      activeTabRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center'
      });
    }
  }, [activeTabId, tabOrder.length]);

  return (
    <div>
      <ScrollFade ref={scrollContainerRef} className="items-center gap-1.5">
        {tabOrder.map((tab, index) => {
          const isActive = activeTabId === tab.id;
          const isDraft = isActive ? !!orderId : !!heldTabs[tab.id]?.orderId;
          
          return (
            <div
              key={tab.id}
              ref={isActive ? activeTabRef : null}
              draggable={!disabled}
              onDragStart={(e) => {
                setDraggedTabIndex(index);
                e.dataTransfer.effectAllowed = 'move';
                // Set data so Firefox allows dragging
                e.dataTransfer.setData('text/plain', tab.id);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverTabIndex !== index) {
                  setDragOverTabIndex(index);
                }
              }}
              onDragLeave={() => {
                if (dragOverTabIndex === index) {
                  setDragOverTabIndex(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (draggedTabIndex !== null && draggedTabIndex !== index) {
                  store.reorderTabs(draggedTabIndex, index);
                }
                setDraggedTabIndex(null);
                setDragOverTabIndex(null);
              }}
              onDragEnd={() => {
                setDraggedTabIndex(null);
                setDragOverTabIndex(null);
              }}
              className={cn(
                'group relative flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border ps-2.5 pe-0.5 text-sm font-medium transition-colors duration-150 [@media(pointer:coarse)]:h-11',
                isActive
                  ? 'border-primary/40 bg-primary-50 text-primary-700'
                  : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900',
                disabled && 'opacity-50 cursor-not-allowed',
                !disabled && 'cursor-grab active:cursor-grabbing',
                draggedTabIndex === index && 'opacity-40 scale-95',
                dragOverTabIndex === index && draggedTabIndex !== index && (
                  draggedTabIndex !== null && draggedTabIndex > index
                    ? 'shadow-[-3px_0_0_0_#0ea5e9]' // subtle left highlight
                    : 'shadow-[3px_0_0_0_#0ea5e9]'  // subtle right highlight
                )
              )}
            >
              {isDraft ? (
                <FilePenLine className="w-4 h-4 text-yellow-500" />
              ) : (
                <FilePlusCorner className="w-4 h-4 text-green-500" />
              )}
              
              <Button variant="plain" size="auto"
                type="button"
                onClick={() => !disabled && switchTab(tab.id)}
                disabled={disabled}
                aria-current={isActive ? 'page' : undefined}
                className="self-stretch font-medium"
              >
                {tab.name}
              </Button>
              
              <Button variant="ghost" size="icon"
                type="button"
                onClick={(e) => handleCloseClick(e, tab.id)}
                disabled={disabled}
                aria-label="Close order"
                title="Close order"
                className={cn(
                  'h-8 w-8 rounded-md [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10',
                  isActive ? 'text-primary-500 hover:text-primary-700' : 'text-gray-400 hover:text-gray-700'
                )}
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
          );
        })}
        
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 flex-shrink-0 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-primary-600 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          onClick={() => !disabled && addTab()}
          disabled={disabled}
          title="Add new order"
          aria-label="Add new order"
        >
          <Plus className="w-4 h-4" />
        </Button>
      </ScrollFade>

      <Dialog open={!!confirmCloseTabId} onOpenChange={(open) => !open && setConfirmCloseTabId(null)}>
        <DialogContent size="sm" showCloseButton onClose={() => setConfirmCloseTabId(null)}>
          <DialogHeader>
            <DialogTitle>
              {closeActionType === 'discard' ? 'Remove Cart' : 'Unsaved Changes'}
            </DialogTitle>
            <DialogDescription>
              {closeActionType === 'discard'
                ? 'This cart contains items. Do you want to remove it?'
                : 'This cart has unsaved changes. Please verify.'}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            {closeActionType === 'discard' ? (
              <>
                <Button variant="outline" onClick={() => setConfirmCloseTabId(null)}>
                  {t('common.cancel')}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    if (confirmCloseTabId) {
                      closeTab(confirmCloseTabId);
                      setConfirmCloseTabId(null);
                    }
                  }}
                >
                  Remove
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={() => setConfirmCloseTabId(null)}>
                {t('common.cancel')}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};


export default OrderTabs;
