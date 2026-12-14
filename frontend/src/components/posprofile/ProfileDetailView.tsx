import React from 'react';
import { ArrowLeft, Edit2, Plus, Printer, Save, Settings2, Shield, X } from 'lucide-react';
import { Badge, Button, Card, Input, SegmentedControl } from '@trevo/ui';
import { Switch } from '../ui/switch';
import { SearchableSelect } from '../common/SearchableSelect';
import { ReceiptSettingsSection } from '../../pages/Dashboard/ReceiptSettingsSection';
import { INVOICE_TIMINGS, type DetailTab, type PosProfileFlagKey, type PosProfileForm, type PosProfileOptions, type PosProfileRecord } from './profileTypes';

interface ProfileDetailViewProps {
  profile: PosProfileRecord;
  form: PosProfileForm;
  setProfileForm: React.Dispatch<React.SetStateAction<PosProfileForm>>;
  options: PosProfileOptions;
  isEditMode: boolean;
  onEditModeChange: (on: boolean) => void;
  saving: boolean;
  onSave: (e?: React.FormEvent) => void;
  tab: DetailTab;
  onTabChange: (tab: DetailTab) => void;
  onBack: () => void;
  getRowKey: (row: object) => string | number;
}

/** One billing counter: its details, print settings, staff and payment methods. */
export const ProfileDetailView: React.FC<ProfileDetailViewProps> = ({ profile, form, setProfileForm, options, isEditMode, onEditModeChange, saving, onSave, tab, onTabChange, onBack, getRowKey }) => (
  <div className="space-y-6">
    {/* Navigation & Action Header */}
    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-gray-200">
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onBack()}
          className="text-gray-700 hover:text-primary flex items-center gap-1.5 shadow-2xs"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </Button>
        <div className="h-5 w-px bg-gray-200" />
        <div>
          <h2 className="text-lg font-bold text-gray-900">Billing counter: {profile.name}</h2>
          <p className="text-xs text-gray-500">
            Company: {profile.company || 'Restaurant'} &bull; Branch: {profile.branch || 'Main Branch'}
          </p>
        </div>
      </div>
      {isEditMode ? (
        <Button
          type="button"
          onClick={() => onSave()}
          disabled={saving}
          className="w-24 h-9 bg-primary hover:bg-primary/90 text-white font-semibold flex items-center justify-center shadow-xs shrink-0 rounded-md"
        >
          <Save className="w-4 h-4 mr-1.5 shrink-0" />
          <span>Save</span>
        </Button>
      ) : (
        <Button
          type="button"
          onClick={() => onEditModeChange(true)}
          className="w-24 h-9 bg-primary hover:bg-primary/90 text-white font-semibold flex items-center justify-center shadow-xs shrink-0 rounded-md"
        >
          <Edit2 className="w-4 h-4 mr-1.5 shrink-0" />
          <span>Edit</span>
        </Button>
      )}
    </div>

    {/* Detail Tabs */}
    <SegmentedControl
      aria-label="Profile sections"
      className="max-w-full overflow-x-auto"
      itemClassName="gap-2 px-4 text-xs font-semibold"
      value={tab}
      onValueChange={(v) => onTabChange(v)}
      options={[
        { value: 'details', label: <><Settings2 className="w-4 h-4" /><span>Details</span></> },
        { value: 'print_settings', label: <><Printer className="w-4 h-4" /><span>Print Settings</span></> },
        { value: 'users_payments', label: <><Shield className="w-4 h-4" /><span>Staff & Payments</span></> },
      ]}
    />

    {/* Tab Contents */}
    <Card className="p-6 bg-white border border-gray-200 rounded-lg shadow-xs">
      <form onSubmit={onSave} className="space-y-6 text-sm">
        {/* DETAILS TAB */}
        {tab === 'details' && (
          <div className="space-y-6">
            <div>
              <h4 className="font-bold text-gray-700 text-xs uppercase tracking-wider mb-3 pb-2 border-b border-gray-100">
                General Settings
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <label htmlFor="profile_company" className="block font-semibold text-gray-700 mb-1.5">Company</label>
                  <SearchableSelect
                    id="profile_company"
                    disabled={!isEditMode}
                    value={form.company || ''}
                    onChange={(_, val) => setProfileForm(p => ({ ...p, company: val }))}
                    options={[
                      { value: '', label: 'Select Company' },
                      ...options.companies.map((c) => ({ value: c.name, label: c.name }))
                    ]}
                    placeholder="Select Company"
                  />
                </div>
                <div>
                  <label htmlFor="profile_warehouse" className="block font-semibold text-gray-700 mb-1.5">Warehouse</label>
                  <SearchableSelect
                    id="profile_warehouse"
                    disabled={!isEditMode}
                    value={form.warehouse || ''}
                    onChange={(_, val) => setProfileForm(p => ({ ...p, warehouse: val }))}
                    options={[
                      { value: '', label: 'Select Warehouse' },
                      ...options.warehouses.map((w) => ({ value: w.name, label: w.name }))
                    ]}
                    placeholder="Select Warehouse"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="profile_selling_price_list" className="block font-semibold text-gray-700 mb-1.5">Price List</label>
                  <Input
                    id="profile_selling_price_list"
                    disabled={!isEditMode}
                    value={form.selling_price_list || ''}
                    onChange={(e) => setProfileForm(p => ({ ...p, selling_price_list: e.target.value }))}
                    placeholder="Standard Selling"
                  />
                </div>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-gray-700 text-xs uppercase tracking-wider mb-3 pb-2 border-b border-gray-100">
                Create Sales Invoice
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3" role="radiogroup" aria-label="Create Sales Invoice">
                {INVOICE_TIMINGS.map((opt) => {
                  const selected = (form.custom_sales_invoice_timing || INVOICE_TIMINGS[0].value) === opt.value;
                  return (
                    <Button
                      type="button"
                      variant="plain"
                      size="auto"
                      key={opt.value}
                      role="radio"
                      aria-checked={selected}
                      disabled={!isEditMode}
                      onClick={() => setProfileForm((p) => ({ ...p, custom_sales_invoice_timing: opt.value }))}
                      className={`flex flex-col items-start justify-start rounded-xl border-2 p-4 text-start disabled:cursor-default disabled:opacity-100 ${
                        selected ? 'border-primary bg-primary-50' : 'border-gray-200 bg-white hover:border-gray-300'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-semibold text-gray-900">
                        <span className={`h-4 w-4 rounded-full border-2 ${selected ? 'border-primary bg-primary ring-2 ring-inset ring-white' : 'border-gray-300'}`} />
                        {opt.title}
                      </span>
                      <span className="mt-1 block text-xs text-gray-600">{opt.hint}</span>
                    </Button>
                  );
                })}
              </div>
            </div>

            <div>
              <h4 className="font-bold text-gray-700 text-xs uppercase tracking-wider mb-3 pb-2 border-b border-gray-100">
                Feature Toggles
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {([
                  { key: 'custom_enable_discount', label: 'Enable Item Discounts' },
                  { key: 'custom_enable_kot_reprint', label: 'Enable KOT Reprint' },
                  { key: 'custom_multiple_cashier_configuration', label: 'Enable Multiple Cashier Configuration' },
                  { key: 'custom_daily_pos_close', label: 'Require Daily POS Closing' },
                  { key: 'custom_edit_order_type', label: 'Enable Order Type Edit' },
                  { key: 'custom_reset_order_number_daily', label: 'Reset Order Number Daily' },
                ] satisfies Array<{ key: PosProfileFlagKey; label: string }>).map(({ key, label }) => (
                  <div key={key} className="flex items-center gap-2 p-3 rounded-lg border border-gray-100 bg-gray-50/50">
                    <Switch
                      id={key}
                      disabled={!isEditMode}
                      checked={!!form[key]}
                      onCheckedChange={(checked) => setProfileForm(p => ({ ...p, [key]: checked ? 1 : 0 }))}
                    />
                    <label htmlFor={key} className="font-medium text-gray-700 cursor-pointer text-xs">{label}</label>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="font-bold text-gray-700 text-xs uppercase tracking-wider mb-3 pb-2 border-b border-gray-100">
                Numeric Settings
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="profile_paid_limit" className="block font-semibold text-gray-700 mb-1.5">Show Limited Paid Invoices (Number)</label>
                  <Input
                    id="profile_paid_limit"
                    type="number"
                    disabled={!isEditMode}
                    value={form.paid_limit || ''}
                    onChange={(e) => setProfileForm(p => ({ ...p, paid_limit: e.target.value }))}
                    placeholder="e.g. 10"
                  />
                </div>
                <div>
                  <label htmlFor="profile_table_attention_time" className="block font-semibold text-gray-700 mb-1.5">Table Attention Time (minutes)</label>
                  <Input
                    id="profile_table_attention_time"
                    type="number"
                    disabled={!isEditMode}
                    value={form.table_attention_time || ''}
                    onChange={(e) => setProfileForm(p => ({ ...p, table_attention_time: e.target.value }))}
                    placeholder="e.g. 15"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PRINT SETTINGS TAB */}
        {tab === 'print_settings' && (
          <div className="space-y-6">
            <ReceiptSettingsSection
              disabled={!isEditMode}
              values={{
                print_format: form.print_format || '',
                custom_estimate_print_format: form.custom_estimate_print_format || '',
                custom_kot_print_format: form.custom_kot_print_format || '',
              }}
              onChange={(field, value) => setProfileForm((p) => ({ ...p, [field]: value }))}
            />
            <div>
              <h4 className="font-bold text-gray-700 text-xs uppercase tracking-wider mb-3 pb-2 border-b border-gray-100">
                Printer & QZ Configuration
              </h4>
              <div className="space-y-4">

                <div className="p-4 rounded-lg bg-gray-50 border border-gray-200 text-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gray-900 flex items-center gap-1.5">
                      <Printer className="w-4 h-4 text-primary" />
                      QZ Tray Hardware Printing & KOT Routing
                    </span>
                    <Badge variant="outline" className="border-primary/20 bg-primary/10 text-primary">
                      Direct Thermal Ready
                    </Badge>
                  </div>
                  <p className="text-gray-600">
                    Bill printer and KOT kitchen printer configuration are loaded automatically from billing counter settings and printer mappings.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* USERS & PAYMENTS TAB */}
        {tab === 'users_payments' && (
          <div className="space-y-6">
            {/* Staff who can use this counter */}
            <div>
              <h4 className="font-bold text-gray-700 text-xs uppercase tracking-wider mb-3 pb-2 border-b border-gray-100">
                Staff who can use this counter
              </h4>
              <div className="space-y-2 mb-3">
                {form.applicable_for_users.map((row, idx) => (
                  <div key={getRowKey(row)} className="flex gap-2 items-center">
                    <div className="flex-1">
                      <SearchableSelect
                        id={`user_${idx}`}
                        disabled={!isEditMode}
                        value={row.user || ''}
                        onChange={(_, val) => {
                          const newRows = [...(form.applicable_for_users || [])];
                          newRows[idx].user = val;
                          setProfileForm({...form, applicable_for_users: newRows});
                        }}
                        options={[
                          { value: '', label: 'Select staff' },
                          ...options.users.map((u) => ({ value: u.name, label: u.full_name || u.name }))
                        ]}
                        placeholder="Select staff"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-gray-600">
                      <Switch
                        disabled={!isEditMode}
                        checked={row.default === 1}
                        onCheckedChange={checked => {
                          const newRows = [...(form.applicable_for_users || [])];
                          newRows[idx].default = checked ? 1 : 0;
                          setProfileForm({...form, applicable_for_users: newRows});
                        }}
                      />
                      <span>Default</span>
                    </div>
                    {isEditMode && (
                      <Button type="button" variant="ghost" size="icon" aria-label="Remove row" className="-m-2 shrink-0 text-gray-400 hover:text-red-500" onClick={() => {
                        const newRows = form.applicable_for_users.filter((_, i) => i !== idx);
                        setProfileForm({...form, applicable_for_users: newRows});
                      }}>
                        <X className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              {isEditMode && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="text-primary border-primary/20 hover:bg-primary/5 text-xs flex items-center gap-1"
                  onClick={() => setProfileForm({...form, applicable_for_users: [...(form.applicable_for_users || []), {user:'', default:0}]})}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add staff</span>
                </Button>
              )}
            </div>

            {/* Mode of Payment */}
            <div>
              <h4 className="font-bold text-gray-700 text-xs uppercase tracking-wider mb-3 pb-2 border-b border-gray-100">
                Mode of Payment
              </h4>
              <div className="space-y-2 mb-3">
                {form.payments.map((row, idx) => (
                  <div key={getRowKey(row)} className="flex gap-2 items-center">
                    <div className="flex-1">
                      <SearchableSelect
                        id={`payment_${idx}`}
                        disabled={!isEditMode}
                        value={row.mode_of_payment || ''}
                        onChange={(_, val) => {
                          const newRows = [...(form.payments || [])];
                          newRows[idx].mode_of_payment = val;
                          setProfileForm({...form, payments: newRows});
                        }}
                        options={[
                          { value: '', label: 'Select Payment Mode' },
                          ...options.payments.map((p) => ({ value: p.name, label: p.name }))
                        ]}
                        placeholder="Select Payment Mode"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-gray-600">
                      <Switch
                        disabled={!isEditMode}
                        checked={row.default === 1}
                        onCheckedChange={checked => {
                          const newRows = [...(form.payments || [])];
                          newRows[idx].default = checked ? 1 : 0;
                          setProfileForm({...form, payments: newRows});
                        }}
                      />
                      <span>Default</span>
                    </div>
                    {isEditMode && (
                      <Button type="button" variant="ghost" size="icon" aria-label="Remove row" className="-m-2 shrink-0 text-gray-400 hover:text-red-500" onClick={() => {
                        const newRows = form.payments.filter((_, i) => i !== idx);
                        setProfileForm({...form, payments: newRows});
                      }}>
                        <X className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              {isEditMode && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="text-primary border-primary/20 hover:bg-primary/5 text-xs flex items-center gap-1"
                  onClick={() => setProfileForm({...form, payments: [...(form.payments || []), {mode_of_payment:'', default:0}]})}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Payment</span>
                </Button>
              )}
            </div>
          </div>
        )}
      </form>
    </Card>
  </div>
);
