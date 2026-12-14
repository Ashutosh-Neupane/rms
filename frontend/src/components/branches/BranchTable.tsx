import React from 'react';
import { Edit2, Eye } from 'lucide-react';
import { Button } from '@trevo/ui';
import type { BranchData } from './branchTypes';

export const BranchTable: React.FC<{ branches: BranchData[]; onView: (branch: BranchData) => void; onEdit: (branch: BranchData) => void }> = ({ branches, onView, onEdit }) => (
  <div className="bg-card rounded-xl border border-border shadow-xs overflow-hidden">
    <table className="responsive-table w-full text-left text-body text-gray-600">
      <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500 font-semibold">
        <tr>
          <th className="px-6 py-4">Branch</th>
          <th className="px-6 py-4">Default Menu</th>
          <th className="px-6 py-4 text-right">Actions</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {branches.map((b) => (
          <tr
            key={b.name}
            className="hover:bg-gray-50/50 transition-colors"
          >
            <td className="px-6 py-4 font-semibold text-gray-900" data-label="Branch">{b.branch || b.branch_name || b.name}</td>
            <td className="px-6 py-4 text-gray-600" data-label="Default Menu">{b.default_menu || '-'}</td>
            <td className="px-6 py-4 text-right" data-label="Actions">
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onView(b)}
                  className="text-gray-500 hover:text-primary p-1.5 h-11 w-11"
                  title="View Branch"
                >
                  <Eye className="w-4 h-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onEdit(b)}
                  className="text-gray-500 hover:text-primary p-1.5 h-11 w-11"
                  title="Edit Branch"
                >
                  <Edit2 className="w-4 h-4" />
                </Button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
