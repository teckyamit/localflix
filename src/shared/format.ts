/**
 * Shared human-readable formatting helpers (single source of truth).
 */
export function formatByteSize(bytes?: number | null): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, index);
  if (index === 0) return `${Math.round(value)} B`;
  if (index === 1) return `${Math.round(value)} KB`;
  if (index === 2) return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} MB`;
  return `${value.toFixed(2)} ${units[index]}`;
}

export function formatPlural(count: number, singular: string, plural: string = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
