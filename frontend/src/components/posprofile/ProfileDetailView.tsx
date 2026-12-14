import React from 'react';
import { ArrowLeft, Edit2, Printer, Save, Settings2, Shield } from 'lucide-react';
import { Button, Card, SegmentedControl } from '@trevo/ui';
import { DetailsTab, PrintSettingsTab, UsersPaymentsTab } from './ProfileTabs';
import type { DetailTab, PosProfileForm, PosProfileOptions, PosProfileRecord } from './profileTypes';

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
        {tab === 'details' && <DetailsTab form={form} setProfileForm={setProfileForm} options={options} isEditMode={isEditMode} />}

        {/* PRINT SETTINGS TAB */}
        {tab === 'print_settings' && <PrintSettingsTab form={form} setProfileForm={setProfileForm} isEditMode={isEditMode} />}

        {/* USERS & PAYMENTS TAB */}
        {tab === 'users_payments' && <UsersPaymentsTab form={form} setProfileForm={setProfileForm} options={options} isEditMode={isEditMode} getRowKey={getRowKey} />}
      </form>
    </Card>
  </div>
);
