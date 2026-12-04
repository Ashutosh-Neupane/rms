import React from 'react';
import { formatCurrency } from '@ury/core';
import { Card, CardHeader, CardTitle, CardContent, Badge, Spinner } from '@ury/ui';
import { useBranchContext } from '../../context/BranchContext';
import { TransactionRecord } from '../../services/dashboard';

/** "16:52:39.864918" -> "16:52" */
const shortTime = (t?: string) => (t || '').split('.')[0].slice(0, 5);

interface ReportWidgetsProps {
  recentTransactions: TransactionRecord[];
  loading: boolean;
}

export const ReportWidgets: React.FC<ReportWidgetsProps> = ({ recentTransactions, loading }) => {
  const { activeBranchId, activeBranch } = useBranchContext();

  const activeBranchName = activeBranchId === 'all' ? 'All Branches' : (activeBranch?.name || 'Selected Branch');

  return (
    <div className="space-y-6">
      {/* Live POS Transactions */}
      <Card padding="none" className="rounded-xl border border-gray-200 bg-white shadow-xs overflow-hidden">
        <CardHeader className="border-b border-gray-100 bg-gray-50/50 p-4 lg:p-5">
          <div>
            <CardTitle className="text-base lg:text-lg font-bold text-gray-900">
              Today's bills
            </CardTitle>
            <p className="text-xs text-gray-500 mt-0.5">
              Open orders and paid bills, newest first
            </p>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="py-12 flex items-center justify-center">
              <Spinner className="w-6 h-6 text-primary" />
            </div>
          ) : (
            <>
            {/* Phone: one card per bill */}
            <ul className="md:hidden divide-y divide-gray-100">
              {recentTransactions.length === 0 && (
                <li className="px-4 py-8 text-center text-gray-500">No transactions recorded yet today.</li>
              )}
              {recentTransactions.map((tx) => (
                <li key={tx.name} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900">
                      {tx.restaurant_table || 'Counter'}
                      <span className="ms-2 text-xs font-normal text-gray-500">{tx.order_type || 'Dine In'} · {shortTime(tx.posting_time)}</span>
                    </p>
                    <p className="truncate text-xs text-gray-500">{tx.customer || 'Walk-in Customer'} · {tx.name}</p>
                  </div>
                  <div className="text-end">
                    <p className="font-bold text-gray-900 tabular-nums">{formatCurrency(tx.grand_total)}</p>
                    <Badge variant={tx.status === 'Paid' || tx.status === 'Consolidated' ? 'success' : 'warning'}>{tx.status}</Badge>
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-500 font-semibold border-b border-gray-100">
                  <tr>
                    <th className="px-5 py-3.5">Invoice ID</th>
                    <th className="px-5 py-3.5">Customer</th>
                    <th className="px-5 py-3.5">Table / Location</th>
                    <th className="px-5 py-3.5">Order Type</th>
                    <th className="px-5 py-3.5">Date &amp; Time</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Grand Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-medium text-gray-700">
                  {recentTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-gray-500">
                        No transactions recorded yet today.
                      </td>
                    </tr>
                  ) : (
                    recentTransactions.map((tx) => (
                      <tr key={tx.name} className="hover:bg-primary/10 transition-colors">
                        <td className="px-5 py-3.5 font-bold text-primary">{tx.name}</td>
                        <td className="px-5 py-3.5 text-gray-900 font-semibold">{tx.customer || 'Walk-in Customer'}</td>
                        <td className="px-5 py-3.5 text-gray-600">{tx.restaurant_table || 'Counter'}</td>
                        <td className="px-5 py-3.5">
                          <Badge
                            variant="outline"
                            className="border-primary/20 bg-primary/10 text-primary font-semibold"
                          >
                            {tx.order_type || 'Dine In'}
                          </Badge>
                        </td>
                        <td className="px-5 py-3.5 text-gray-500">{tx.posting_date} {shortTime(tx.posting_time)}</td>
                        <td className="px-5 py-3.5">
                          <Badge variant={tx.status === 'Paid' || tx.status === 'Consolidated' ? 'success' : 'warning'}>
                            {tx.status}
                          </Badge>
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-gray-900">
                          {formatCurrency(tx.grand_total)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ReportWidgets;
