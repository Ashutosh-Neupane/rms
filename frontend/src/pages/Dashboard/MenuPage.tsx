import React, { useState, useRef } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { Plus } from 'lucide-react';
import { Button, Spinner, showToast } from '@trevo/ui';
import { parseFrappeError } from '@trevo/core';
import { CourseForm } from '../../components/menu/CourseForm';
import { MenuToolbar } from '../../components/menu/MenuToolbar';
import { NoMenuItems } from '../../components/menu/NoMenuItems';
import { CourseChips, CourseList, MenuItemGrid, MenuItemTable, type MenuItemRecord } from '../../components/menu/MenuItemViews';
import SideDrawer from '../../components/layout/SideDrawer';
import { RecipeEditor } from '../../components/stock/RecipeEditor';
import type { DishRecipe } from '../../services/stock';
import { DishForm } from '../../components/menu/DishForm';
import { MenuForm } from '../../components/menu/MenuForm';
import { emptyNewItem, emptyNewMenu, type DrawerMode, type MenuItemRow, type VariantRow } from '../../components/menu/menuTypes';
import { useMenuData } from '../../hooks/useMenuData';
import {
  addDishToMenu, createCourse, createDishItem, createMenu, loadDishVariants, resolveBulkRows, setCourseIcon, updateDish, uploadImageFile,
  type BulkRow,
} from '../../services/menu';

