import React from 'react';
import { ArrowLeft, Edit2, Save } from 'lucide-react';
import { Button, Card, SkeletonRows } from '@trevo/ui';
import { BranchInfoSection, MenuSection, OrderTypeMenuSection, ReservationSection, RestaurantInfoSection, RoomSection } from './BranchSections';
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
        <BranchInfoSection branchForm={branchForm} setBranchForm={setBranchForm} isEditMode={isEditMode} />
        <RestaurantInfoSection restaurantForm={restaurantForm} setRestaurantForm={setRestaurantForm} restaurantData={restaurantData} isEditMode={isEditMode} />
        <MenuSection restaurantForm={restaurantForm} setRestaurantForm={setRestaurantForm} restaurantData={restaurantData} menus={menus} rooms={rooms} isEditMode={isEditMode} getRowKey={getRowKey} />
        <RoomSection restaurantForm={restaurantForm} setRestaurantForm={setRestaurantForm} restaurantData={restaurantData} rooms={rooms} isEditMode={isEditMode} />
        <OrderTypeMenuSection restaurantForm={restaurantForm} setRestaurantForm={setRestaurantForm} restaurantData={restaurantData} menus={menus} isEditMode={isEditMode} getRowKey={getRowKey} />
        <ReservationSection branchForm={branchForm} setBranchForm={setBranchForm} isEditMode={isEditMode} />
      </Card>
    )}
  </div>
);
