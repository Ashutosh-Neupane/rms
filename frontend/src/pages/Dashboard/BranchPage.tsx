import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { Save, Plus, X, Eye, Edit2, ArrowLeft, Building2, UtensilsCrossed, Map, CalendarClock } from 'lucide-react';
import { Card, Button, Input, showToast, PageHeader, EmptyState, SkeletonRows } from '@trevo/ui';
import { Switch } from '../../components/ui/switch';
import SideDrawer from '../../components/layout/SideDrawer';
import { call, getLoggedUser, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { dashboardService } from '../../services/dashboard';
import { SearchableSelect } from '../../components/common/SearchableSelect';
import { useStableRowKey } from '../../hooks/useStableRowKey';

const DETAILS_API = 'trevo.trevo.api.trevo_restaurant_details';

interface BillDetails {
  address: string;
  pan: string;
}

interface BranchData {
  name: string;
  branch?: string;
  branch_name?: string;
  invoice_series_prefix?: string;
  aggregator_series_prefix?: string;
  tax_id?: string;
  address?: string;
  custom_no_taxes?: number;
  default_menu?: string;
  custom_enable_reservation?: number;
  custom_buffer_time?: number;
  custom_grace_period?: number;
  custom_avg_table_time_last_day?: number;
  custom_avg_table_time_last_week?: number;
}

interface RoomMenuRecord {
  name?: string;
  room?: string;
  trevo_room?: string;
  menu?: string;
  trevo_menu?: string;
}

interface OrderTypeMenuRecord {
  name?: string;
  order_type: string;
  menu?: string;
  trevo_menu?: string;
}

interface RestaurantData {
  name: string;
  company?: string;
  invoice_series_prefix?: string;
  aggregator_series_prefix?: string;
  address?: string;
  active_menu?: string;
  default_room?: string;
  room_wise_menu?: number;
  order_type_wise_menu?: number;
  menu_for_room?: RoomMenuRecord[];
  order_type_menu?: OrderTypeMenuRecord[];
  default_tax_template?: string;
  tax_id?: string;
}

interface BranchForm {
  branch_name: string;
  address: string;
  custom_no_taxes: number;
  custom_enable_reservation: number;
  custom_buffer_time: number | string;
  custom_grace_period: number | string;
  custom_avg_table_time_last_day: number | string;
  custom_avg_table_time_last_week: number | string;
}

interface RestaurantForm {
  invoice_series_prefix: string;
  aggregator_series_prefix: string;
  tax_id: string;
  active_menu: string;
  default_room: string;
  room_wise_menu: number;
  order_type_wise_menu: number;
  menu_for_room: RoomMenuRecord[];
  order_type_menu: OrderTypeMenuRecord[];
  default_tax_template: string;
}

interface CompanyOption {
  name: string;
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

const createEmptyBranchForm = (): BranchForm => ({
  branch_name: '',
  address: '',
  custom_no_taxes: 0,
  custom_enable_reservation: 0,
  custom_buffer_time: '',
  custom_grace_period: '',
  custom_avg_table_time_last_day: '',
  custom_avg_table_time_last_week: '',
});

const createEmptyRestaurantForm = (): RestaurantForm => ({
  invoice_series_prefix: '',
  aggregator_series_prefix: '',
  tax_id: '',
  active_menu: '',
  default_room: '',
  room_wise_menu: 0,
  order_type_wise_menu: 0,
  menu_for_room: [],
  order_type_menu: [],
  default_tax_template: '',
});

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
      <div className="space-y-6">
        {/* Navigation & Action Header */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedBranch(null)}
              className="text-gray-700 hover:text-primary flex items-center gap-1.5 shadow-2xs"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </Button>
            <div className="h-5 w-px bg-gray-200" />
            <div>
              <h2 className="text-lg font-bold text-gray-900">Branch: {selectedBranch.branch_name || selectedBranch.name}</h2>
              <p className="text-xs text-gray-500">
                Address: {branchForm.address || 'Not specified'}
              </p>
            </div>
          </div>

          {isEditMode ? (
            <Button
              type="button"
              onClick={() => handleSave()}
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

        {/* Unified Branch Details Container */}
        {loading ? (
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <SkeletonRows rows={5} />
        </div>
        ) : (
          <Card className="p-6 rounded-lg border border-gray-200 bg-white shadow-sm space-y-8">
            {/* BRANCH INFO SUBSECTION */}
            <div>
              <div className="flex items-center gap-2.5 pb-2 border-b border-gray-100 mb-4">
                <div className="w-7 h-7 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Branch Info
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label htmlFor="branch-name" className="text-sm font-medium text-gray-700">Branch Name</label>
                  <Input
                    id="branch-name"
                    value={branchForm.branch_name || ''}
                    onChange={(e) => setBranchForm(p => ({ ...p, branch_name: e.target.value }))}
                    disabled={!isEditMode}
                    className="rounded-lg"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="branch-address" className="text-sm font-medium text-gray-700">Address</label>
                  <Input
                    id="branch-address"
                    value={branchForm.address || ''}
                    onChange={(e) => setBranchForm(p => ({ ...p, address: e.target.value }))}
                    disabled={!isEditMode}
                    className="rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* RESTAURANT INFO SUBSECTION */}
            <div>
              <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-4 pb-2 border-b border-gray-100">
                Restaurant Info
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label htmlFor="invoice-series-prefix" className="text-sm font-medium text-gray-700">Invoice Series Prefix <span className="text-red-500">*</span></label>
                  <Input
                    id="invoice-series-prefix"
                    value={restaurantForm.invoice_series_prefix || ''}
                    onChange={(e) => setRestaurantForm(p => ({ ...p, invoice_series_prefix: e.target.value }))}
                    className="rounded-lg"
                    disabled={!isEditMode || !restaurantData}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="aggregator-series-prefix" className="text-sm font-medium text-gray-700">Aggregator Series Prefix</label>
                  <Input
                    id="aggregator-series-prefix"
                    value={restaurantForm.aggregator_series_prefix || ''}
                    onChange={(e) => setRestaurantForm(p => ({ ...p, aggregator_series_prefix: e.target.value }))}
                    className="rounded-lg"
                    disabled={!isEditMode || !restaurantData}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="restaurant-tax-id" className="text-sm font-medium text-gray-700">Tax ID</label>
                  <Input
                    id="restaurant-tax-id"
                    value={restaurantForm.tax_id || ''}
                    onChange={(e) => setRestaurantForm(p => ({ ...p, tax_id: e.target.value }))}
                    className="rounded-lg"
                    disabled={!isEditMode || !restaurantData}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="default-tax-template" className="text-sm font-medium text-gray-700">Default Tax Template</label>
                  <Input
                    id="default-tax-template"
                    value={restaurantForm.default_tax_template || ''}
                    onChange={(e) => setRestaurantForm(p => ({ ...p, default_tax_template: e.target.value }))}
                    className="rounded-lg"
                    disabled={!isEditMode || !restaurantData}
                    placeholder="e.g. GST 5% - Restaurant"
                  />
                </div>
              </div>
            </div>

            {/* MENU SUBSECTION */}
            <div>
              <div className="flex items-center gap-2.5 pb-2 border-b border-gray-100 mb-4">
                <div className="w-7 h-7 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <UtensilsCrossed className="w-4 h-4" />
                </div>
                <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Menu
                </h3>
              </div>
              {restaurantData ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label htmlFor="active_menu" className="text-sm font-medium text-gray-700">Default Menu (Active Menu)</label>
                      <SearchableSelect
                        id="active_menu"
                        value={restaurantForm.active_menu || ''}
                        onChange={(_, val) => setRestaurantForm(p => ({ ...p, active_menu: val }))}
                        options={[
                          { value: '', label: 'None' },
                          ...menus.map((m) => ({ value: m.name, label: m.menu_name || m.name }))
                        ]}
                        disabled={!isEditMode}
                        placeholder="None"
                      />
                    </div>
                    <div className="flex items-center gap-2 pt-6">
                      <Switch
                        id="room_wise_menu"
                        checked={!!restaurantForm.room_wise_menu}
                        onCheckedChange={(checked) => {
                          setRestaurantForm((previous) => ({
                            ...previous,
                            room_wise_menu: checked ? 1 : 0,
                            menu_for_room: checked && previous.menu_for_room.length === 0
                              ? [{ room: '', menu: '' }]
                              : previous.menu_for_room,
                          }));
                        }}
                        disabled={!isEditMode}
                      />
                      <label htmlFor="room_wise_menu" className="text-sm font-medium text-gray-700 cursor-pointer">
                        Room Wise Menu
                      </label>
                    </div>
                  </div>
                  {!!restaurantForm.room_wise_menu && (
                    <div className="mt-3 rounded-lg border border-gray-200 overflow-hidden">
                      <table className="w-full text-xs text-gray-600">
                        <thead className="bg-gray-50 border-b border-gray-100 font-semibold">
                          <tr>
                            <th className="px-4 py-2 text-left">Room</th>
                            <th className="px-4 py-2 text-left">Menu</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {restaurantForm.menu_for_room.map((row, idx) => (
                            <tr key={getRowKey(row)}>
                              <td className="px-4 py-2">
                                <SearchableSelect
                                  id={`room_${idx}`}
                                  value={row.room || row.trevo_room || ''}
                                  onChange={(_, val) => {
                                    const newRows = [...restaurantForm.menu_for_room];
                                    newRows[idx].room = val;
                                    newRows[idx].trevo_room = val;
                                    setRestaurantForm({ ...restaurantForm, menu_for_room: newRows });
                                  }}
                                  options={[
                                    { value: '', label: 'Select Room' },
                                    ...rooms.map(r => ({ value: r.name, label: r.room_name || r.name }))
                                  ]}
                                  disabled={!isEditMode}
                                  placeholder="Select Room"
                                />
                              </td>
                              <td className="px-4 py-2 flex items-center gap-2">
                                <div className="flex-1">
                                  <SearchableSelect
                                    id={`menu_${idx}`}
                                    value={row.menu || row.trevo_menu || ''}
                                    onChange={(_, val) => {
                                      const newRows = [...restaurantForm.menu_for_room];
                                      newRows[idx].menu = val;
                                      newRows[idx].trevo_menu = val;
                                      setRestaurantForm({ ...restaurantForm, menu_for_room: newRows });
                                    }}
                                    options={[
                                      { value: '', label: 'Select Menu' },
                                      ...menus.map(m => ({ value: m.name, label: m.menu_name || m.name }))
                                    ]}
                                    disabled={!isEditMode}
                                    placeholder="Select Menu"
                                  />
                                </div>
                                {isEditMode && (
                                  <Button type="button" variant="ghost" size="icon" aria-label="Remove row" className="-m-2 shrink-0 text-gray-400 hover:text-red-500" onClick={() => {
                                    const newRows = restaurantForm.menu_for_room.filter((_, i) => i !== idx);
                                    setRestaurantForm({ ...restaurantForm, menu_for_room: newRows });
                                  }}><X className="w-4 h-4" /></Button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {isEditMode && (
                        <div className="p-2 border-t border-gray-100 bg-gray-50">
                          <Button type="button" variant="ghost" size="sm" className="text-primary h-7 text-xs" onClick={() => {
                            setRestaurantForm({ ...restaurantForm, menu_for_room: [...(restaurantForm.menu_for_room || []), { room: '', menu: '' }] });
                          }}>+ Add Row</Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-gray-400">No restaurant linked to this branch.</p>
              )}
            </div>

            {/* ROOM SUBSECTION */}
            <div>
              <div className="flex items-center gap-2.5 pb-2 border-b border-gray-100 mb-4">
                <div className="w-7 h-7 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Map className="w-4 h-4" />
                </div>
                <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Room
                </h3>
              </div>
              {restaurantData ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label htmlFor="default_room" className="text-sm font-medium text-gray-700">Default Room</label>
                    <SearchableSelect
                      id="default_room"
                      value={restaurantForm.default_room || ''}
                      onChange={(_, val) => setRestaurantForm(p => ({ ...p, default_room: val }))}
                      options={[
                        { value: '', label: 'None' },
                        ...rooms.map((r) => ({ value: r.name, label: r.room_name || r.name }))
                      ]}
                      disabled={!isEditMode}
                      placeholder="None"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-6">
                    <Switch
                      id="order_type_wise_menu"
                      checked={!!restaurantForm.order_type_wise_menu}
                      onCheckedChange={(checked) => {
                        setRestaurantForm((previous) => ({
                          ...previous,
                          order_type_wise_menu: checked ? 1 : 0,
                          order_type_menu: checked && previous.order_type_menu.length === 0
                            ? [{ order_type: '', menu: '' }]
                            : previous.order_type_menu,
                        }));
                      }}
                      disabled={!isEditMode}
                    />
                    <label htmlFor="order_type_wise_menu" className="text-sm font-medium text-gray-700 cursor-pointer">
                      Order Type Wise Menu
                    </label>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-gray-400">No restaurant linked to this branch.</p>
              )}
            </div>

            {/* ORDER TYPE MENU SUBSECTION */}
            <div>
              {restaurantData ? (
                <div className="space-y-4">
                  {!!restaurantForm.order_type_wise_menu && (
                    <div className="mt-3 rounded-lg border border-gray-200 overflow-hidden">
                      <table className="w-full text-xs text-gray-600">
                        <thead className="bg-gray-50 border-b border-gray-100 font-semibold">
                          <tr>
                            <th className="px-4 py-2 text-left">Order Type</th>
                            <th className="px-4 py-2 text-left">Menu</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {restaurantForm.order_type_menu.map((row, idx) => (
                            <tr key={getRowKey(row)}>
                              <td className="px-4 py-2">
                                <Input disabled={!isEditMode} className="w-full text-xs" placeholder="e.g. Dine In" value={row.order_type || ''} onChange={e => {
                                  const newRows = [...restaurantForm.order_type_menu];
                                  newRows[idx].order_type = e.target.value;
                                  setRestaurantForm({ ...restaurantForm, order_type_menu: newRows });
                                }} />
                              </td>
                              <td className="px-4 py-2 flex items-center gap-2">
                                <div className="flex-1">
                                  <SearchableSelect
                                    id={`order_type_menu_${idx}`}
                                    value={row.menu || row.trevo_menu || ''}
                                    onChange={(_, val) => {
                                      const newRows = [...restaurantForm.order_type_menu];
                                      newRows[idx].menu = val;
                                      newRows[idx].trevo_menu = val;
                                      setRestaurantForm({ ...restaurantForm, order_type_menu: newRows });
                                    }}
                                    options={[
                                      { value: '', label: 'Select Menu' },
                                      ...menus.map(m => ({ value: m.name, label: m.menu_name || m.name }))
                                    ]}
                                    disabled={!isEditMode}
                                    placeholder="Select Menu"
                                  />
                                </div>
                                {isEditMode && (
                                  <Button type="button" variant="ghost" size="icon" aria-label="Remove row" className="-m-2 shrink-0 text-gray-400 hover:text-red-500" onClick={() => {
                                    const newRows = restaurantForm.order_type_menu.filter((_, i) => i !== idx);
                                    setRestaurantForm({ ...restaurantForm, order_type_menu: newRows });
                                  }}><X className="w-4 h-4" /></Button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {isEditMode && (
                        <div className="p-2 border-t border-gray-100 bg-gray-50">
                          <Button type="button" variant="ghost" size="sm" className="text-primary h-7 text-xs" onClick={() => {
                            setRestaurantForm({ ...restaurantForm, order_type_menu: [...(restaurantForm.order_type_menu || []), { order_type: '', menu: '' }] });
                          }}>+ Add Row</Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-gray-400">No restaurant linked to this branch.</p>
              )}
            </div>

            {/* RESERVATION SETTINGS SUBSECTION */}
            <div>
              <div className="flex items-center gap-2.5 pb-2 border-b border-gray-100 mb-4">
                <div className="w-7 h-7 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <CalendarClock className="w-4 h-4" />
                </div>
                <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Reservation Settings
                </h3>
              </div>

              <div className="space-y-6">
                <div className="flex items-center gap-2">
                  <Switch
                    id="custom_enable_reservation"
                    checked={!!branchForm.custom_enable_reservation}
                    onCheckedChange={(checked) =>
                      setBranchForm((p) => ({ ...p, custom_enable_reservation: checked ? 1 : 0 }))
                    }
                    disabled={!isEditMode}
                  />
                  <label
                    htmlFor="custom_enable_reservation"
                    className="text-sm font-medium text-gray-700 cursor-pointer"
                  >
                    Enable Reservation
                  </label>
                </div>

                {!!branchForm.custom_enable_reservation && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label htmlFor="pre-reservation-time" className="text-sm font-medium text-gray-700">Pre-Reservation Time (mins)</label>
                      <p className="text-xs text-gray-500">
                        Keep the table free for the reservation this many minutes before the booking time.
                      </p>
                      <Input
                        id="pre-reservation-time"
                        type="number"
                        value={branchForm.custom_buffer_time ?? ''}
                        onChange={(e) =>
                          setBranchForm((p) => ({ ...p, custom_buffer_time: e.target.value }))
                        }
                        disabled={!isEditMode}
                        className="rounded-lg"
                        placeholder="30"
                      />
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="reservation-grace-period" className="text-sm font-medium text-gray-700">Grace Period (Minutes)</label>
                      <p className="text-xs text-gray-500">
                        Allow the customer this many extra minutes to arrive after the booking time.
                      </p>
                      <Input
                        id="reservation-grace-period"
                        type="number"
                        value={branchForm.custom_grace_period ?? ''}
                        onChange={(e) =>
                          setBranchForm((p) => ({ ...p, custom_grace_period: e.target.value }))
                        }
                        disabled={!isEditMode}
                        className="rounded-lg"
                        placeholder="15"
                      />
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="average-table-time-last-day" className="text-sm font-medium text-gray-700">
                        Average Table Time - Last Day (Minutes)
                      </label>
                      <Input
                        id="average-table-time-last-day"
                        value={branchForm.custom_avg_table_time_last_day ?? ''}
                        readOnly
                        disabled
                        className="rounded-lg bg-gray-50 text-gray-700 cursor-not-allowed"
                        placeholder="0.00"
                      />
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="average-table-time-last-week" className="text-sm font-medium text-gray-700">
                        Average Table Time - Last Week (Minutes)
                      </label>
                      <Input
                        id="average-table-time-last-week"
                        value={branchForm.custom_avg_table_time_last_week ?? ''}
                        readOnly
                        disabled
                        className="rounded-lg bg-gray-50 text-gray-700 cursor-not-allowed"
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </Card>
        )}
      </div>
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
        <div className="bg-card rounded-xl border border-border shadow-xs overflow-hidden">
          <table className="responsive-table w-full text-left text-body text-gray-600">
            <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500 font-semibold">
              <tr>
                <th className="px-6 py-4">Branch</th>
                <th className="px-6 py-4">Default Menu</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {branchList.map((b) => (
                <tr
                  key={b.name}
                  className="hover:bg-gray-50/50 transition-colors"
                >
                  <td className="px-6 py-4 font-semibold text-gray-900" data-label="Branch">{b.branch || b.branch_name || b.name}</td>
                  <td className="px-6 py-4 text-gray-600" data-label="Default Menu">{b.default_menu || '-'}</td>
                  <td className="px-6 py-4 text-right" data-label="Actions">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleBranchView(b)}
                        className="text-gray-500 hover:text-primary p-1.5 h-11 w-11"
                        title="View Branch"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleBranchEdit(b)}
                        className="text-gray-500 hover:text-primary p-1.5 h-11 w-11"
                        title="Edit Branch"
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

      {/* Add Branch Drawer */}
      <SideDrawer
        isOpen={isAddDrawerOpen}
        onClose={() => setIsAddDrawerOpen(false)}
        title="Add Branch"
      >
        <form onSubmit={handleAddBranch} className="space-y-6 text-sm">
          <div>
            <label htmlFor="add-branch-name" className="block font-semibold text-gray-700 mb-1.5">Branch Name <span className="text-red-500">*</span></label>
            <Input id="add-branch-name" required value={addForm.branchName} onChange={e => setAddForm({ ...addForm, branchName: e.target.value })} placeholder="e.g. Main Branch" />
          </div>
          <div>
            <label htmlFor="add_branch_company" className="block font-semibold text-gray-700 mb-1.5">Company <span className="text-red-500">*</span></label>
            <SearchableSelect
              id="add_branch_company"
              value={addForm.company}
              onChange={(_, val) => setAddForm({ ...addForm, company: val })}
              options={[
                { value: '', label: 'Select Company' },
                ...companies.map((company) => ({ value: company.name, label: company.name }))
              ]}
              placeholder="Select Company"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="add-invoice-prefix" className="block font-semibold text-gray-700 mb-1.5">Invoice Prefix <span className="text-red-500">*</span></label>
              <Input id="add-invoice-prefix" required value={addForm.invoicePrefix} onChange={e => setAddForm({ ...addForm, invoicePrefix: e.target.value })} />
            </div>
            <div>
              <label htmlFor="add-aggregator-prefix" className="block font-semibold text-gray-700 mb-1.5">Aggregator Prefix <span className="text-red-500">*</span></label>
              <Input id="add-aggregator-prefix" required value={addForm.aggregatorPrefix} onChange={e => setAddForm({ ...addForm, aggregatorPrefix: e.target.value })} />
            </div>
          </div>
          <div>
            <label htmlFor="add-tax-id" className="block font-semibold text-gray-700 mb-1.5">Tax ID (Optional)</label>
            <Input id="add-tax-id" value={addForm.taxId} onChange={e => setAddForm({ ...addForm, taxId: e.target.value })} />
          </div>
          <div>
            <label htmlFor="add-branch-address" className="block font-semibold text-gray-700 mb-1.5">Address (Optional)</label>
            <Input id="add-branch-address" value={addForm.address} onChange={e => setAddForm({ ...addForm, address: e.target.value })} />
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

export default BranchPage;
