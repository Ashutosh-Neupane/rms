import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { Plus, Store } from 'lucide-react';
import { Button, showToast, PageHeader, EmptyState, SkeletonRows } from '@trevo/ui';
import { call, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { aggregatorService } from '../../services/aggregators';
import { AddAggregatorDialog, AggregatorTable, EditAggregatorDialog, type AggregatorSetting } from '../../components/aggregators/AggregatorParts';

interface BranchAggregatorData {
  custom_aggregator_settings?: AggregatorSetting[];
}

export const AggregatorPage: React.FC = () => {
  const { activeBranchId, branches } = useBranchContext();
  const [aggregators, setAggregators] = useState<AggregatorSetting[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  
  const [isAddOpen, setIsAddOpen] = useState<boolean>(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  const [newAggregatorName, setNewAggregatorName] = useState('');

  const [editForm, setEditForm] = useState<AggregatorSetting>({
    aggregator: '',
    customer: '',
    price_list: '',
    mode_of_payment: '',
    mode_of_payments: ''
  });
  const originalEditForm = useRef<AggregatorSetting>({
    aggregator: '',
    customer: '',
    price_list: '',
    mode_of_payment: '',
    mode_of_payments: ''
  });

  const [priceLists, setPriceLists] = useState<{ name: string }[]>([]);
  const [modesOfPayment, setModesOfPayment] = useState<{ name: string }[]>([]);

  const fetchBranchAggregators = useCallback(async (isCurrent: () => boolean = () => true) => {
    const branchToFetch = activeBranchId === 'all' ? branches[0]?.name : activeBranchId;
    if (!branchToFetch) {
      if (isCurrent()) setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const res = await call<FrappeResponse<BranchAggregatorData>>('frappe.client.get', {
        doctype: 'Branch',
        name: branchToFetch
      });
      if (!isCurrent()) return;
      const record = res.message;
      setAggregators(record.custom_aggregator_settings || []);
    } catch (err) {
      console.error('Failed to fetch aggregators:', err);
      if (isCurrent()) {
        setAggregators([]);
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [activeBranchId, branches]);

  const fetchDropdownOptions = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const [plRes, mopRes] = await Promise.all([
        call<FrappeResponse<Array<{ name: string }>>>('frappe.client.get_list', { doctype: 'Price List', fields: ['name'], limit_page_length: 100 }),
        call<FrappeResponse<Array<{ name: string }>>>('frappe.client.get_list', { doctype: 'Mode of Payment', fields: ['name'], limit_page_length: 100 })
      ]);
      if (isCurrent()) {
        setPriceLists(plRes.message);
        setModesOfPayment(mopRes.message);
      }
    } catch (e) {
      console.error('Failed to load dropdown options:', e);
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (branches.length > 0) {
      void fetchBranchAggregators(() => active);
      void fetchDropdownOptions(() => active);
    } else {
      setLoading(false);
    }
    return () => {
      active = false;
    };
  }, [branches.length, fetchBranchAggregators, fetchDropdownOptions]);

  const handleOpenAddModal = () => {
    setNewAggregatorName('');
    setIsAddOpen(true);
  };

  const handleCreateAggregator = async (e: React.FormEvent) => {
    e.preventDefault();
    const branchToUpdate = activeBranchId === 'all' ? branches[0]?.name : activeBranchId;
    if (!newAggregatorName || !branchToUpdate) return;

    setSaving(true);
    try {
      await aggregatorService.ensureRecords(newAggregatorName);
      const current = await aggregatorService.list(branchToUpdate);
      await aggregatorService.save(branchToUpdate, [
        ...current,
        {
          aggregator: newAggregatorName,
          customer: newAggregatorName,
          price_list: newAggregatorName,
          mode_of_payments: newAggregatorName,
          mode_of_payment: newAggregatorName,
        },
      ]);
      await fetchBranchAggregators();
      await fetchDropdownOptions();
      setIsAddOpen(false);
      setNewAggregatorName('');
      showToast.success('Aggregator created successfully');
    } catch (err: unknown) {
      console.error('Failed to create aggregator:', err);
      showToast.error(`Failed to create aggregator: ${parseFrappeError(err, 'Unexpected error')}`);
    } finally {
      setSaving(false);
    }
  };

  const handleEditAggregator = (item: AggregatorSetting, idx: number) => {
    const aggName = item.aggregator || item.customer || item.name || '';
    const mop = item.mode_of_payments || item.mode_of_payment || '';
    const pl = item.price_list || '';

    setEditingIndex(idx);
    const initialForm = {
      aggregator: aggName,
      customer: aggName,
      price_list: pl,
      mode_of_payment: mop,
      mode_of_payments: mop
    };
    setEditForm(initialForm);
    originalEditForm.current = initialForm;
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingIndex === null) return;
    const branchToUpdate = activeBranchId === 'all' ? branches[0]?.name : activeBranchId;
    if (!branchToUpdate) return;

    if (!editForm.aggregator || !editForm.aggregator.trim()) {
      showToast.error('Aggregator Name is required');
      return;
    }

    const original = {
      aggregator: (originalEditForm.current.aggregator || '').trim(),
      price_list: originalEditForm.current.price_list || '',
      mode_of_payment: originalEditForm.current.mode_of_payment || '',
    };
    const current = {
      aggregator: (editForm.aggregator || '').trim(),
      price_list: editForm.price_list || '',
      mode_of_payment: editForm.mode_of_payment || '',
    };
    if (JSON.stringify(original) === JSON.stringify(current)) {
      showToast.warning('No changes in document');
      return;
    }

    setSaving(true);
    try {
      await aggregatorService.ensureCustomer(editForm.aggregator);
      const list = await aggregatorService.list(branchToUpdate);
      list[editingIndex] = {
        ...list[editingIndex],
        aggregator: editForm.aggregator,
        customer: editForm.aggregator,
        price_list: editForm.price_list || '',
        mode_of_payments: editForm.mode_of_payment || '',
        mode_of_payment: editForm.mode_of_payment || '',
      };
      await aggregatorService.save(branchToUpdate, list);

      showToast.success('Aggregator updated successfully');
      setEditingIndex(null);
      await fetchBranchAggregators();
      await fetchDropdownOptions();
    } catch (err: unknown) {
      console.error('Failed to update aggregator:', err);
      showToast.error(parseFrappeError(err, 'Failed to update aggregator'));
    } finally {
      setSaving(false);
    }
  };

  const hasBranch = branches.length > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Delivery apps"
        description="Foodmandu, Pathao and other apps that send you orders."
        actions={
          <>
          <Button
            onClick={handleOpenAddModal}
            className="gap-1.5"
            disabled={!hasBranch}
          >
            <Plus className="w-4 h-4" />
            <span>Add delivery app</span>
          </Button>
          </>
        }
      />

      {/* List View */}
      {loading ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <SkeletonRows rows={5} />
        </div>
      ) : aggregators.length === 0 ? (
        <EmptyState
          icon={<Store />}
          title="No delivery apps yet"
          text="Add a delivery app to keep its prices and orders separate."
          action={
            <Button onClick={handleOpenAddModal} className="gap-1.5"
            disabled={!hasBranch}>
              <Plus className="w-4 h-4" />
              <span>Add delivery app</span>
            </Button>
          }
        />
      ) : (
        <AggregatorTable aggregators={aggregators} onEdit={handleEditAggregator} />
      )}

      {/* Add Modal */}
      <AddAggregatorDialog
        open={isAddOpen}
        name={newAggregatorName}
        saving={saving}
        onNameChange={setNewAggregatorName}
        onSubmit={handleCreateAggregator}
        onClose={() => setIsAddOpen(false)}
      />

      {/* Edit Modal */}
      <EditAggregatorDialog
        open={editingIndex !== null}
        form={editForm}
        setEditForm={setEditForm}
        priceLists={priceLists}
        modesOfPayment={modesOfPayment}
        saving={saving}
        onSubmit={handleSaveEdit}
        onClose={() => setEditingIndex(null)}
      />
    </div>
  );
};

export default AggregatorPage;
