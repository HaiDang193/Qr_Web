/** Lower case without Vietnamese accents, so "nguyen" finds "Nguyễn" and "duc" finds "Đức". */
export function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();
}
