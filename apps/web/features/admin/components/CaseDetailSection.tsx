import { ReactNode } from "react";

export function CaseDetailSection({ title, className, children }: {
  title: string; className: string; children: ReactNode;
}) {
  return <details className={className} onInvalidCapture={(event) => { event.currentTarget.open = true; }}>
    <summary className="cursor-pointer text-sm font-bold text-slate-800 focus-visible:outline-2 focus-visible:outline-blue-600">{title}</summary>
    <div className="space-y-3 pt-3">{children}</div>
  </details>;
}
