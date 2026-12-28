let scope = '';
export const storageKey = (key: string) => scope + key;
export function selectStorage(id: string) {
  scope = 'profile:' + id + ':';
}
