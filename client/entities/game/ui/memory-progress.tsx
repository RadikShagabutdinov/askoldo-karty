const labels = { locked: 'Закрыто', viewed: 'Просмотрено', available: 'Доступно · не просмотрено' };

export function memoryProgress(available: boolean, viewedAt: string | null) {
  const status = !available ? 'locked' : viewedAt ? 'viewed' : 'available';
  return { className: 'memory-progress memory-progress-' + status, label: labels[status] };
}

export function MemoryProgress({ available, viewedAt }: { available: boolean; viewedAt: string | null }) {
  const progress = memoryProgress(available, viewedAt);
  return <span className={'memory-progress-badge ' + progress.className} role="status">{progress.label}</span>;
}
