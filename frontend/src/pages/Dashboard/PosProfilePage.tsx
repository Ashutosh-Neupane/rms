import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { Plus, Layers } from 'lucide-react';
import { Button, showToast, PageHeader, EmptyState, SkeletonRows } from '@trevo/ui';
import { createProfile, loadProfileDetails, loadProfileOptions, loadProfiles, normalizeProfileForm, saveProfile } from '../../services/posProfiles';
import SideDrawer from '../../components/layout/SideDrawer';
import { AddProfileForm } from '../../components/posprofile/AddProfileForm';
import { ProfileDetailView } from '../../components/posprofile/ProfileDetailView';
import { ProfileTable } from '../../components/posprofile/ProfileTable';
import { createEmptyProfileForm, type DetailTab, type PosProfileForm, type PosProfileOptions, type PosProfileRecord } from '../../components/posprofile/profileTypes';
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
      const loaded = await loadProfileOptions();
      if (isCurrent()) setOptions(loaded);
    } catch (e) {
      console.error('Failed to load options', e);
    }
  }, []);

  const handleAddProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createProfile(addForm);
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
      const records = await loadProfiles(activeBranchId);
      if (isCurrent()) setProfiles(records);
    } catch {
      if (isCurrent()) setProfiles([]);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [activeBranchId]);

  const fetchProfileDetails = async (profileName: string) => {
    try {
      const { profile, form } = await loadProfileDetails(profileName);
      setSelectedProfile(profile);
      setProfileForm(form);
      originalProfileForm.current = form;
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

    if (JSON.stringify(normalizeProfileForm(originalProfileForm.current)) === JSON.stringify(normalizeProfileForm(profileForm))) {
      showToast.warning('No changes in document');
      return;
    }

    setSaving(true);
    try {
      await saveProfile(selectedProfile.name, profileForm);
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
