export function go(path: string) {
  location.hash = path;
}

export function partyPath(id: string) {
  return '/parties/' + id;
}
