export function Availability({ available }: { available: boolean }) {
  return available ? 'Доступно' : 'Закрыто';
}
