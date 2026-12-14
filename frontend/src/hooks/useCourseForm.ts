import { useRef, useState } from 'react';
import { showToast } from '@trevo/ui';
import { parseFrappeError } from '@trevo/core';
import { createCourse, setCourseIcon, type CourseRecord } from '../services/menu';

interface Deps {
  availableCourses: CourseRecord[];
  setAvailableCourses: React.Dispatch<React.SetStateAction<CourseRecord[]>>;
  fetchCourses: () => Promise<void>;
}

/** State of the add course form and of the Courses list (its open icon grid). */
export function useCourseForm({ availableCourses, setAvailableCourses, fetchCourses }: Deps) {
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseIcon, setNewCourseIcon] = useState('');
  const [savingCourse, setSavingCourse] = useState<boolean>(false);
  /** The Add course form was opened from the dish form (go back there after). */
  const returnToAddItemFromCourse = useRef(false);
  /** The Add course form was opened from the Courses list (go back there after). */
  const courseFromList = useRef(false);
  /** Course whose icon grid is open in the Courses drawer. */
  const [iconCourse, setIconCourse] = useState<string | null>(null);

  const startAdd = (fromAddItem: boolean) => {
    setNewCourseName('');
    setNewCourseIcon('');
    returnToAddItemFromCourse.current = fromAddItem;
  };

  /** Saves the course. `onCreated` is told its name when the dish form asked for it, else `onDone` runs. */
  const handleSaveCourse = async (e: React.FormEvent, onCreatedForDish: (name: string) => void, onDone: () => void) => {
    e.preventDefault();
    if (!newCourseName.trim()) return;
    const createdCourse = newCourseName.trim();
    setSavingCourse(true);
    try {
      await createCourse(createdCourse, newCourseIcon);
      await fetchCourses();
      showToast.success('Course saved');
      if (returnToAddItemFromCourse.current) {
        returnToAddItemFromCourse.current = false;
        onCreatedForDish(createdCourse);
      } else {
        onDone();
      }
    } catch (err) {
      console.error('Failed to create Course', err);
      showToast.error('Failed to save course');
    } finally {
      setSavingCourse(false);
    }
  };

  const saveCourseIcon = async (course: string, icon: string) => {
    const before = availableCourses;
    setAvailableCourses((cur) => cur.map((c) => (c.name === course ? { ...c, icon } : c)));
    try {
      await setCourseIcon(course, icon);
    } catch (err) {
      setAvailableCourses(before);
      showToast.error(parseFrappeError(err, 'Could not change the icon'));
    }
  };

  return {
    newCourseName, setNewCourseName, newCourseIcon, setNewCourseIcon, savingCourse,
    returnToAddItemFromCourse, courseFromList, iconCourse, setIconCourse,
    startAdd, handleSaveCourse, saveCourseIcon,
  };
}
