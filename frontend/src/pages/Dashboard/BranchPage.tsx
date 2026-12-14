import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { Building2, Plus } from 'lucide-react';
import { Button, showToast, PageHeader, EmptyState, SkeletonRows } from '@trevo/ui';
import SideDrawer from '../../components/layout/SideDrawer';
import { call, getLoggedUser, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { dashboardService } from '../../services/dashboard';
import { AddBranchForm } from '../../components/branches/AddBranchForm';
import { BranchDetailView } from '../../components/branches/BranchDetailView';
import { BranchTable } from '../../components/branches/BranchTable';
import { createEmptyBranchForm, createEmptyRestaurantForm, type BranchData, type BranchForm, type CompanyOption, type RestaurantData, type RestaurantForm } from '../../components/branches/branchTypes';
import { useStableRowKey } from '../../hooks/useStableRowKey';

const DETAILS_API = 'trevo.trevo.api.trevo_restaurant_details';

interface BillDetails {
  address: string;
  pan: string;
}

interface UserOption {
  name: string;
}

interface BranchFallbackRecord {
  id?: string;
  name?: string;
  branch?: string;
  address?: string;
}

export const BranchPage: React.FC = () => {
  const { activeBranchId } = useBranchContext();
  const getRowKey = useStableRowKey();
  const [branchList, setBranchList] = useState<BranchData[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<BranchData | null>(null);
  const [isEditMode, setIsEditMode] = useState<boolean>(false);

  const branchData = useRef<BranchData | null>(null);
  const [restaurantData, setRestaurantData] = useState<RestaurantData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  // Branch form fields
  const [branchForm, setBranchForm] = useState<BranchForm>(createEmptyBranchForm);
  // Restaurant form fields
  const [restaurantForm, setRestaurantForm] = useState<RestaurantForm>(createEmptyRestaurantForm);

  // Linked data
  const [menus, setMenus] = useState<{ name: string; menu_name?: string }[]>([]);
  const [rooms, setRooms] = useState<{ name: string; room_name?: string }[]>([]);

  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    branchName: '', company: '', invoicePrefix: 'INV-', aggregatorPrefix: 'AGG-', taxId: '', address: ''
  });
  const [companies, setCompanies] = useState<CompanyOption[]>([]);

  const fetchCompanies = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const res = await call<FrappeResponse<CompanyOption[]>>('frappe.client.get_list', { doctype: 'Company', fields: ['name'] });
      if (isCurrent()) setCompanies(res.message || []);
    } catch (e) {
      console.error('Failed to load companies', e);
    }
  }, []);

  const fetchBranchList = useCallback(async (isCurrent: () => boolean = () => true) => {
    setLoading(true);
    let list: BranchData[] = [];
    try {
      try {
        const res = await call<FrappeResponse<BranchData[]>>('frappe.client.get_list', {
        doctype: 'Branch',
        fields: ['name', 'branch', 'custom_no_taxes'],
        limit_page_length: 100
        });
        if (!isCurrent()) return;
        list = res.message || [];
      } catch (e) {
        console.error('Failed to load branch list', e);
        if (!isCurrent()) return;
        try {
          const fallbackRes = await call<FrappeResponse<BranchFallbackRecord[]>>('trevo.trevo.api.minimal.business_setup.get_branches');
          if (!isCurrent()) return;
          const fallbackList = fallbackRes.message || [];
          list = fallbackList.flatMap((branch) => {
            const name = branch.id || branch.name;
            return name
              ? [{
                  name,
                  branch: branch.name || branch.branch,
                  address: branch.address || '',
                }]
              : [];
          });
        } catch (fallbackErr) {
          console.error('Fallback fetch branches failed', fallbackErr);
        }
      }

      if (list.length > 0) {
        try {
          const restRes = await call<FrappeResponse<Array<{ branch?: string; active_menu?: string }>>>('frappe.client.get_list', {
            doctype: 'Trevo Restaurant',
            fields: ['branch', 'active_menu'],
            limit_page_length: 100
          });
          const restaurantList = restRes.message || [];
          const menuMap: Record<string, string> = {};
          restaurantList.forEach((restaurant) => {
            if (restaurant.branch && restaurant.active_menu) {
              menuMap[restaurant.branch] = restaurant.active_menu;
            }
          });
          list = list.map((b) => ({
            ...b,
            default_menu: menuMap[b.name] || (b.branch ? menuMap[b.branch] : '') || ''
          }));
        } catch (err) {
          console.error('Failed to map default menu names', err);
        }
      }

      if (isCurrent()) setBranchList(list);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, []);

  const fetchLinkedData = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const [menuRes, roomRes] = await Promise.all([
        dashboardService.getModuleRecords<{ name: string; menu_name?: string }>('Trevo Menu', 'all'),
        dashboardService.getModuleRecords<{ name: string; room_name?: string }>('Trevo Room', 'all'),
      ]);
      if (isCurrent()) {
        setMenus(menuRes || []);
        setRooms(roomRes || []);
      }
    } catch {
      // silently ignore
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchCompanies(() => active);
    void fetchLinkedData(() => active);
    void fetchBranchList(() => active);
    return () => {
      active = false;
    };
  }, [activeBranchId, fetchBranchList, fetchCompanies, fetchLinkedData]);

  const fetchDetails = async (branchName: string) => {
    setLoading(true);
    try {
      // Fetch Branch doc
      const branchRes = await call<FrappeResponse<BranchData>>('frappe.client.get', {
        doctype: 'Branch',
        name: branchName,
      });
      const branch = branchRes.message;
      // Address and PAN live on ERPNext records; a branch without a restaurant has neither yet.
      const details = await call<FrappeResponse<BillDetails>>(`${DETAILS_API}.get_details`, { branch: branchName })
        .then((r) => r.message)
        .catch(() => ({ address: '', pan: '' }));
      branch.address = details.address;
      branchData.current = branch;
      setBranchForm({
        branch_name: branch.branch_name || branch.name || '',
        address: branch.address || '',
        custom_no_taxes: branch.custom_no_taxes || 0,
        custom_enable_reservation: branch.custom_enable_reservation ? 1 : 0,
        custom_buffer_time: branch.custom_buffer_time ?? '',
        custom_grace_period: branch.custom_grace_period ?? '',
        custom_avg_table_time_last_day: branch.custom_avg_table_time_last_day ?? '',
        custom_avg_table_time_last_week: branch.custom_avg_table_time_last_week ?? '',
      });

      // Try fetch Trevo Restaurant linked to this branch
      try {
        const restaurantList = await call<FrappeResponse<RestaurantData[]>>('frappe.client.get_list', {
          doctype: 'Trevo Restaurant',
          filters: [['branch', '=', branchName]],
          fields: ['name', 'company', 'invoice_series_prefix', 'aggregator_series_prefix',
            'address', 'active_menu', 'default_room', 'room_wise_menu',
            'order_type_wise_menu', 'menu_for_room', 'order_type_menu', 'default_tax_template'],
          limit: 1,
        });
        const list = restaurantList.message || [];
        if (list.length > 0) {
          // Fetch the full doc for child tables
          const restaurantRes = await call<FrappeResponse<RestaurantData>>('frappe.client.get', {
            doctype: 'Trevo Restaurant',
            name: list[0].name,
          });
          const restaurant = restaurantRes.message;
          restaurant.tax_id = details.pan;
          setRestaurantData(restaurant);
          setRestaurantForm({
            invoice_series_prefix: restaurant.invoice_series_prefix || '',
            aggregator_series_prefix: restaurant.aggregator_series_prefix || '',
            tax_id: restaurant.tax_id || '',
            active_menu: restaurant.active_menu || '',
            default_room: restaurant.default_room || '',
            room_wise_menu: restaurant.room_wise_menu || 0,
            order_type_wise_menu: restaurant.order_type_wise_menu || 0,
            menu_for_room: restaurant.menu_for_room || [],
            order_type_menu: restaurant.order_type_menu || [],
            default_tax_template: restaurant.default_tax_template || '',
          });
        } else {
          setRestaurantData(null);
          setRestaurantForm(createEmptyRestaurantForm());
        }
      } catch {
        setRestaurantData(null);
        setRestaurantForm(createEmptyRestaurantForm());
      }
    } catch (err) {
      console.error('Failed to fetch branch details:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleBranchView = (branch: BranchData) => {
    setIsEditMode(false);
    setSelectedBranch(branch);
    fetchDetails(branch.name);
  };

  const handleBranchEdit = (branch: BranchData) => {
    setIsEditMode(true);
    setSelectedBranch(branch);
    fetchDetails(branch.name);
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.branchName || !addForm.branchName.trim()) {
      showToast.error('Branch Name is required');
      return;
    }
    setSaving(true);
    try {
      // Determine valid user reference for mandatory Branch.user child table
      let currentUser: string | null | undefined = window.frappe?.session?.user;
      if (!currentUser || currentUser === 'Guest') {
        try {
          currentUser = await getLoggedUser();
        } catch {
          // ignore
        }
      }
      if (!currentUser || currentUser === 'Guest') {
        const userList = await call<FrappeResponse<UserOption[]>>('frappe.client.get_list', {
          doctype: 'User',
          filters: [['enabled', '=', 1], ['name', 'not in', ['Guest']]],
          fields: ['name'],
          limit_page_length: 1
        });
        const list = userList.message || [];
        if (list && list.length > 0) {
          currentUser = list[0].name;
        } else {
          currentUser = 'Administrator';
        }
      }

      if (!currentUser) {
        showToast.error('Could not determine a valid user for Branch creation');
        setSaving(false);
        return;
      }

      await call('frappe.client.insert', {
        doc: {
          doctype: 'Branch',
          branch: addForm.branchName,
          user: [{ user: currentUser }]
        }
      });
      const roomName = `Main Dining - ${addForm.branchName}`;
      await call('frappe.client.insert', {
        doc: {
          doctype: 'Trevo Room',
          name: roomName,
          room_name: 'Main Dining',
          branch: addForm.branchName
        }
      });
      await call('frappe.client.insert', {
        doc: {
          doctype: 'Trevo Restaurant',
          name: addForm.branchName + ' Restaurant',
          company: addForm.company,
          branch: addForm.branchName,
          invoice_series_prefix: addForm.invoicePrefix,
          aggregator_series_prefix: addForm.aggregatorPrefix,
          default_room: roomName
        }
      });
      if (addForm.address.trim() || addForm.taxId.trim()) {
        await call.post(`${DETAILS_API}.save_details`, {
          branch: addForm.branchName,
          address: addForm.address,
          pan: addForm.taxId,
        });
      }
      showToast.success('Branch created successfully');
      setIsAddDrawerOpen(false);
      fetchBranchList();
      fetchLinkedData();
    } catch (err: unknown) {
      showToast.error(parseFrappeError(err, 'Failed to create Branch'));
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!selectedBranch) return;

    // Validate invoice series prefix
    if (!restaurantForm.invoice_series_prefix || !restaurantForm.invoice_series_prefix.trim()) {
      showToast.error('Invoice Series Prefix is required');
      return;
    }

    const original = {
      branch_name: (selectedBranch.branch_name || selectedBranch.name || '').trim(),
      address: (branchData.current?.address || '').trim(),
      custom_no_taxes: branchData.current?.custom_no_taxes ? 1 : 0,
      custom_enable_reservation: branchData.current?.custom_enable_reservation ? 1 : 0,
      custom_buffer_time: branchData.current?.custom_buffer_time != null ? Number(branchData.current.custom_buffer_time) : 0,
      custom_grace_period: branchData.current?.custom_grace_period != null ? Number(branchData.current.custom_grace_period) : 0,
      custom_avg_table_time_last_day: branchData.current?.custom_avg_table_time_last_day != null ? Number(branchData.current.custom_avg_table_time_last_day) : 0,
      custom_avg_table_time_last_week: branchData.current?.custom_avg_table_time_last_week != null ? Number(branchData.current.custom_avg_table_time_last_week) : 0,
      invoice_series_prefix: (restaurantData?.invoice_series_prefix || '').trim(),
      aggregator_series_prefix: (restaurantData?.aggregator_series_prefix || '').trim(),
      tax_id: (restaurantData?.tax_id || '').trim(),
      active_menu: restaurantData?.active_menu || '',
      default_room: restaurantData?.default_room || '',
      room_wise_menu: restaurantData?.room_wise_menu ? 1 : 0,
      menu_for_room: (restaurantData?.menu_for_room || []).map((row) => ({
        room: row.room || row.trevo_room || '',
        trevo_room: row.room || row.trevo_room || '',
        menu: row.menu || row.trevo_menu || '',
        trevo_menu: row.menu || row.trevo_menu || '',
      })),
      order_type_wise_menu: restaurantData?.order_type_wise_menu ? 1 : 0,
      order_type_menu: (restaurantData?.order_type_menu || []).map((row) => ({
        order_type: row.order_type || '',
        menu: row.menu || row.trevo_menu || '',
        trevo_menu: row.menu || row.trevo_menu || '',
      })),
      default_tax_template: (restaurantData?.default_tax_template || '').trim(),
    };

    const current = {
      branch_name: (branchForm.branch_name || '').trim(),
      address: (branchForm.address || '').trim(),
      custom_no_taxes: branchForm.custom_no_taxes ? 1 : 0,
      custom_enable_reservation: branchForm.custom_enable_reservation ? 1 : 0,
      custom_buffer_time: branchForm.custom_buffer_time != null && branchForm.custom_buffer_time !== '' ? Number(branchForm.custom_buffer_time) : 0,
      custom_grace_period: branchForm.custom_grace_period != null && branchForm.custom_grace_period !== '' ? Number(branchForm.custom_grace_period) : 0,
      custom_avg_table_time_last_day: branchData.current?.custom_avg_table_time_last_day != null ? Number(branchData.current.custom_avg_table_time_last_day) : 0,
      custom_avg_table_time_last_week: branchData.current?.custom_avg_table_time_last_week != null ? Number(branchData.current.custom_avg_table_time_last_week) : 0,
      invoice_series_prefix: (restaurantForm.invoice_series_prefix || '').trim(),
      aggregator_series_prefix: (restaurantForm.aggregator_series_prefix || '').trim(),
      tax_id: (restaurantForm.tax_id || '').trim(),
      active_menu: restaurantForm.active_menu || '',
      default_room: restaurantForm.default_room || '',
      room_wise_menu: restaurantForm.room_wise_menu ? 1 : 0,
      menu_for_room: restaurantForm.menu_for_room.map((row) => ({
        room: row.room || row.trevo_room || '',
        trevo_room: row.room || row.trevo_room || '',
        menu: row.menu || row.trevo_menu || '',
        trevo_menu: row.menu || row.trevo_menu || '',
      })),
      order_type_wise_menu: restaurantForm.order_type_wise_menu ? 1 : 0,
      order_type_menu: restaurantForm.order_type_menu.map((row) => ({
        order_type: row.order_type || '',
        menu: row.menu || row.trevo_menu || '',
        trevo_menu: row.menu || row.trevo_menu || '',
      })),
      default_tax_template: (restaurantForm.default_tax_template || '').trim(),
    };

    if (JSON.stringify(original) === JSON.stringify(current)) {
      showToast.warning('No changes in document');
      return;
    }

    setSaving(true);
    try {
      let currentBranchName = selectedBranch.name;
      if (branchForm.branch_name && branchForm.branch_name.trim() !== selectedBranch.name) {
        const newBranchName = branchForm.branch_name.trim();
        await call('frappe.client.rename_doc', {
          doctype: 'Branch',
          old_name: selectedBranch.name,
          new_name: newBranchName,
        });
        currentBranchName = newBranchName;
      }

      // Save Branch fields (address and reservation settings)
      await call('frappe.client.set_value', {
        doctype: 'Branch',
        name: currentBranchName,
        fieldname: {
          branch: branchForm.branch_name,
          custom_no_taxes: branchForm.custom_no_taxes ? 1 : 0,
          custom_enable_reservation: branchForm.custom_enable_reservation ? 1 : 0,
          custom_buffer_time: branchForm.custom_buffer_time != null && branchForm.custom_buffer_time !== '' ? Number(branchForm.custom_buffer_time) : 0,
          custom_grace_period: branchForm.custom_grace_period != null && branchForm.custom_grace_period !== '' ? Number(branchForm.custom_grace_period) : 0,
        },
      });

      // Save Trevo Restaurant fields if it exists
      if (restaurantData) {
        const updatedDoc = {
          ...restaurantData,
          name: restaurantData.name,
          branch: branchForm.branch_name.trim(),
          invoice_series_prefix: restaurantForm.invoice_series_prefix,
          aggregator_series_prefix: restaurantForm.aggregator_series_prefix,
          active_menu: restaurantForm.active_menu,
          default_room: restaurantForm.default_room,
          room_wise_menu: restaurantForm.room_wise_menu,
          order_type_wise_menu: restaurantForm.order_type_wise_menu,
          menu_for_room: restaurantForm.menu_for_room || restaurantData.menu_for_room || [],
          order_type_menu: restaurantForm.order_type_menu || restaurantData.order_type_menu || [],
          default_tax_template: restaurantForm.default_tax_template,
        };
        delete updatedDoc.tax_id;
        await call('frappe.client.save', {
          doc: updatedDoc
        });
        // After the restaurant save: this also updates the restaurant record.
        await call.post(`${DETAILS_API}.save_details`, {
          branch: currentBranchName,
          address: branchForm.address,
          pan: restaurantForm.tax_id,
        });
      }
      showToast.success('Branch saved successfully');
      await fetchDetails(currentBranchName);
      await fetchBranchList();
      setIsEditMode(false); // Return to read-only View Mode after successful save
    } catch (err: unknown) {
      showToast.error(parseFrappeError(err, 'Failed to update branch settings'));
    } finally {
      setSaving(false);
    }
  };

  // Render Branch Detail View
  if (selectedBranch) {
    return (
      <BranchDetailView
        selectedBranch={selectedBranch}
        branchForm={branchForm}
        setBranchForm={setBranchForm}
        restaurantForm={restaurantForm}
        setRestaurantForm={setRestaurantForm}
        restaurantData={restaurantData}
        menus={menus}
        rooms={rooms}
        isEditMode={isEditMode}
        setIsEditMode={setIsEditMode}
        loading={loading}
        saving={saving}
        handleSave={handleSave}
        getRowKey={getRowKey}
        onBack={() => setSelectedBranch(null)}
      />
    );
  }

  // Render Main Branch List View
  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Branches"
        description="Your restaurant locations and their opening details."
        actions={
          <>
          <Button
            onClick={() => setIsAddDrawerOpen(true)}
            className="gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add branch</span>
          </Button>
          </>
        }
      />

      {/* Branch List Table */}
      {loading ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <SkeletonRows rows={5} />
        </div>
      ) : branchList.length === 0 ? (
        <EmptyState
          icon={<Building2 />}
          title="No branches yet"
          text="Add your first branch to set up menus, tables and billing."
          action={
            <Button onClick={() => setIsAddDrawerOpen(true)} className="gap-1.5">
              <Plus className="w-4 h-4" />
              <span>Add branch</span>
            </Button>
          }
        />
      ) : (
        <BranchTable branches={branchList} onView={handleBranchView} onEdit={handleBranchEdit} />
      )}

      {/* Add Branch Drawer */}
      <SideDrawer
        isOpen={isAddDrawerOpen}
        onClose={() => setIsAddDrawerOpen(false)}
        title="Add Branch"
      >
        <AddBranchForm
          addForm={addForm}
          setAddForm={setAddForm}
          companies={companies}
          saving={saving}
          onSubmit={handleAddBranch}
          onCancel={() => setIsAddDrawerOpen(false)}
        />
      </SideDrawer>
    </div>
  );
};

export default BranchPage;
