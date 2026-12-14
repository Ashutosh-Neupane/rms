import React from 'react';
import { Button, Input } from '@trevo/ui';
import { CourseIconPicker } from './CourseIconPicker';

interface CourseFormProps {
  name: string;
  onName: (name: string) => void;
  icon: string;
  onIcon: (icon: string) => void;
  saving: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export const CourseForm: React.FC<CourseFormProps> = ({ name, onName, icon, onIcon, saving, onSubmit, onCancel }) => (
  <form onSubmit={onSubmit} className="space-y-5 text-sm">
    <div>
      <label htmlFor="new-course-name" className="block font-semibold text-gray-700 mb-1.5">Course Name <span className="text-red-500">*</span></label>
      <Input
        id="new-course-name"
        value={name}
        onChange={(e) => onName(e.target.value)}
        required
        className="font-medium"
      />
    </div>

    <div>
      <span className="block font-semibold text-gray-700 mb-1.5">Icon</span>
      <CourseIconPicker value={icon} onChange={onIcon} courseName={name} />
      <p className="mt-1.5 text-xs text-gray-500">Shown on the POS and the QR menu.</p>
    </div>

    <div className="pt-6 flex justify-end gap-3 border-t mt-8 border-gray-100">
      <Button type="button" variant="outline" onClick={onCancel} className="font-semibold" disabled={saving}>Cancel</Button>
      <Button type="submit" disabled={saving} className="bg-primary hover:bg-primary/90 text-white font-semibold shadow-xs flex items-center gap-2">
        Create Course
      </Button>
    </div>
  </form>
);
