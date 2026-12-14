import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Clock,
  Receipt,
  Save,
  Calculator,
  FileSpreadsheet
} from 'lucide-react';
import { Button, Input, Switch, Select, SelectItem, Spinner, showToast } from '@trevo/ui';
import { AmountTable, ConsumablesTable, PercentageTable, SettingsSection, type ConsumableItem, type FixedExpenseItem, type PercentageExpenseItem } from '../../components/reportsettings/ReportSettingsParts';
import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { useBranchContext } from '../../context/BranchContext';

interface EmployeeCostItem {
  id: string;
  expense: string;
  amount: number;
}

interface MonthlyExpenseItem {
  id: string;
  expense: string;
  amount: number;
}

type NumericValue = number | string;

interface FixedExpenseRecord {
  name?: string;
  expense?: string;
  amount?: NumericValue;
}

interface PercentageExpenseRecord {
  name?: string;
  expense?: string;
  percent?: NumericValue;
  percentage_type?: string;
}

interface ConsumableRecord {
  name?: string;
  material?: string;
  cost_per_unit?: NumericValue;
}

interface ReportSettingsData {
  name?: string;
  branch?: string;
  modified?: string;
  creation?: string;
  extended_hours?: boolean;
  hours?: number;
  buying_price_list?: string;
  depreciation?: NumericValue;
  electricity_charges?: NumericValue;
  direct_fixed_expenses?: FixedExpenseRecord[];
  indirect_fixed_expenses?: FixedExpenseRecord[];
  percentage_expenses?: PercentageExpenseRecord[];
  employee_costs?: FixedExpenseRecord[];
  monthly_fixed_expenses?: FixedExpenseRecord[];
  consumables?: ConsumableRecord[];
}

interface ReportSettingsChildDoc {
  name?: string;
  doctype: string;
  expense?: string;
  amount?: number;
  percent?: number;
  percentage_type?: string;
  material?: string;
  cost_per_unit?: number;
}

interface ReportSettingsSaveDoc extends ReportSettingsData {
  doctype: 'Trevo Report Settings';
  direct_fixed_expenses: ReportSettingsChildDoc[];
  indirect_fixed_expenses: ReportSettingsChildDoc[];
  percentage_expenses: ReportSettingsChildDoc[];
  employee_costs: ReportSettingsChildDoc[];
  monthly_fixed_expenses: ReportSettingsChildDoc[];
  consumables: ReportSettingsChildDoc[];
}

const parseNumber = (value: NumericValue | undefined): number => {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
};

