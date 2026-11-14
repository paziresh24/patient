/** Title of the small sheet a top chip opens (the full filter list keeps the backend titles). Kept apart so importing it never pulls the sheet code. */
export const singleFilterTitle = (name: string, backendFilters: any[] = []) => {
  if (name === 'sortBy') return 'مرتب‌سازی';
  if (name === 'gender') return 'جنسیت';
  if (name === 'freeturn') return 'اولین نوبت خالی';
  return backendFilters.find(f => f.name === name)?.title ?? 'فیلتر';
};

/** A list long enough to get a search box (neighbourhoods): its sheet opens tall, so the rows stay visible above the keyboard. */
export const LONG_LIST_FROM = 8;
export const isLongListFilter = (name: string, backendFilters: any[] = []) => {
  const f = backendFilters.find(i => i.name === name);
  return f?.type === 'radio' && (f.items?.length ?? 0) >= LONG_LIST_FROM;
};
