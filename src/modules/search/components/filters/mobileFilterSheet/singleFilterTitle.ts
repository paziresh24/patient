/** Title of the small sheet a top chip opens (the full filter list keeps the backend titles). Kept apart so importing it never pulls the sheet code. */
export const singleFilterTitle = (name: string, backendFilters: any[] = []) => {
  if (name === 'category') return 'تخصص‌ها';
  if (name === 'freeturn') return 'اولین نوبت خالی';
  return backendFilters.find(f => f.name === name)?.title ?? 'فیلتر';
};
