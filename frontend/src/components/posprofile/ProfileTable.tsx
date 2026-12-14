import React from 'react';
import { Edit2, Eye } from 'lucide-react';
import { Badge, Button } from '@trevo/ui';
import type { PosProfileRecord } from './profileTypes';

export const ProfileTable: React.FC<{ profiles: PosProfileRecord[]; onView: (profile: PosProfileRecord) => void; onEdit: (profile: PosProfileRecord) => void }> = ({ profiles, onView, onEdit }) => (
  <div className="bg-card rounded-xl border border-border shadow-xs overflow-hidden">
    <table className="responsive-table w-full text-left text-body text-gray-600">
      <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500 font-semibold">
        <tr>
          <th className="px-6 py-4">Billing counter</th>
          <th className="px-6 py-4">Warehouse</th>
          <th className="px-6 py-4">Price List</th>
          <th className="px-6 py-4">Activation Status</th>
          <th className="px-6 py-4 text-right">Actions</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {profiles.map((p) => (
          <tr
            key={p.name}
            className="hover:bg-gray-50/50 transition-colors"
          >
            <td className="px-6 py-4 font-semibold text-gray-900" data-label="Billing counter">{p.name}</td>
            <td className="px-6 py-4 text-gray-600" data-label="Warehouse">{p.warehouse || p.company || '-'}</td>
            <td className="px-6 py-4 text-gray-600" data-label="Price List">{p.selling_price_list || 'Standard Selling'}</td>
            <td className="px-6 py-4" data-label="Activation Status">
              <Badge variant={!p.disabled ? "success" : "outline"} size="sm">
                {!p.disabled ? 'Active' : 'Inactive'}
              </Badge>
            </td>
            <td className="px-6 py-4 text-right" data-label="Actions">
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onView(p)}
                  className="text-gray-500 hover:text-primary p-1.5 h-11 w-11"
                  title="View Profile"
                >
                  <Eye className="w-4 h-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onEdit(p)}
                  className="text-gray-500 hover:text-primary p-1.5 h-11 w-11"
                  title="Edit Profile"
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
