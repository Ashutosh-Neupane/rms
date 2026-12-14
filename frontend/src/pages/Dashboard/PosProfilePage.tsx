import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { Printer, Shield, Settings2, Plus, X, ArrowLeft, Edit2, Eye, Layers, Save } from 'lucide-react';
import { Card, Button, Badge, Input, SegmentedControl, showToast, PageHeader, EmptyState, SkeletonRows } from '@trevo/ui';
import { Switch } from '../../components/ui/switch';
import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import SideDrawer from '../../components/layout/SideDrawer';
import { SearchableSelect } from '../../components/common/SearchableSelect';
import { useStableRowKey } from '../../hooks/useStableRowKey';
import { ReceiptSettingsSection } from './ReceiptSettingsSection';

interface PosProfileRecord {
  name: string;
  branch?: string;
  company?: string;
  warehouse?: string;
  selling_price_list?: string;
  print_format?: string;
  custom_estimate_print_format?: string;
  custom_kot_print_format?: string;
  custom_enable_discount?: number;
  custom_multiple_cashier_configuration?: number;
  custom_enable_kot_reprint?: number;
  custom_daily_pos_close?: number;
  custom_edit_order_type?: number;
  paid_limit?: number;
  table_attention_time?: number;
  custom_reset_order_number_daily?: number;
  custom_sales_invoice_timing?: string;
  disabled?: number;
  applicable_for_users?: ApplicableUser[];
  payments?: PaymentMode[];
}

interface PaymentMode {
  mode_of_payment?: string;
  default?: number;
}

interface ApplicableUser {
  name?: string;
  user?: string;
  default?: number;
}

interface PosProfileForm {
  company: string;
  warehouse: string;
  selling_price_list: string;
  print_format: string;
  custom_estimate_print_format: string;
  custom_kot_print_format: string;
  custom_enable_discount: number;
  custom_enable_kot_reprint: number;
  custom_multiple_cashier_configuration: number;
  custom_daily_pos_close: number;
  custom_edit_order_type: number;
  paid_limit: number | string;
  table_attention_time: number | string;
  custom_reset_order_number_daily: number;
  custom_sales_invoice_timing: string;
  applicable_for_users: ApplicableUser[];
  payments: PaymentMode[];
}

interface NamedOption {
  name: string;
}

interface UserOption extends NamedOption {
  full_name?: string;
}

interface CompanyDetails extends NamedOption {
  default_currency?: string;
  default_cost_center?: string;
}

interface PosProfileOptions {
  companies: NamedOption[];
  warehouses: NamedOption[];
  users: UserOption[];
  payments: NamedOption[];
}

type DetailTab = 'details' | 'print_settings' | 'users_payments';
type PosProfileFlagKey =
  | 'custom_enable_discount'
  | 'custom_enable_kot_reprint'
  | 'custom_multiple_cashier_configuration'
  | 'custom_daily_pos_close'
  | 'custom_edit_order_type'
  | 'custom_reset_order_number_daily';

/** POS Profile.custom_sales_invoice_timing — see trevo/trevo/api/trevo_invoicing.py */
const INVOICE_TIMINGS = [
  {
    value: 'Right after payment',
    title: 'Right after payment',
    hint: 'Each paid bill becomes a Sales Invoice within seconds. Accounts, stock and IRD sync stay live. Best for VAT-registered restaurants.',
  },
  {
    value: 'At day close',
    title: 'At day close',
    hint: 'Bills are merged into Sales Invoices when the cashier closes the till.',
  },
];

const createEmptyProfileForm = (): PosProfileForm => ({
  company: '',
  warehouse: '',
  selling_price_list: '',
  print_format: '',
  custom_estimate_print_format: '',
  custom_kot_print_format: '',
  custom_enable_discount: 0,
  custom_enable_kot_reprint: 0,
  custom_multiple_cashier_configuration: 0,
  custom_daily_pos_close: 0,
  custom_edit_order_type: 0,
  paid_limit: '',
  table_attention_time: '',
  custom_reset_order_number_daily: 0,
  custom_sales_invoice_timing: INVOICE_TIMINGS[0].value,
  applicable_for_users: [],
  payments: [],
});

