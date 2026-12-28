let revision = 0;
export const catalogRevision = () => revision;
export function catalogChanged() {
  revision++;
}
