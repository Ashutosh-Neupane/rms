import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Clock, Receipt, Save, Calculator, FileSpreadsheet } from 'lucide-react';
import { Button, Input, Switch, Select, SelectItem, Spinner, showToast } from '@trevo/ui';
import { useBranchContext } from '../../context/BranchContext';
import { AmountTable, ConsumablesTable, PercentageTable, SettingsSection } from '../../components/reportsettings/ReportSettingsParts';
import { defaultReportForm, loadReportSettings, reportFormChanged, saveReportSettings, type ReportForm, type ReportSettingsData } from '../../services/reportSettings';

export const ReportSettingsPage: React.FC = () => {
  const { activeBranchId, activeBranch, isMultiBranch } = useBranchContext();
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const reportSettingsData = useRef<ReportSettingsData | null>(null);
  const [form, setForm] = useState<ReportForm>(defaultReportForm);
  const set = <K extends keyof ReportForm>(key: K) => (value: ReportForm[K]) => setForm((prev) => ({ ...prev, [key]: value }));

  // Accordion state
  const [openSections, setOpenSections] = useState<{ [key: string]: boolean }>({
    businessHours: true,
    costConfig: true,
    expenses: true,
  });

  const toggleSection = (sectionKey: string) => {
    setOpenSections((prev) => ({ ...prev, [sectionKey]: !prev[sectionKey] }));
  };

  const branchToFetch = activeBranchId === 'all' ? activeBranch?.name : activeBranchId;

  const fetchReportSettings = useCallback(async (isCurrent: () => boolean = () => true) => {
    if (!branchToFetch) {
      if (isCurrent()) setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { doc, form: loaded } = await loadReportSettings(branchToFetch);
      if (!isCurrent()) return;
      reportSettingsData.current = doc;
      setForm(loaded);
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

  // Add Handlers for Repeatable Tables
  const newId = () => Date.now().toString();
  const addDirectFixed = () => set('directFixedExpenses')([...form.directFixedExpenses, { id: newId(), expense: 'New Direct Expense', amount: 0 }]);
  const addIndirectFixed = () => set('indirectFixedExpenses')([...form.indirectFixedExpenses, { id: newId(), expense: 'New Indirect Expense', amount: 0 }]);
  const addPercentageExpense = () => set('percentageExpenses')([...form.percentageExpenses, { id: newId(), expense: 'New Fee', percent: 1.0, percentage_type: 'Gross Sales' }]);
  const addEmployeeCost = () => set('employeeCosts')([...form.employeeCosts, { id: newId(), expense: 'New Employee Cost', amount: 0 }]);
  const addMonthlyExpense = () => set('monthlyFixedExpenses')([...form.monthlyFixedExpenses, { id: newId(), expense: 'New Monthly Expense', amount: 0 }]);
  const addConsumable = () => set('consumables')([...form.consumables, { id: newId(), material: 'New Consumable Item', cost_per_unit: 0 }]);

  const handleSave = async () => {
    if (!branchToFetch) {
      showToast.error('No branch selected');
      return;
    }
    if (!reportFormChanged(reportSettingsData.current, form)) {
      showToast.warning('No changes in document');
      return;
    }

    setSaving(true);
    try {
      await saveReportSettings(branchToFetch, reportSettingsData.current, form);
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
                <Switch checked={form.extendedHours} onCheckedChange={set('extendedHours')} aria-label="Extended hours" />
              </div>

              <div>
                <label htmlFor="hours-offset" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Hours Offset (hours)
                </label>
                <Input
                  id="hours-offset"
                  type="number"
                  value={form.hoursOffset}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('hoursOffset')(Number(e.target.value))}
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
                <Select id="buying-price-list" value={form.buyingPriceList} onValueChange={(val: string) => set('buyingPriceList')(val)}>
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
                  value={form.depreciation}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('depreciation')(Number(e.target.value))}
                />
              </div>

              <div>
                <label htmlFor="electricity-charges" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Electricity Charges (Rs / month)
                </label>
                <Input
                  id="electricity-charges"
                  type="number"
                  value={form.electricityCharges}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('electricityCharges')(Number(e.target.value))}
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
              rows={form.directFixedExpenses}
              onChange={set('directFixedExpenses')}
              onAdd={addDirectFixed}
            />
            <AmountTable
              title="Indirect Fixed Expenses"
              hint="Building leases, software subscriptions, insurance, and administrative fees."
              rows={form.indirectFixedExpenses}
              onChange={set('indirectFixedExpenses')}
              onAdd={addIndirectFixed}
            />
            <PercentageTable rows={form.percentageExpenses} onChange={set('percentageExpenses')} onAdd={addPercentageExpense} />
            <AmountTable
              title="Employee Costs"
              hint="Staff role monthly compensation and headcount count."
              rows={form.employeeCosts}
              onChange={set('employeeCosts')}
              onAdd={addEmployeeCost}
            />
            <AmountTable
              title="Monthly Fixed Expenses"
              hint="Recurring monthly telecom, maintenance, and sanitation overheads."
              rows={form.monthlyFixedExpenses}
              onChange={set('monthlyFixedExpenses')}
              onAdd={addMonthlyExpense}
            />
            <ConsumablesTable rows={form.consumables} onChange={set('consumables')} onAdd={addConsumable} />
          </SettingsSection>
        </div>
      </div>
    </div>
  );
};

export default ReportSettingsPage;