export const PosProfilePage: React.FC = () => {
  const { activeBranchId, branches = [], isMultiBranch } = useBranchContext();
  const getRowKey = useStableRowKey();
  const [profiles, setProfiles] = useState<PosProfileRecord[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<PosProfileRecord | null>(null);
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [activeDetailTab, setActiveDetailTab] = useState<DetailTab>('details');

  // Form state for selected profile editing
  const [profileForm, setProfileForm] = useState<PosProfileForm>(createEmptyProfileForm);
  // A holder created once (not rebuilt on every render); it is read and replaced like a ref.
  const [originalProfileForm] = useState(() => ({ current: createEmptyProfileForm() }));
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    name: '', company: '', warehouse: '', branch: activeBranchId === 'all' ? '' : activeBranchId, custom_kot_naming_series: '',
    selling_price_list: '', print_format: '',
    applicable_for_users: [{ user: '', default: 0 }], payments: [{ mode_of_payment: '', default: 0 }]
  });
  const [options, setOptions] = useState<PosProfileOptions>({
    companies: [],
    warehouses: [],
    users: [],
    payments: [],
  });

  useEffect(() => {
    setAddForm(prev => ({
      ...prev,
      branch: activeBranchId === 'all' ? '' : activeBranchId
    }));
  }, [activeBranchId]);

  const openAddDrawer = () => {
    setAddForm({
      name: '',
      company: options.companies[0]?.name || '',
      warehouse: options.warehouses[0]?.name || '',
      branch: activeBranchId === 'all' ? '' : activeBranchId,
      custom_kot_naming_series: '',
      selling_price_list: '',
      print_format: '',
      applicable_for_users: [{ user: '', default: 0 }],
      payments: [{ mode_of_payment: '', default: 0 }]
    });
    setIsAddDrawerOpen(true);
  };

  const fetchOptions = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const [companies, warehouses, users, payments] = await Promise.all([
        call<FrappeResponse<NamedOption[]>>('frappe.client.get_list', { doctype: 'Company', fields: ['name'] }),
        call<FrappeResponse<NamedOption[]>>('frappe.client.get_list', { doctype: 'Warehouse', fields: ['name'] }),
        call<FrappeResponse<UserOption[]>>('frappe.client.get_list', { doctype: 'User', filters: [['name', 'not in', ['Administrator', 'Guest']]], fields: ['name', 'full_name'] }),
        call<FrappeResponse<NamedOption[]>>('frappe.client.get_list', { doctype: 'Mode of Payment', fields: ['name'] }),
      ]);
      if (isCurrent()) {
        setOptions({
          companies: companies.message,
          warehouses: warehouses.message,
          users: users.message,
          payments: payments.message,
        });
      }
    } catch (e) {
      console.error('Failed to load options', e);
    }
  }, []);

  const handleAddProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let defaultCurrency = '';
      let defaultCostCenter = '';
      if (addForm.company) {
        try {
          const compDoc = await call<FrappeResponse<CompanyDetails>>('frappe.client.get', {
            doctype: 'Company',
            name: addForm.company
          });
          const comp = compDoc.message;
          defaultCurrency = comp.default_currency || '';
          defaultCostCenter = comp.default_cost_center || '';
        } catch (e) {
          console.error("Failed to fetch company details", e);
        }

        if (!defaultCostCenter) {
          try {
            const ccList = await call<FrappeResponse<NamedOption[]>>('frappe.client.get_list', {
              doctype: 'Cost Center',
              filters: [['company', '=', addForm.company], ['is_group', '=', 0]],
              fields: ['name'],
              limit: 1
            });
            const records = ccList.message;
            if (records.length > 0) {
              defaultCostCenter = records[0].name;
            }
          } catch (e) {
            console.error("Failed to fetch cost center list", e);
          }
        }
      }

      await call('frappe.client.insert', {
        doc: {
          doctype: 'POS Profile',
          name: addForm.name,
          pos_profile_name: addForm.name,
          company: addForm.company,
          warehouse: addForm.warehouse,
          branch: addForm.branch || undefined,
          selling_price_list: addForm.selling_price_list || 'Standard Selling',
          currency: defaultCurrency || undefined,
          cost_center: defaultCostCenter || undefined,
          print_format: addForm.print_format || undefined,
          custom_kot_naming_series: addForm.custom_kot_naming_series || undefined,
          applicable_for_users: addForm.applicable_for_users.filter(u => u.user).map(u => ({ user: u.user, default: u.default })),
          payments: addForm.payments.filter(p => p.mode_of_payment).map(p => ({ mode_of_payment: p.mode_of_payment, default: p.default }))
        }
      });
      showToast.success('Billing counter created successfully');
      setIsAddDrawerOpen(false);
      fetchProfiles();
    } catch (err: unknown) {
      showToast.error(err instanceof Error ? err.message : 'Failed to create Billing counter');
    } finally {
      setSaving(false);
    }
  };

  const fetchProfiles = useCallback(async (isCurrent: () => boolean = () => true) => {
    setLoading(true);
    try {
      const list = await call<FrappeResponse<PosProfileRecord[]>>('frappe.client.get_list', {
        doctype: 'POS Profile',
        filters: activeBranchId !== 'all' ? [['branch', '=', activeBranchId]] : [],
        fields: ['name', 'branch', 'company', 'warehouse', 'selling_price_list', 'print_format',
          'custom_enable_discount', 'custom_multiple_cashier_configuration',
          'custom_enable_kot_reprint', 'custom_daily_pos_close', 'custom_edit_order_type',
          'paid_limit', 'table_attention_time', 'custom_reset_order_number_daily', 'disabled'],
        limit: 50,
      });
      const records = list.message;
      if (isCurrent()) {
        setProfiles(records);
      }
    } catch {
      if (isCurrent()) {
        setProfiles([]);
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [activeBranchId]);

  const fetchProfileDetails = async (profileName: string) => {
    try {
      const res = await call<FrappeResponse<PosProfileRecord>>('frappe.client.get', {
        doctype: 'POS Profile',
        name: profileName,
      });
      const profile = res.message;
      setSelectedProfile(profile);
      const initialForm: PosProfileForm = {
        company: profile.company || '',
        warehouse: profile.warehouse || '',
        selling_price_list: profile.selling_price_list || '',
        print_format: profile.print_format || '',
        custom_estimate_print_format: profile.custom_estimate_print_format || '',
        custom_kot_print_format: profile.custom_kot_print_format || '',
        custom_enable_discount: profile.custom_enable_discount || 0,
        custom_enable_kot_reprint: profile.custom_enable_kot_reprint || 0,
        custom_multiple_cashier_configuration: profile.custom_multiple_cashier_configuration || 0,
        custom_daily_pos_close: profile.custom_daily_pos_close || 0,
        custom_edit_order_type: profile.custom_edit_order_type || 0,
        paid_limit: profile.paid_limit || '',
        table_attention_time: profile.table_attention_time || '',
        custom_reset_order_number_daily: profile.custom_reset_order_number_daily || 0,
        custom_sales_invoice_timing: profile.custom_sales_invoice_timing || INVOICE_TIMINGS[0].value,
        applicable_for_users: profile.applicable_for_users || [],
        payments: profile.payments || [],
      };
      setProfileForm(initialForm);
      originalProfileForm.current = initialForm;
    } catch {
      setSelectedProfile(null);
    }
  };

  useEffect(() => {
    let active = true;
    void fetchProfiles(() => active);
    void fetchOptions(() => active);
    return () => {
      active = false;
    };
  }, [fetchOptions, fetchProfiles]);

  // View Mode: Open read-only detail view
  const handleProfileView = (profile: PosProfileRecord) => {
    setIsEditMode(false);
    setActiveDetailTab('details');
    fetchProfileDetails(profile.name);
  };

  // Direct Edit Mode: Open editable detail view
  const handleProfileEdit = (profile: PosProfileRecord) => {
    setIsEditMode(true);
    setActiveDetailTab('details');
    fetchProfileDetails(profile.name);
  };

  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedProfile) return;

    const getNormalizedProfileData = (form: PosProfileForm) => {
      return {
        company: form.company || '',
        warehouse: form.warehouse || '',
        selling_price_list: form.selling_price_list || '',
        print_format: form.print_format || '',
        custom_estimate_print_format: form.custom_estimate_print_format || '',
        custom_kot_print_format: form.custom_kot_print_format || '',
        custom_enable_discount: form.custom_enable_discount ? 1 : 0,
        custom_enable_kot_reprint: form.custom_enable_kot_reprint ? 1 : 0,
        custom_multiple_cashier_configuration: form.custom_multiple_cashier_configuration ? 1 : 0,
        custom_daily_pos_close: form.custom_daily_pos_close ? 1 : 0,
        custom_edit_order_type: form.custom_edit_order_type ? 1 : 0,
        paid_limit: form.paid_limit || '',
        table_attention_time: form.table_attention_time || '',
        custom_reset_order_number_daily: form.custom_reset_order_number_daily ? 1 : 0,
        custom_sales_invoice_timing: form.custom_sales_invoice_timing || '',
        applicable_for_users: (form.applicable_for_users || [])
          .filter((user) => user.user)
          .map((user) => ({ user: user.user, default: user.default ? 1 : 0 })),
        payments: (form.payments || [])
          .filter((payment) => payment.mode_of_payment)
          .map((payment) => ({ mode_of_payment: payment.mode_of_payment, default: payment.default ? 1 : 0 })),
      };
    };

    const originalNorm = getNormalizedProfileData(originalProfileForm.current);
    const currentNorm = getNormalizedProfileData(profileForm);

    if (JSON.stringify(originalNorm) === JSON.stringify(currentNorm)) {
      showToast.warning('No changes in document');
      return;
    }

    setSaving(true);
    try {
      await call('frappe.client.set_value', {
        doctype: 'POS Profile',
        name: selectedProfile.name,
        fieldname: {
          company: profileForm.company,
          warehouse: profileForm.warehouse,
          selling_price_list: profileForm.selling_price_list,
          print_format: profileForm.print_format,
          custom_estimate_print_format: profileForm.custom_estimate_print_format,
          custom_kot_print_format: profileForm.custom_kot_print_format,
          custom_enable_discount: profileForm.custom_enable_discount,
          custom_enable_kot_reprint: profileForm.custom_enable_kot_reprint,
          custom_multiple_cashier_configuration: profileForm.custom_multiple_cashier_configuration,
          custom_daily_pos_close: profileForm.custom_daily_pos_close,
          custom_edit_order_type: profileForm.custom_edit_order_type,
          paid_limit: profileForm.paid_limit,
          table_attention_time: profileForm.table_attention_time,
          custom_reset_order_number_daily: profileForm.custom_reset_order_number_daily,
          custom_sales_invoice_timing: profileForm.custom_sales_invoice_timing,
        },
      });

      if (profileForm.applicable_for_users && profileForm.applicable_for_users.length > 0) {
        await call('frappe.client.set_value', {
          doctype: 'POS Profile',
          name: selectedProfile.name,
          fieldname: {
            applicable_for_users: profileForm.applicable_for_users.filter((user) => user.user),
          },
        });
      }
      if (profileForm.payments && profileForm.payments.length > 0) {
        await call('frappe.client.set_value', {
          doctype: 'POS Profile',
          name: selectedProfile.name,
          fieldname: {
            payments: profileForm.payments.filter((payment) => payment.mode_of_payment),
          },
        });
      }

      showToast.success('Billing counter saved successfully');
      fetchProfiles();
      setIsEditMode(false); // Return to read-only View Mode after successful save
    } catch (err: unknown) {
      showToast.error(err instanceof Error ? err.message : 'Failed to save Billing counter');
      // Remains in Edit Mode if save fails
    } finally {
      setSaving(false);
    }
  };

  // Render POS Profile Detail Page View
  if (selectedProfile) {
    return (
      <div className="space-y-6">
        {/* Navigation & Action Header */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedProfile(null)}
              className="text-gray-700 hover:text-primary flex items-center gap-1.5 shadow-2xs"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </Button>
            <div className="h-5 w-px bg-gray-200" />
            <div>
              <h2 className="text-lg font-bold text-gray-900">Billing counter: {selectedProfile.name}</h2>
              <p className="text-xs text-gray-500">
                Company: {selectedProfile.company || 'Restaurant'} &bull; Branch: {selectedProfile.branch || 'Main Branch'}
              </p>
            </div>
          </div>
          {isEditMode ? (
            <Button
              type="button"
              onClick={() => handleSaveProfile()}
              disabled={saving}
              className="w-24 h-9 bg-primary hover:bg-primary/90 text-white font-semibold flex items-center justify-center shadow-xs shrink-0 rounded-md"
            >
              <Save className="w-4 h-4 mr-1.5 shrink-0" />
              <span>Save</span>
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => setIsEditMode(true)}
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
          value={activeDetailTab}
          onValueChange={(v) => setActiveDetailTab(v)}
          options={[
            { value: 'details', label: <><Settings2 className="w-4 h-4" /><span>Details</span></> },
            { value: 'print_settings', label: <><Printer className="w-4 h-4" /><span>Print Settings</span></> },
            { value: 'users_payments', label: <><Shield className="w-4 h-4" /><span>Staff & Payments</span></> },
          ]}
        />

        {/* Tab Contents */}
        <Card className="p-6 bg-white border border-gray-200 rounded-lg shadow-xs">
          <form onSubmit={handleSaveProfile} className="space-y-6 text-sm">
            {/* DETAILS TAB */}
            {activeDetailTab === 'details' && (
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
                        value={profileForm.company || ''}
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
                        value={profileForm.warehouse || ''}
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
                        value={profileForm.selling_price_list || ''}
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
                      const selected = (profileForm.custom_sales_invoice_timing || INVOICE_TIMINGS[0].value) === opt.value;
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
                          checked={!!profileForm[key]}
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
                        value={profileForm.paid_limit || ''}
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
                        value={profileForm.table_attention_time || ''}
                        onChange={(e) => setProfileForm(p => ({ ...p, table_attention_time: e.target.value }))}
                        placeholder="e.g. 15"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* PRINT SETTINGS TAB */}
            {activeDetailTab === 'print_settings' && (
              <div className="space-y-6">
                <ReceiptSettingsSection
                  disabled={!isEditMode}
                  values={{
                    print_format: profileForm.print_format || '',
                    custom_estimate_print_format: profileForm.custom_estimate_print_format || '',
                    custom_kot_print_format: profileForm.custom_kot_print_format || '',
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
            {activeDetailTab === 'users_payments' && (
              <div className="space-y-6">
                {/* Staff who can use this counter */}
                <div>
                  <h4 className="font-bold text-gray-700 text-xs uppercase tracking-wider mb-3 pb-2 border-b border-gray-100">
                    Staff who can use this counter
                  </h4>
                  <div className="space-y-2 mb-3">
                    {profileForm.applicable_for_users.map((row, idx) => (
                      <div key={getRowKey(row)} className="flex gap-2 items-center">
                        <div className="flex-1">
                          <SearchableSelect
                            id={`user_${idx}`}
                            disabled={!isEditMode}
                            value={row.user || ''}
                            onChange={(_, val) => {
                              const newRows = [...(profileForm.applicable_for_users || [])];
                              newRows[idx].user = val;
                              setProfileForm({...profileForm, applicable_for_users: newRows});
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
                              const newRows = [...(profileForm.applicable_for_users || [])];
                              newRows[idx].default = checked ? 1 : 0;
                              setProfileForm({...profileForm, applicable_for_users: newRows});
                            }}
                          />
                          <span>Default</span>
                        </div>
                        {isEditMode && (
                          <Button type="button" variant="ghost" size="icon" aria-label="Remove row" className="-m-2 shrink-0 text-gray-400 hover:text-red-500" onClick={() => {
                            const newRows = profileForm.applicable_for_users.filter((_, i) => i !== idx);
                            setProfileForm({...profileForm, applicable_for_users: newRows});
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
                      onClick={() => setProfileForm({...profileForm, applicable_for_users: [...(profileForm.applicable_for_users || []), {user:'', default:0}]})}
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
                    {profileForm.payments.map((row, idx) => (
                      <div key={getRowKey(row)} className="flex gap-2 items-center">
                        <div className="flex-1">
                          <SearchableSelect
                            id={`payment_${idx}`}
                            disabled={!isEditMode}
                            value={row.mode_of_payment || ''}
                            onChange={(_, val) => {
                              const newRows = [...(profileForm.payments || [])];
                              newRows[idx].mode_of_payment = val;
                              setProfileForm({...profileForm, payments: newRows});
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
                              const newRows = [...(profileForm.payments || [])];
                              newRows[idx].default = checked ? 1 : 0;
                              setProfileForm({...profileForm, payments: newRows});
                            }}
                          />
                          <span>Default</span>
                        </div>
                        {isEditMode && (
                          <Button type="button" variant="ghost" size="icon" aria-label="Remove row" className="-m-2 shrink-0 text-gray-400 hover:text-red-500" onClick={() => {
                            const newRows = profileForm.payments.filter((_, i) => i !== idx);
                            setProfileForm({...profileForm, payments: newRows});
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
                      onClick={() => setProfileForm({...profileForm, payments: [...(profileForm.payments || []), {mode_of_payment:'', default:0}]})}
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
  }

  // Render Main POS Profile List View
  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Billing counters"
        description="Each counter has its own price list, payment methods and staff."
        actions={
          <>
          <Button
            onClick={openAddDrawer}
            className="gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add billing counter</span>
          </Button>
          </>
        }
      />

      {/* Profiles List View */}
      {loading ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <SkeletonRows rows={5} />
        </div>
      ) : profiles.length === 0 ? (
        <EmptyState
          icon={<Layers />}
          title="No billing counters yet"
          text="Add a billing counter so cashiers can take payments."
          action={
            <Button onClick={openAddDrawer} className="gap-1.5">
              <Plus className="w-4 h-4" />
              <span>Add billing counter</span>
            </Button>
          }
        />
      ) : (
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
                        onClick={() => handleProfileView(p)}
                        className="text-gray-500 hover:text-primary p-1.5 h-11 w-11"
                        title="View Profile"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleProfileEdit(p)}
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
      )}

      {/* Add Billing counter Drawer */}
      <SideDrawer
        isOpen={isAddDrawerOpen}
        onClose={() => setIsAddDrawerOpen(false)}
        title="Add Billing counter"
      >
        <form onSubmit={handleAddProfile} className="space-y-6 text-sm">
          <div>
            <label htmlFor="add_profile_name" className="block font-semibold text-gray-700 mb-1.5">Profile Name <span className="text-red-500">*</span></label>
            <Input id="add_profile_name" required value={addForm.name} onChange={e => setAddForm({...addForm, name: e.target.value})} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="add_profile_company" className="block font-semibold text-gray-700 mb-1.5">Company <span className="text-red-500">*</span></label>
              <SearchableSelect
                id="add_profile_company"
                value={addForm.company}
                onChange={(_, val) => setAddForm({...addForm, company: val})}
                options={[
                  { value: '', label: 'Select Company' },
                  ...options.companies.map((c) => ({ value: c.name, label: c.name }))
                ]}
                placeholder="Select Company"
              />
            </div>
            {isMultiBranch && <div>
              <label htmlFor="add_profile_branch" className="block font-semibold text-gray-700 mb-1.5">Branch</label>
              {activeBranchId === 'all' ? (
                <SearchableSelect
                  id="add_profile_branch"
                  value={addForm.branch}
                  onChange={(_, val) => setAddForm({...addForm, branch: val})}
                  options={[
                    { value: '', label: 'Select Branch' },
                    ...branches.map((b) => ({ value: b.name, label: b.name }))
                  ]}
                  placeholder="Select Branch"
                />
              ) : (
                <Input id="add_profile_branch" value={addForm.branch} disabled />
              )}
            </div>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="add_profile_warehouse" className="block font-semibold text-gray-700 mb-1.5">Warehouse</label>
              <SearchableSelect
                id="add_profile_warehouse"
                value={addForm.warehouse}
                onChange={(_, val) => setAddForm({...addForm, warehouse: val})}
                options={[
                  { value: '', label: 'Select Warehouse' },
                  ...options.warehouses.map((w) => ({ value: w.name, label: w.name }))
                ]}
                placeholder="Select Warehouse"
              />
            </div>
            <div>
              <label htmlFor="add_profile_kot_naming_series" className="block font-semibold text-gray-700 mb-1.5">KOT Naming Series</label>
              <Input id="add_profile_kot_naming_series" value={addForm.custom_kot_naming_series} onChange={e => setAddForm({...addForm, custom_kot_naming_series: e.target.value})} placeholder="e.g. KOT-.YYYY.-" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="add_profile_price_list" className="block font-semibold text-gray-700 mb-1.5">Price List</label>
              <Input id="add_profile_price_list" value={addForm.selling_price_list} onChange={e => setAddForm({...addForm, selling_price_list: e.target.value})} placeholder="Standard Selling" />
            </div>
            <div>
              <label htmlFor="add_profile_print_format" className="block font-semibold text-gray-700 mb-1.5">Print Format</label>
              <Input id="add_profile_print_format" value={addForm.print_format} onChange={e => setAddForm({...addForm, print_format: e.target.value})} placeholder="Default" />
            </div>
          </div>

          <div role="group" aria-labelledby="add_profile_staff_label">
            <div className="flex items-center justify-between mb-2">
              <p id="add_profile_staff_label" className="font-semibold text-gray-700">Staff who can use this counter</p>
            </div>
            <div className="space-y-2 mb-3">
              {addForm.applicable_for_users.map((row, idx) => (
                <div key={getRowKey(row)} className="flex gap-2 items-center">
                  <div className="flex-1">
                    <SearchableSelect
                      id={`add_user_${idx}`}
                      value={row.user}
                      onChange={(_, val) => {
                        const newRows = [...addForm.applicable_for_users];
                        newRows[idx].user = val;
                        setAddForm({...addForm, applicable_for_users: newRows});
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
                      checked={row.default === 1}
                      onCheckedChange={checked => {
                        const newRows = [...addForm.applicable_for_users];
                        newRows[idx].default = checked ? 1 : 0;
                        setAddForm({...addForm, applicable_for_users: newRows});
                      }}
                    />
                    <span>Default</span>
                  </div>
                  <Button type="button" variant="ghost" size="icon" aria-label="Remove row" className="-m-2 shrink-0 text-gray-400 hover:text-red-500" onClick={() => {
                    const newRows = addForm.applicable_for_users.filter((_, i) => i !== idx);
                    setAddForm({...addForm, applicable_for_users: newRows});
                  }}><X className="w-4 h-4" /></Button>
                </div>
              ))}
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-primary border-primary/20 hover:bg-primary/5 text-xs flex items-center gap-1"
              onClick={() => setAddForm({...addForm, applicable_for_users: [...addForm.applicable_for_users, {user:'', default:0}]})}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add staff</span>
            </Button>
          </div>

          <div role="group" aria-labelledby="add_profile_payment_label">
            <div className="flex items-center justify-between mb-2">
              <p id="add_profile_payment_label" className="font-semibold text-gray-700">Mode of Payment</p>
            </div>
            <div className="space-y-2 mb-3">
              {addForm.payments.map((row, idx) => (
                <div key={getRowKey(row)} className="flex gap-2 items-center">
                  <div className="flex-1">
                    <SearchableSelect
                      id={`add_payment_${idx}`}
                      value={row.mode_of_payment}
                      onChange={(_, val) => {
                        const newRows = [...addForm.payments];
                        newRows[idx].mode_of_payment = val;
                        setAddForm({...addForm, payments: newRows});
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
                      checked={row.default === 1}
                      onCheckedChange={checked => {
                        const newRows = [...addForm.payments];
                        newRows[idx].default = checked ? 1 : 0;
                        setAddForm({...addForm, payments: newRows});
                      }}
                    />
                    <span>Default</span>
                  </div>
                  <Button type="button" variant="ghost" size="icon" aria-label="Remove row" className="-m-2 shrink-0 text-gray-400 hover:text-red-500" onClick={() => {
                    const newRows = addForm.payments.filter((_, i) => i !== idx);
                    setAddForm({...addForm, payments: newRows});
                  }}><X className="w-4 h-4" /></Button>
                </div>
              ))}
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-primary border-primary/20 hover:bg-primary/5 text-xs flex items-center gap-1"
              onClick={() => setAddForm({...addForm, payments: [...addForm.payments, {mode_of_payment:'', default:0}]})}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Payment</span>
            </Button>
          </div>

          <div className="pt-6 flex justify-end gap-3 border-t border-gray-100">
            <Button type="button" variant="outline" onClick={() => setIsAddDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving} className="bg-primary hover:bg-primary/90 text-white">
              Save
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
};

export default PosProfilePage;