export const MenuPage: React.FC = () => {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const {
    menus, selectedMenu, setSelectedMenu, availableCourses, setAvailableCourses, items, loading, branchOptions, allItems,
    fetchMenus, fetchMenuItems, fetchCourses, fetchAllItems,
  } = useMenuData(activeBranchId);
  /** The Add course form was opened from the Courses list (go back there after). */
  const courseFromList = useRef(false);
  /** Course whose icon grid is open in the Courses drawer. */
  const [iconCourse, setIconCourse] = useState<string | null>(null);

  const [search, setSearch] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [drawerMode, setDrawerMode] = useState<DrawerMode>('none');
  const [editingItem, setEditingItem] = useState<MenuItemRecord | null>(null);

  // Saving state for three handlers
  const [savingItem, setSavingItem] = useState<boolean>(false);
  const [savingMenu, setSavingMenu] = useState<boolean>(false);
  const [savingCourse, setSavingCourse] = useState<boolean>(false);
  const [recipeDish, setRecipeDish] = useState<DishRecipe | null>(null);
  const [recipeVersion, setRecipeVersion] = useState(0);
  const [variantRows, setVariantRows] = useState<VariantRow[]>([]);
  const variantsDirty = useRef(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const [variantsLoading, setVariantsLoading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState<boolean>(false);

  // Add/Edit item, add menu and add course form state
  const [newItem, setNewItem] = useState(emptyNewItem);
  const [newMenu, setNewMenu] = useState(emptyNewMenu);
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseIcon, setNewCourseIcon] = useState('');
  const returnToAddItemFromCourse = useRef(false);
  const [newMenuRows, setNewMenuRows] = useState<MenuItemRow[]>([]);
  const [creatingItemForRowIndex, setCreatingItemForRowIndex] = useState<number | null>(null);

  const createEmptyRow = (): MenuItemRow => ({
    id: `row-${Math.random().toString(36).substr(2, 9)}`,
    item: '',
    item_name: '',
    price: '',
  });

  const defaultTargetMenu = selectedMenu === 'all' ? (menus[0]?.name || '') : selectedMenu;

  const openAddItemDrawer = () => {
    setEditingItem(null);
    setVariantRows([]);
    variantsDirty.current = false;
    setNewItem({ ...emptyNewItem(), target_menu: defaultTargetMenu });
    setDrawerMode('add-item');
  };

  const openEditItemDrawer = (item: MenuItemRecord) => {
    setEditingItem(item);
    const matchedItem = allItems.find(i => i.name === item.item);
    const initialImage = item.image || matchedItem?.image || '';
    let initialImageName = '';
    if (initialImage) {
      initialImageName = initialImage.split('/').pop()?.split('?')[0] || 'attached_image.png';
      if (initialImageName.startsWith('data:')) initialImageName = 'image.png';
    }

    setNewItem({
      ...emptyNewItem(),
      item_name: item.item_name || '',
      rate: item.rate?.toString() || '',
      course: item.course || '',
      image: initialImage,
      image_name: initialImageName,
      target_menu: defaultTargetMenu,
      special_dish: !!item.special_dish,
      disabled: !!item.disabled,
      food_type: matchedItem?.custom_food_type || '',
      prep_time: matchedItem?.custom_prep_time ? String(matchedItem.custom_prep_time) : '',
      description: matchedItem?.custom_guest_description || '',
    });
    setDrawerMode('edit-item');

    setVariantRows([]);
    variantsDirty.current = false;
    const menuForItem = selectedMenu === 'all' ? menus[0]?.name : selectedMenu;
    if (menuForItem && item.item) {
      setVariantsLoading(true);
      loadDishVariants(menuForItem, item.item)
        .then(setVariantRows)
        .catch(() => setVariantRows([]))
        .finally(() => setVariantsLoading(false));
    }
  };

  const getItemImage = (item: MenuItemRecord): string | undefined => {
    if (item.image) return item.image;
    const matched = allItems.find(i => i.name === item.item);
    return matched?.image || undefined;
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showToast.error('Image size must be under 5MB');
      return;
    }

    setUploadingImage(true);
    try {
      const fileUrl = await uploadImageFile(file);
      setNewItem(prev => ({ ...prev, image: fileUrl, image_name: file.name }));
      showToast.success('Image uploaded successfully');
    } catch (err: unknown) {
      console.error('Failed to upload image', err);
      showToast.error(`Failed to upload image: ${parseFrappeError(err, 'Server error')}`);
      e.target.value = '';
    } finally {
      setUploadingImage(false);
    }
  };

  const openAddMenuDrawer = () => {
    setNewMenu({ ...emptyNewMenu(), branch: activeBranchId !== 'all' ? activeBranchId : '' });
    setNewMenuRows([createEmptyRow()]);
    setCreatingItemForRowIndex(null);
    setDrawerMode('add-menu');
  };

  const openAddCourseDrawer = (fromAddItem = false) => {
    setNewCourseName('');
    setNewCourseIcon('');
    returnToAddItemFromCourse.current = fromAddItem;
    setDrawerMode('add-course');
  };

  const closeDrawer = () => {
    if (drawerMode === 'add-course' && !returnToAddItemFromCourse.current && courseFromList.current) {
      courseFromList.current = false;
      setDrawerMode('courses');
    } else if (returnToAddItemFromCourse.current) {
      returnToAddItemFromCourse.current = false;
      setDrawerMode('add-item');
    } else if (creatingItemForRowIndex !== null) {
      setCreatingItemForRowIndex(null);
      setDrawerMode('add-menu');
    } else {
      setDrawerMode('none');
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.item_name || !newItem.rate) return;
    if (creatingItemForRowIndex === null && !newItem.target_menu) return;

    // Ensure image is a valid URL and not raw base64 data
    const image = newItem.image ? newItem.image.trim() : '';
    if (image.startsWith('data:') || image.startsWith('blob:')) {
      showToast.error('Invalid image data. Please upload the image again.');
      return;
    }

    setSavingItem(true);
    let course = newItem.course;
    try {
      // If adding a new course inline, create it first
      if (newItem.is_adding_new_course && newItem.new_course_name.trim()) {
        try {
          await createCourse(newItem.new_course_name.trim());
          course = newItem.new_course_name.trim();
          await fetchCourses();
        } catch (err) {
          console.error('Failed to create course', err);
        }
      }

      if (editingItem) {
        const updated = await updateDish(editingItem, newItem, course, image, variantRows, variantsDirty.current);
        if (!updated) {
          showToast.error('Could not find the item to update');
          return;
        }
      } else {
        const itemCode = await createDishItem(newItem, course, image);
        await fetchAllItems();
        if (creatingItemForRowIndex !== null) {
          setNewMenuRows((rows) => rows.map((row, i) => (i === creatingItemForRowIndex
            ? { ...row, item: itemCode, item_name: newItem.item_name, price: parseFloat(newItem.rate) || 0 }
            : row)));
          setCreatingItemForRowIndex(null);
          setDrawerMode('add-menu');
        } else {
          await addDishToMenu(itemCode, newItem, course, image, variantRows, variantsDirty.current);
        }
      }

      // Refresh both allItems and menu items so the list shows the new, replaced or removed photo at once
      await Promise.all([
        fetchAllItems(),
        creatingItemForRowIndex === null ? fetchMenuItems(selectedMenu) : Promise.resolve(),
      ]);

      showToast.success('Item saved');
      if (creatingItemForRowIndex === null) closeDrawer();
    } catch (err) {
      console.error('Failed to save Item', err);
      showToast.error(parseFrappeError(err, 'Failed to save item'));
    } finally {
      setSavingItem(false);
    }
  };

  const handleSaveMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMenu.menu_name || !newMenu.branch) {
      showToast.error('Menu Name and Branch are required fields');
      return;
    }
    const validRows = newMenuRows.filter(r => r.item);
    if (validRows.length === 0) {
      showToast.error('Please add at least one item to the menu');
      return;
    }

    setSavingMenu(true);
    try {
      await createMenu(newMenu, validRows, allItems);
      await fetchMenus();
      setSelectedMenu(newMenu.menu_name);
      showToast.success('Menu saved');
      closeDrawer();
    } catch (err) {
      console.error('Failed to create Trevo Menu', err);
      showToast.error('Failed to save menu');
    } finally {
      setSavingMenu(false);
    }
  };

  const handleBulkUploadParsed = async (parsedRows: BulkRow[]) => {
    showToast.info('Processing uploaded items...');
    try {
      const { rows, createdCount } = await resolveBulkRows(parsedRows, allItems, newMenuRows, availableCourses);
      await Promise.all([fetchAllItems(), fetchCourses()]);
      setNewMenuRows([...newMenuRows.filter(r => r.item), ...rows]);
      showToast.success(
        createdCount > 0
          ? `Successfully processed ${parsedRows.length} items (${createdCount} new items created).`
          : `Successfully processed ${parsedRows.length} items.`,
      );
    } catch (err) {
      console.error('Error processing bulk upload', err);
      showToast.error('Failed to process some uploaded items');
    }
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseName.trim()) return;
    const createdCourse = newCourseName.trim();
    setSavingCourse(true);
    try {
      await createCourse(createdCourse, newCourseIcon);
      await fetchCourses();
      showToast.success('Course saved');
      if (returnToAddItemFromCourse.current) {
        setNewItem(prev => ({ ...prev, course: createdCourse }));
        returnToAddItemFromCourse.current = false;
        setDrawerMode('add-item');
      } else {
        closeDrawer();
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

  const filteredItems = items.filter((item) => {
    const matchesSearch = (item.item_name || item.item || '').toLowerCase().includes(search.toLowerCase());
    const matchesGroup = categoryFilter === 'all' || item.course === categoryFilter;
    return matchesSearch && matchesGroup;
  });

  // Courses in the order dishes appear on the menu, then any course without dishes yet.
  const categories = Array.from(
    new Set([
      ...(items.map((i) => i.course).filter(Boolean) as string[]),
      ...availableCourses.map((c) => c.name),
    ])
  );

  const drawerTitle =
    drawerMode === 'add-item' ? 'Add Menu Item'
    : drawerMode === 'edit-item' ? 'Edit Menu Item'
    : drawerMode === 'add-menu' ? 'Add New Menu'
    : drawerMode === 'add-course' ? 'Add New Course'
    : drawerMode === 'courses' ? 'Courses'
    : '';

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto">

      <MenuToolbar
        menus={menus}
        selectedMenu={selectedMenu}
        onSelectMenu={setSelectedMenu}
        viewMode={viewMode}
        onViewMode={setViewMode}
        search={search}
        onSearch={setSearch}
        onCourses={() => setDrawerMode('courses')}
        onAddMenu={openAddMenuDrawer}
        onAddItem={openAddItemDrawer}
      />

      <CourseChips items={items} categories={categories} value={categoryFilter} onChange={setCategoryFilter} />

      {/* Content Area */}
      {loading ? (
        <div className="py-24 flex items-center justify-center bg-white rounded-xl border border-gray-100 shadow-sm">
          <Spinner className="w-8 h-8 text-primary" />
        </div>
      ) : filteredItems.length === 0 ? (
        <NoMenuItems filtered={!!search || categoryFilter !== 'all'} canAdd={menus.length > 0} onAdd={openAddItemDrawer} />
      ) : viewMode === 'grid' ? (
        <MenuItemGrid items={filteredItems} courses={availableCourses} imageOf={getItemImage} onEdit={openEditItemDrawer} />
      ) : (
        <MenuItemTable items={filteredItems} courses={availableCourses} imageOf={getItemImage} onEdit={openEditItemDrawer} />
      )}

      {/* Add/Edit Item Drawer — fields in order of use; rarely used ones under "More options". */}
      <SideDrawer
        isOpen={drawerMode === 'add-item' || drawerMode === 'edit-item'}
        onClose={closeDrawer}
        title={drawerTitle}
        size="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={closeDrawer} disabled={savingItem}>Cancel</Button>
            <Button type="submit" form="dish-form" disabled={savingItem}>
              {savingItem ? 'Saving…' : editingItem ? 'Save changes' : 'Create dish'}
            </Button>
          </div>
        }
      >
        <DishForm
          branch={activeBranchId}
          newItem={newItem}
          setNewItem={setNewItem}
          editingItem={editingItem}
          menus={menus}
          availableCourses={availableCourses}
          creatingItemForRowIndex={creatingItemForRowIndex}
          photoInput={photoInput}
          uploadingImage={uploadingImage}
          onImageFileChange={handleImageFileChange}
          variantRows={variantRows}
          setVariantRows={setVariantRows}
          variantsDirty={variantsDirty}
          variantsLoading={variantsLoading}
          recipeVersion={recipeVersion}
          onEditRecipe={setRecipeDish}
          onAddCourse={() => openAddCourseDrawer(true)}
          onSubmit={handleSaveItem}
        />
      </SideDrawer>

      {/* Add New Menu Drawer */}
      <SideDrawer
        isOpen={drawerMode === 'add-menu'}
        onClose={closeDrawer}
        title="Add New Menu"
      >
        <MenuForm
          newMenu={newMenu}
          setNewMenu={setNewMenu}
          isMultiBranch={isMultiBranch}
          branchOptions={branchOptions}
          newMenuRows={newMenuRows}
          setNewMenuRows={setNewMenuRows}
          allItems={allItems}
          createEmptyRow={createEmptyRow}
          saving={savingMenu}
          onCreateDishForRow={(index) => {
            setCreatingItemForRowIndex(index);
            setNewItem(emptyNewItem());
            setDrawerMode('add-item');
          }}
          onBulkUploadParsed={handleBulkUploadParsed}
          onSubmit={handleSaveMenu}
          onCancel={closeDrawer}
        />
      </SideDrawer>

      {/* Courses: every course with its icon */}
      <SideDrawer isOpen={drawerMode === 'courses'} onClose={closeDrawer} title="Courses">
        <div className="space-y-3 text-sm">
          <p className="text-gray-500">Courses group dishes on the POS and the QR menu. Tap Change icon to pick a different picture.</p>
          <CourseList courses={availableCourses} items={items} openCourse={iconCourse} onToggle={setIconCourse} onIcon={saveCourseIcon} />
        </div>
        <div className="mt-6 flex justify-end">
          <Button type="button" onClick={() => { openAddCourseDrawer(false); courseFromList.current = true; }}>
            <Plus className="mr-1 h-4 w-4" /> Add course
          </Button>
        </div>
      </SideDrawer>

      {/* Add New Course Drawer */}
      <SideDrawer
        isOpen={drawerMode === 'add-course'}
        onClose={closeDrawer}
        title="Add New Course"
      >
        <CourseForm
          name={newCourseName}
          onName={setNewCourseName}
          icon={newCourseIcon}
          onIcon={setNewCourseIcon}
          saving={savingCourse}
          onSubmit={handleSaveCourse}
          onCancel={closeDrawer}
        />
      </SideDrawer>

      {recipeDish && (
        <RecipeEditor
          branch={activeBranchId}
          item={recipeDish.item}
          name={recipeDish.name}
          price={recipeDish.price}
          onClose={() => setRecipeDish(null)}
          onSaved={() => {
            setRecipeDish(null);
            setRecipeVersion((v) => v + 1);
          }}
        />
      )}
    </div>
  );
};

export default MenuPage;
