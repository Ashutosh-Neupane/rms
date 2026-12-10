import React from 'react';
import { useConfigure } from '../../../context/ConfigureContext';
import { Input } from '@trevo/ui';
import { Switch } from '../../ui/switch';

export function BranchSection() {
  const { branch, updateBranch } = useConfigure();

  return (
    <div className="space-y-5 w-full">
      {/* Row 1: Branch Name + Tax ID */}
      <div className="grid grid-cols-1 w-full gap-4">
        <div className="space-y-1.5">
          <label htmlFor="setup-branch-name" className="text-sm font-medium text-foreground">
            Branch Name <span className="text-red-500">*</span>
          </label>
          <Input
            id="setup-branch-name"
            type="text"
            value={branch.branchName}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              updateBranch({ branchName: e.target.value })
            }
            placeholder="Main Branch"
            className="w-full"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="setup-tax-id" className="text-sm font-medium text-foreground">Tax ID</label>
          <Input
            id="setup-tax-id"
            type="text"
            value={branch.taxId}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              updateBranch({ taxId: e.target.value })
            }
            placeholder="Optional"
            className="w-full"
          />
          <p className="text-xs text-muted-foreground">
            Optional, add this now or later.
          </p>
        </div>
      </div>

      {/* Row 2: Invoice Prefix + Delivery apps Switch */}
      <div className="grid grid-cols-1 w-full gap-4 items-start">
        <div className="space-y-1.5">
          <label htmlFor="setup-invoice-prefix" className="text-sm font-medium text-foreground">
            Invoice Prefix <span className="text-red-500">*</span>
          </label>
          <Input
            id="setup-invoice-prefix"
            type="text"
            value={branch.invoicePrefix}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              updateBranch({ invoicePrefix: e.target.value })
            }
            placeholder="INV-"
            className="w-full"
          />
          <p className="text-xs text-muted-foreground">
            Shown at the start of every bill number, like INV-0001.
          </p>
        </div>

        <div className="space-y-2 pt-1">
          <div className="flex items-center gap-3">
            <Switch
              id="takes-aggregator"
              checked={branch.takesAggregatorOrders}
              onCheckedChange={(checked: boolean) =>
                updateBranch({ takesAggregatorOrders: checked })
              }
            />
            <label
              htmlFor="takes-aggregator"
              className="text-sm font-medium text-foreground cursor-pointer leading-snug"
            >
              Takes orders through food-delivery apps
            </label>
          </div>
        </div>
      </div>

      {/* Row 3: Aggregator Prefix (conditional, only when switch is ON) */}
      {branch.takesAggregatorOrders && (
        <div className="space-y-1.5 w-full">
          <label htmlFor="setup-aggregator-prefix" className="text-sm font-medium text-foreground">
            Aggregator Prefix
          </label>
          <Input
            id="setup-aggregator-prefix"
            type="text"
            value={branch.aggregatorPrefix}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              updateBranch({ aggregatorPrefix: e.target.value })
            }
            placeholder="AGG-"
            className="w-full"
          />
          <p className="text-xs text-muted-foreground">
            A separate bill number series for delivery app orders.
          </p>
        </div>
      )}
    </div>
  );
}
