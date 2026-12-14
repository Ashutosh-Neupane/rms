import React from 'react';
import { ArrowLeft, Building2, CalendarClock, Edit2, Map, Plus, Save, UtensilsCrossed, X } from 'lucide-react';
import { Button, Card, Input, SkeletonRows } from '@trevo/ui';
import { Switch } from '../ui/switch';
import { SearchableSelect } from '../common/SearchableSelect';
import type { BranchData, BranchForm, RestaurantData, RestaurantForm } from './branchTypes';

interface BranchDetailViewProps {
  selectedBranch: BranchData;
  branchForm: BranchForm;
  setBranchForm: React.Dispatch<React.SetStateAction<BranchForm>>;
  restaurantForm: RestaurantForm;
  setRestaurantForm: React.Dispatch<React.SetStateAction<RestaurantForm>>;
  restaurantData: RestaurantData | null;
  menus: { name: string; menu_name?: string }[];
  rooms: { name: string; room_name?: string }[];
  isEditMode: boolean;
  setIsEditMode: (on: boolean) => void;
  loading: boolean;
  saving: boolean;
  handleSave: () => void;
  getRowKey: (row: object) => string | number;
  onBack: () => void;
}

/** One branch: opening details, menus per room and order type, reservations. */
export const BranchDetailView: React.FC<BranchDetailViewProps> = ({ selectedBranch, branchForm, setBranchForm, restaurantForm, setRestaurantForm, restaurantData, menus, rooms, isEditMode, setIsEditMode, loading, saving, handleSave, getRowKey, onBack }) => (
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
