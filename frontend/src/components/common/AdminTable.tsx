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
  <div className="enter-fade overflow-hidden rounded-xl border border-border bg-card shadow-xs">
    <table className="responsive-table actions-top w-full text-left text-body text-gray-600">
      <thead className="border-b border-border bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
        <tr>
          {headers.filter((h) => !h.hidden).map((h) => (
            <th key={h.label} className={h.right ? 'px-5 py-3 text-right' : 'px-5 py-3'}>{h.label}</th>
          ))}
        </tr>
      </thead>
      <tbody className="enter-list divide-y divide-gray-100">{children}</tbody>
    </table>
  </div>
);
