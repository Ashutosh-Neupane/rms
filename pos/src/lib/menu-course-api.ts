import { call } from '@trevo/core';

export interface MenuCourse {
  name: string;
  label: string;
  icon?: string;
}

export interface MenuCourseResponse {
  message: MenuCourse[];
}


export async function getMenuCourses(): Promise<MenuCourse[]> {
  const response = await call.get<MenuCourseResponse>(
    'trevo.trevo_pos.api.getMenuCourses'
  );
  return response.message;
}