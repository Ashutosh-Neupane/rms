import React from 'react';
import { Plus, Utensils } from 'lucide-react';
import { Button, Card } from '@trevo/ui';

export const NoMenuItems: React.FC<{ filtered: boolean; canAdd: boolean; onAdd: () => void }> = ({ filtered, canAdd, onAdd }) => (
  <Card className="p-16 flex flex-col items-center justify-center text-center rounded-xl border border-gray-100 shadow-sm bg-white">
    <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-5">
      <Utensils className="w-8 h-8 text-primary" />
    </div>
    <h3 className="text-xl font-bold text-gray-900 mb-2">No Items Found</h3>
    <p className="text-gray-500 mb-8 max-w-sm">
      {filtered
        ? "We couldn't find any items matching your filters."
        : 'Your menu is empty. Start adding delicious items for your customers!'}
    </p>
    <Button
      onClick={onAdd}
      disabled={!canAdd}
      className="bg-primary hover:bg-primary/90 text-white font-semibold flex items-center gap-1.5 shadow-xs px-6"
    >
      <Plus className="w-4 h-4" />
      <span>Add Menu Item</span>
    </Button>
  </Card>
);
