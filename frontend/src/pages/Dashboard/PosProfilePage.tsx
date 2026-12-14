import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { Plus, Layers } from 'lucide-react';
import { Button, showToast, PageHeader, EmptyState, SkeletonRows } from '@trevo/ui';
import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import SideDrawer from '../../components/layout/SideDrawer';
import { AddProfileForm } from '../../components/posprofile/AddProfileForm';
import { ProfileDetailView } from '../../components/posprofile/ProfileDetailView';
import { ProfileTable } from '../../components/posprofile/ProfileTable';
import { INVOICE_TIMINGS, createEmptyProfileForm, type DetailTab, type PosProfileForm, type PosProfileOptions, type PosProfileRecord, type NamedOption, type UserOption, type CompanyDetails, type PaymentMode, type ApplicableUser } from '../../components/posprofile/profileTypes';
import { useStableRowKey } from '../../hooks/useStableRowKey';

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
      <ProfileDetailView
        profile={selectedProfile}
        form={profileForm}
        setProfileForm={setProfileForm}
        options={options}
        isEditMode={isEditMode}
        onEditModeChange={setIsEditMode}
        saving={saving}
        onSave={handleSaveProfile}
        tab={activeDetailTab}
        onTabChange={setActiveDetailTab}
        onBack={() => setSelectedProfile(null)}
        getRowKey={getRowKey}
      />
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
        <ProfileTable profiles={profiles} onView={handleProfileView} onEdit={handleProfileEdit} />
      )}

      {/* Add Billing counter Drawer */}
      <SideDrawer
        isOpen={isAddDrawerOpen}
        onClose={() => setIsAddDrawerOpen(false)}
        title="Add Billing counter"
      >
        <AddProfileForm
          form={addForm}
          setForm={setAddForm}
          options={options}
          isMultiBranch={isMultiBranch}
          activeBranchId={activeBranchId}
          branches={branches}
          saving={saving}
          getRowKey={getRowKey}
          onSubmit={handleAddProfile}
          onCancel={() => setIsAddDrawerOpen(false)}
        />
      </SideDrawer>
    </div>
  );
};

export default PosProfilePage;
