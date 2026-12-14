import React from 'react';
import { Button, Input } from '@trevo/ui';
import { SearchableSelect } from '../common/SearchableSelect';
import type { CompanyOption } from './branchTypes';

export interface AddBranchValues {
  branchName: string;
  company: string;
  invoicePrefix: string;
  aggregatorPrefix: string;
  taxId: string;
  address: string;
}

interface AddBranchFormProps {
  addForm: AddBranchValues;
  setAddForm: React.Dispatch<React.SetStateAction<AddBranchValues>>;
  companies: CompanyOption[];
  saving: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export const AddBranchForm: React.FC<AddBranchFormProps> = ({ addForm, setAddForm, companies, saving, onSubmit, onCancel }) => (
  <form onSubmit={onSubmit} className="space-y-6 text-sm">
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
      <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
      <Button type="submit" disabled={saving} className="bg-primary hover:bg-primary/90 text-white">
        Save
      </Button>
    </div>
  </form>
);