const parseFormNumber = (value: number | string): number => {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const ReportSettingsPage: React.FC = () => {
  const { activeBranchId, activeBranch, isMultiBranch } = useBranchContext();
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const reportSettingsData = useRef<ReportSettingsData | null>(null);

  // Accordion state
  const [openSections, setOpenSections] = useState<{ [key: string]: boolean }>({
    businessHours: true,
    costConfig: true,
    expenses: true,
  });

  const toggleSection = (sectionKey: string) => {
    setOpenSections((prev) => ({ ...prev, [sectionKey]: !prev[sectionKey] }));
  };

  // Section 1: Business Hours
  const [extendedHours, setExtendedHours] = useState<boolean>(false);
  const [hoursOffset, setHoursOffset] = useState<number>(4);

  // Section 2: Cost Configuration
  const [buyingPriceList, setBuyingPriceList] = useState<string>('Standard Buying');
  const [depreciation, setDepreciation] = useState<number>(5.0);
  const [electricityCharges, setElectricityCharges] = useState<number>(1200.0);

  // Section 3: Expenses Repeatable Tables State
  const [directFixedExpenses, setDirectFixedExpenses] = useState<FixedExpenseItem[]>([]);
  const [indirectFixedExpenses, setIndirectFixedExpenses] = useState<FixedExpenseItem[]>([]);
  const [percentageExpenses, setPercentageExpenses] = useState<PercentageExpenseItem[]>([]);
  const [employeeCosts, setEmployeeCosts] = useState<EmployeeCostItem[]>([]);
  const [monthlyFixedExpenses, setMonthlyFixedExpenses] = useState<MonthlyExpenseItem[]>([]);
  const [consumables, setConsumables] = useState<ConsumableItem[]>([]);

  const branchToFetch = activeBranchId === 'all' ? activeBranch?.name : activeBranchId;

  const fetchReportSettings = useCallback(async (isCurrent: () => boolean = () => true) => {
    if (!branchToFetch) {
      if (isCurrent()) setLoading(false);
      return;
    }

    setLoading(true);
    try {
      // Fetch Trevo Report Settings for this branch
      const settingsList = await call<FrappeResponse<ReportSettingsData[]>>('frappe.client.get_list', {
        doctype: 'Trevo Report Settings',
        filters: [['branch', '=', branchToFetch]],
        fields: ['name'],
        limit: 1,
      });
      if (!isCurrent()) return;
      const list = settingsList.message || [];

      if (list && list.length > 0) {
        // Fetch the full doc
        const settingsRes = await call<FrappeResponse<ReportSettingsData>>('frappe.client.get', {
          doctype: 'Trevo Report Settings',
          name: list[0].name,
        });
        if (!isCurrent()) return;
        const settings = settingsRes.message;
        reportSettingsData.current = settings;

        // Populate form from fetched data
        setExtendedHours(settings.extended_hours || false);
        setHoursOffset(settings.hours || 4);
        setBuyingPriceList(settings.buying_price_list || 'Standard Buying');
        setDepreciation(parseNumber(settings.depreciation) || 5.0);
        setElectricityCharges(parseNumber(settings.electricity_charges) || 1200.0);

        // Map child tables to form state
        setDirectFixedExpenses(
          (settings.direct_fixed_expenses || []).map((item, idx) => ({
            id: item.name || `df-${idx}`,
            expense: item.expense || '',
            amount: parseNumber(item.amount),
          }))
        );
        setIndirectFixedExpenses(
          (settings.indirect_fixed_expenses || []).map((item, idx) => ({
            id: item.name || `if-${idx}`,
            expense: item.expense || '',
            amount: parseNumber(item.amount),
          }))
        );
        setPercentageExpenses(
          (settings.percentage_expenses || []).map((item, idx) => ({
            id: item.name || `pe-${idx}`,
            expense: item.expense || '',
            percent: parseNumber(item.percent),
            percentage_type: item.percentage_type || 'Gross Sales',
          }))
        );
        setEmployeeCosts(
          (settings.employee_costs || []).map((item, idx) => ({
            id: item.name || `ec-${idx}`,
            expense: item.expense || '',
            amount: parseNumber(item.amount),
          }))
        );
        setMonthlyFixedExpenses(
          (settings.monthly_fixed_expenses || []).map((item, idx) => ({
            id: item.name || `mf-${idx}`,
            expense: item.expense || '',
            amount: parseNumber(item.amount),
          }))
        );
        setConsumables(
          (settings.consumables || []).map((item, idx) => ({
            id: item.name || `c-${idx}`,
            material: item.material || '',
            cost_per_unit: parseNumber(item.cost_per_unit),
          }))
        );
      } else {
        // No existing doc, start with defaults
        reportSettingsData.current = null;
        setExtendedHours(false);
        setHoursOffset(4);
        setBuyingPriceList('Standard Buying');
        setDepreciation(5.0);
        setElectricityCharges(1200.0);
        setDirectFixedExpenses([]);
        setIndirectFixedExpenses([]);
        setPercentageExpenses([]);
        setEmployeeCosts([]);
        setMonthlyFixedExpenses([]);
        setConsumables([]);
      }
    } catch (err) {
      if (isCurrent()) {
        console.error('Failed to fetch report settings:', err);
        showToast.error('Failed to load report settings');
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [branchToFetch]);

  useEffect(() => {
    let active = true;
    void fetchReportSettings(() => active);
    return () => {
      active = false;
    };
  }, [fetchReportSettings]);

  // Add / Remove Handlers for Repeatable Tables
  const addDirectFixed = () => {
    setDirectFixedExpenses([
      ...directFixedExpenses,
      { id: Date.now().toString(), expense: 'New Direct Expense', amount: 0 },
    ]);
  };

  const addIndirectFixed = () => {
    setIndirectFixedExpenses([
      ...indirectFixedExpenses,
      { id: Date.now().toString(), expense: 'New Indirect Expense', amount: 0 },
    ]);
  };

  const addPercentageExpense = () => {
    setPercentageExpenses([
      ...percentageExpenses,
      { id: Date.now().toString(), expense: 'New Fee', percent: 1.0, percentage_type: 'Gross Sales' },
    ]);
  };

  const addEmployeeCost = () => {
    setEmployeeCosts([
      ...employeeCosts,
      { id: Date.now().toString(), expense: 'New Employee Cost', amount: 0 },
    ]);
  };

  const addMonthlyExpense = () => {
    setMonthlyFixedExpenses([
      ...monthlyFixedExpenses,
      { id: Date.now().toString(), expense: 'New Monthly Expense', amount: 0 },
    ]);
  };

  const addConsumable = () => {
    setConsumables([
      ...consumables,
      { id: Date.now().toString(), material: 'New Consumable Item', cost_per_unit: 0 },
    ]);
  };

  const handleSave = async () => {
    if (!branchToFetch) {
      showToast.error('No branch selected');
      return;
    }

    const settingsData = reportSettingsData.current;
    if (settingsData) {
      const original = {
        extended_hours: settingsData.extended_hours ? 1 : 0,
        hours: settingsData.hours || 4,
        buying_price_list: settingsData.buying_price_list || 'Standard Buying',
        depreciation: parseNumber(settingsData.depreciation),
        electricity_charges: parseNumber(settingsData.electricity_charges),
        direct_fixed_expenses: (settingsData.direct_fixed_expenses || []).map((item) => ({
          expense: (item.expense || '').trim(),
          amount: parseNumber(item.amount),
        })),
        indirect_fixed_expenses: (settingsData.indirect_fixed_expenses || []).map((item) => ({
          expense: (item.expense || '').trim(),
          amount: parseNumber(item.amount),
        })),
        percentage_expenses: (settingsData.percentage_expenses || []).map((item) => ({
          expense: (item.expense || '').trim(),
          percent: parseNumber(item.percent),
          percentage_type: item.percentage_type || 'Gross Sales',
        })),
        employee_costs: (settingsData.employee_costs || []).map((item) => ({
          expense: (item.expense || '').trim(),
          amount: parseNumber(item.amount),
        })),
        monthly_fixed_expenses: (settingsData.monthly_fixed_expenses || []).map((item) => ({
          expense: (item.expense || '').trim(),
          amount: parseNumber(item.amount),
        })),
        consumables: (settingsData.consumables || []).map((item) => ({
          material: (item.material || '').trim(),
          cost_per_unit: parseNumber(item.cost_per_unit),
        })),
      };

      const current = {
        extended_hours: extendedHours ? 1 : 0,
        hours: hoursOffset,
        buying_price_list: buyingPriceList,
        depreciation: parseFormNumber(depreciation),
        electricity_charges: parseFormNumber(electricityCharges),
        direct_fixed_expenses: directFixedExpenses.map((item) => ({
          expense: (item.expense || '').trim(),
          amount: parseFormNumber(item.amount),
        })),
        indirect_fixed_expenses: indirectFixedExpenses.map((item) => ({
          expense: (item.expense || '').trim(),
          amount: parseFormNumber(item.amount),
        })),
        percentage_expenses: percentageExpenses.map((item) => ({
          expense: (item.expense || '').trim(),
          percent: parseFormNumber(item.percent),
          percentage_type: item.percentage_type || 'Gross Sales',
        })),
        employee_costs: employeeCosts.map((item) => ({
          expense: (item.expense || '').trim(),
          amount: parseFormNumber(item.amount),
        })),
        monthly_fixed_expenses: monthlyFixedExpenses.map((item) => ({
          expense: (item.expense || '').trim(),
          amount: parseFormNumber(item.amount),
        })),
        consumables: consumables.map((item) => ({
          material: (item.material || '').trim(),
          cost_per_unit: parseFormNumber(item.cost_per_unit),
        })),
      };

      if (JSON.stringify(original) === JSON.stringify(current)) {
        showToast.warning('No changes in document');
        return;
      }
    }

    setSaving(true);
    try {
      const docToSave: ReportSettingsSaveDoc = {
        // Spread the originally-fetched doc first so standard Frappe metadata
        // (owner, creation, modified, docstatus, idx, etc.) round-trips correctly —
        // frappe.client.save's set-once/optimistic-lock checks reject a payload
        // missing any of these, and whitelisting them one at a time chases each
        // check in turn instead of fixing the actual problem.
        ...(settingsData || {}),
        doctype: 'Trevo Report Settings',
        branch: branchToFetch,
        extended_hours: extendedHours,
        hours: hoursOffset,
        buying_price_list: buyingPriceList,
        depreciation: depreciation,
        electricity_charges: electricityCharges,
        direct_fixed_expenses: directFixedExpenses.map((item) => ({
          name: item.id.startsWith('df-') ? undefined : item.id,
          doctype: 'Trevo Fixed Expenses',
          expense: item.expense,
          amount: item.amount,
        })),
        indirect_fixed_expenses: indirectFixedExpenses.map((item) => ({
          name: item.id.startsWith('if-') ? undefined : item.id,
          doctype: 'Trevo Fixed Expenses',
          expense: item.expense,
          amount: item.amount,
        })),
        percentage_expenses: percentageExpenses.map((item) => ({
          name: item.id.startsWith('pe-') ? undefined : item.id,
          doctype: 'Trevo Variable Expenses',
          expense: item.expense,
          percent: item.percent,
          percentage_type: item.percentage_type,
        })),
        employee_costs: employeeCosts.map((item) => ({
          name: item.id.startsWith('ec-') ? undefined : item.id,
          doctype: 'Trevo Fixed Expenses',
          expense: item.expense,
          amount: item.amount,
        })),
        monthly_fixed_expenses: monthlyFixedExpenses.map((item) => ({
          name: item.id.startsWith('mf-') ? undefined : item.id,
          doctype: 'Trevo Fixed Expenses',
          expense: item.expense,
          amount: item.amount,
        })),
        consumables: consumables.map((item) => ({
          name: item.id.startsWith('c-') ? undefined : item.id,
          doctype: 'Trevo Materials',
          material: item.material,
          cost_per_unit: item.cost_per_unit,
        })),
      };

      if (settingsData) {
        // Update existing doc
        docToSave.name = settingsData.name;
        docToSave.modified = settingsData.modified;
        docToSave.creation = settingsData.creation;
        await call('frappe.client.save', { doc: docToSave });
      } else {
        // Insert new doc
        await call('frappe.client.insert', { doc: docToSave });
      }

      showToast.success('Report settings saved successfully');
      await fetchReportSettings();
    } catch (err: unknown) {
      showToast.error(err instanceof Error ? err.message : 'Failed to save report settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center bg-white rounded-lg border border-gray-200">
        <Spinner className="w-8 h-8 text-primary" />
      </div>
    );
  }

  const branchLabel = !isMultiBranch ? 'your restaurant' : activeBranchId === 'all' ? 'All Branches' : (activeBranch?.name || 'Selected Branch');

  return (
    <div className="min-h-screen bg-gray-50/50 p-6 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-gray-200 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-semibold shrink-0">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Daily P&L Settings</h1>
              <p className="text-sm text-gray-500">Configure financial parameters, overhead cost basis, and operational shifts for <span className="font-semibold text-primary">{branchLabel}</span></p>
            </div>
          </div>
          <Button
            onClick={handleSave}
            disabled={saving}
            className="bg-primary hover:bg-primary/90 text-white flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            Save
          </Button>
        </div>

        {/* Expandable Accordion Cards Container */}
        <div className="space-y-6">
          <SettingsSection
            title="1. Business Hours & Shift Cutoffs"
            hint="Extended operating hours and reporting cut-off time offsets."
            icon={<Clock className="w-5 h-5" />}
            iconClass="bg-purple-50 text-primary"
            open={!!openSections.businessHours}
            onToggle={() => toggleSection('businessHours')}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                <div>
                  <span className="text-sm font-semibold text-gray-900 block">Extended Hours</span>
                  <span className="text-xs text-gray-500">Enable shift calculation beyond midnight (00:00).</span>
                </div>
                <Switch checked={extendedHours} onCheckedChange={setExtendedHours} aria-label="Extended hours" />
              </div>

              <div>
                <label htmlFor="hours-offset" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Hours Offset (hours)
                </label>
                <Input
                  id="hours-offset"
                  type="number"
                  value={hoursOffset}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setHoursOffset(Number(e.target.value))}
                  placeholder="e.g. 4 for 4:00 AM cutoff"
                />
                <span className="text-xs text-gray-500 mt-1 block">
                  Sales before this offset hour will be attributed to the previous business date.
                </span>
              </div>
            </div>
          </SettingsSection>

          <SettingsSection
            title="2. Cost Configuration"
            hint="Buying price lists, asset depreciation rates, and utility overhead allocations."
            icon={<Calculator className="w-5 h-5" />}
            iconClass="bg-blue-50 text-blue-600"
            open={!!openSections.costConfig}
            onToggle={() => toggleSection('costConfig')}
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label htmlFor="buying-price-list" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Buying Price List
                </label>
                <Select id="buying-price-list" value={buyingPriceList} onValueChange={(val: string) => setBuyingPriceList(val)}>
                  <SelectItem value="Standard Buying">Standard Buying</SelectItem>
                  <SelectItem value="Wholesale Price List">Wholesale Price List</SelectItem>
                  <SelectItem value="Vendor Cost Basis">Vendor Cost Basis</SelectItem>
                </Select>
              </div>

              <div>
                <label htmlFor="depreciation-rate" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Depreciation Rate (%)
                </label>
                <Input
                  id="depreciation-rate"
                  type="number"
                  step="0.1"
                  value={depreciation}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDepreciation(Number(e.target.value))}
                />
              </div>

              <div>
                <label htmlFor="electricity-charges" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Electricity Charges (Rs / month)
                </label>
                <Input
                  id="electricity-charges"
                  type="number"
                  value={electricityCharges}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setElectricityCharges(Number(e.target.value))}
                />
              </div>
            </div>
          </SettingsSection>

          <SettingsSection
            title="3. Expenses Tables"
            hint="Manage direct, indirect, percentage, headcount, and consumable recurring cost tables."
            icon={<Receipt className="w-5 h-5" />}
            iconClass="bg-emerald-50 text-emerald-600"
            open={!!openSections.expenses}
            onToggle={() => toggleSection('expenses')}
            bodyClass="space-y-8"
          >
            <AmountTable
              first
              title="Direct Fixed Expenses"
              hint="Kitchen gas, raw material logistics, and direct production costs."
              rows={directFixedExpenses}
              onChange={setDirectFixedExpenses}
              onAdd={addDirectFixed}
            />
            <AmountTable
              title="Indirect Fixed Expenses"
              hint="Building leases, software subscriptions, insurance, and administrative fees."
              rows={indirectFixedExpenses}
              onChange={setIndirectFixedExpenses}
              onAdd={addIndirectFixed}
            />
            <PercentageTable rows={percentageExpenses} onChange={setPercentageExpenses} onAdd={addPercentageExpense} />
            <AmountTable
              title="Employee Costs"
              hint="Staff role monthly compensation and headcount count."
              rows={employeeCosts}
              onChange={setEmployeeCosts}
              onAdd={addEmployeeCost}
            />
            <AmountTable
              title="Monthly Fixed Expenses"
              hint="Recurring monthly telecom, maintenance, and sanitation overheads."
              rows={monthlyFixedExpenses}
              onChange={setMonthlyFixedExpenses}
              onAdd={addMonthlyExpense}
            />
            <ConsumablesTable rows={consumables} onChange={setConsumables} onAdd={addConsumable} />
          </SettingsSection>
        </div>
      </div>
    </div>
  );
};

export default ReportSettingsPage;
