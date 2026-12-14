import React from 'react';

export interface AdminTableHeader {
  label: string;
  /** Right-aligned (the Actions column). */
  right?: boolean;
  /** Leave the column out (for example, Branch when there is only one branch). */
  hidden?: boolean;
}

/** The card, table and heading row shared by the list pages. Pass the `<tr>` rows as children. */
export const AdminTable: React.FC<{ headers: AdminTableHeader[]; children: React.ReactNode }> = ({ headers, children }) => (
  <div className="bg-card rounded-xl border border-border shadow-xs overflow-hidden">
    <table className="responsive-table w-full text-left text-body text-gray-600">
      <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500 font-semibold">
        <tr>
          {headers.filter((h) => !h.hidden).map((h) => (
            <th key={h.label} className={h.right ? 'px-6 py-4 text-right' : 'px-6 py-4'}>{h.label}</th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">{children}</tbody>
    </table>
  </div>
);
