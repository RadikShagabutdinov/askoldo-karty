import type { ReactNode } from 'react';

export function Back({ path, children, className }: { path: string; children: ReactNode; className?: string }) {
  return <a className={className ? 'back ' + className : 'back'} href={'#' + path}>← {children}</a>;
}

export function Row({ path, title, detail }: { path: string; title: string; detail?: ReactNode }) {
  return <a className="list-row" href={'#' + path}>
    <span>{title}{detail && <small>{detail}</small>}</span><span aria-hidden="true">›</span>
  </a>;
}
