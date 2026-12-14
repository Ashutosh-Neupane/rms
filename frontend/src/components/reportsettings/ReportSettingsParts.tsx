import React from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { Button, Card, Input, Select, SelectItem } from '@trevo/ui';

export interface FixedExpenseItem {
  id: string;
  expense: string;
  amount: number;
}

export interface PercentageExpenseItem {
  id: string;
  expense: string;
  percent: number;
  percentage_type: string;
}

export interface ConsumableItem {
  id: string;
  material: string;
  cost_per_unit: number;
}

/** One collapsible card of the settings page. */
export const SettingsSection: React.FC<{
  title: string;
  hint: string;
  icon: React.ReactNode;
  iconClass: string;
  open: boolean;
  onToggle: () => void;
  bodyClass?: string;
  children: React.ReactNode;
}> = ({ title, hint, icon, iconClass, open, onToggle, bodyClass = 'space-y-6', children }) => (
  <Card className="rounded-xl border border-gray-200 bg-white overflow-hidden shadow-xs">
    <Button
      type="button"
      variant="plain"
      size="auto"
      aria-expanded={open}
      onClick={onToggle}
      className="min-h-11 w-full justify-between rounded-none border-b border-gray-100 bg-white px-6 py-4 hover:bg-gray-50/80"
    >
      <div className="flex items-center gap-3">
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${iconClass}`}>{icon}</div>
        <div>
          <h2 className="text-lg font-bold text-gray-900">{title}</h2>
          <p className="text-xs text-gray-500">{hint}</p>
        </div>
      </div>
      {open ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
    </Button>
    {open && <div className={`p-6 bg-white ${bodyClass}`}>{children}</div>}
  </Card>
);

interface ExpenseTableProps<T extends { id: string }> {
  title: string;
  hint: string;
  rows: T[];
  onChange: (rows: T[]) => void;
  onAdd: () => void;
  /** Column headings and the cell of each row; `update` changes one field of that row. */
  columns: { heading: string; cell: (row: T, update: (patch: Partial<T>) => void) => React.ReactNode }[];
  first?: boolean;
}

/** An editable list of rows with an "Add Row" button and a delete button on every row. */
export function ExpenseTable<T extends { id: string }>({ title, hint, rows, onChange, onAdd, columns, first }: ExpenseTableProps<T>) {
  return (
    <div className={first ? 'space-y-3' : 'space-y-3 pt-4 border-t border-gray-100'}>
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-gray-900">{title}</h3>
          <p className="text-xs text-gray-500">{hint}</p>
        </div>
        <Button size="sm" onClick={onAdd} className="bg-primary text-white hover:bg-primary/90">
          <Plus className="w-4 h-4 mr-1" /> Add Row
        </Button>
      </div>

      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <table className="w-full text-left text-sm text-gray-600">
          <thead className="bg-gray-50 text-gray-700 font-medium border-b border-gray-200">
            <tr>
              {columns.map((c) => (
                <th key={c.heading} className="p-3.5">{c.heading}</th>
              ))}
              <th className="p-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-gray-50/50">
                {columns.map((c) => (
                  <td key={c.heading} className="p-3.5">
                    {c.cell(row, (patch) => onChange(rows.map((item) => (item.id === row.id ? { ...item, ...patch } : item))))}
                  </td>
                ))}
                <td className="p-3.5 text-right">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Delete row"
                    onClick={() => onChange(rows.filter((item) => item.id !== row.id))}
                    className="-m-2 text-red-500 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type Patch<T> = (patch: Partial<T>) => void;

const textCell = <T extends { id: string }>(field: keyof T & string) =>
  (row: T, update: Patch<T>) => (
    <Input value={String(row[field] ?? '')} onChange={(e: React.ChangeEvent<HTMLInputElement>) => update({ [field]: e.target.value } as Partial<T>)} />
  );

const numberCell = <T extends { id: string }>(field: keyof T & string, step?: string) =>
  (row: T, update: Patch<T>) => (
    <Input
      type="number"
      step={step}
      value={Number(row[field] ?? 0)}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) => update({ [field]: Number(e.target.value) } as Partial<T>)}
    />
  );

/** Expense + amount tables (direct, indirect, staff, monthly). */
export const AmountTable: React.FC<{
  title: string; hint: string; rows: FixedExpenseItem[]; onChange: (rows: FixedExpenseItem[]) => void; onAdd: () => void; first?: boolean;
}> = (props) => (
  <ExpenseTable<FixedExpenseItem>
    {...props}
    columns={[
      { heading: 'Expense', cell: textCell<FixedExpenseItem>('expense') },
      { heading: 'Amount (Rs)', cell: numberCell<FixedExpenseItem>('amount') },
    ]}
  />
);

export const PercentageTable: React.FC<{
  rows: PercentageExpenseItem[]; onChange: (rows: PercentageExpenseItem[]) => void; onAdd: () => void;
}> = ({ rows, onChange, onAdd }) => (
  <ExpenseTable<PercentageExpenseItem>
    title="Percentage Expenses"
    hint="Payment processor rates, delivery aggregator cuts, and royalties."
    rows={rows}
    onChange={onChange}
    onAdd={onAdd}
    columns={[
      { heading: 'Expense', cell: textCell<PercentageExpenseItem>('expense') },
      { heading: 'Percentage (%)', cell: numberCell<PercentageExpenseItem>('percent', '0.1') },
      {
        heading: 'Percentage Type',
        cell: (row, update) => (
          <Select value={row.percentage_type} onValueChange={(val: string) => update({ percentage_type: val })}>
            <SelectItem value="Gross Sales">Gross Sales</SelectItem>
            <SelectItem value="Net Sales">Net Sales</SelectItem>
            <SelectItem value="Online Orders">Online Orders</SelectItem>
          </Select>
        ),
      },
    ]}
  />
);

export const ConsumablesTable: React.FC<{
  rows: ConsumableItem[]; onChange: (rows: ConsumableItem[]) => void; onAdd: () => void;
}> = ({ rows, onChange, onAdd }) => (
  <ExpenseTable<ConsumableItem>
    title="Consumables Budget"
    hint="Thermal paper rolls, take-away packaging, and disposable supplies."
    rows={rows}
    onChange={onChange}
    onAdd={onAdd}
    columns={[
      { heading: 'Material', cell: textCell<ConsumableItem>('material') },
      { heading: 'Cost Per Unit (Rs)', cell: numberCell<ConsumableItem>('cost_per_unit') },
    ]}
  />
);
