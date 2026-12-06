export function switchStatusLabel(status: string): string {
  if (status === 'connected') return 'Connected';
  if (status === 'failed') return 'Failed';
  return 'Not connected';
}
