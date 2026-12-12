"use client";

import { ChevronLeft, ChevronRight, LayoutGrid, List } from "lucide-react";
import { Button } from "@/components/ui/button";

export const STUDIO_PAGE_SIZE = 12;
export const studioInputClass = "h-9 w-full min-w-0 rounded-none border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#0A3268] focus:ring-2 focus:ring-blue-100";
export const studioButtonClass = "h-8 rounded-none border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50";

export function SpecialtyLabel({name, code}: {name?: string | null; code?: string | null}) {
  const color = code === "CARD" ? "bg-rose-500" : code === "RESP" ? "bg-sky-500" : code === "ORTHO" ? "bg-emerald-600" : "bg-slate-400";
  return <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-slate-700">
    <span className={`size-2 shrink-0 rounded-full ${color}`} aria-hidden="true" />
    <span className="truncate" title={name || "Chưa gán chuyên ngành"}>{name || "Chưa gán chuyên ngành"}</span>
  </span>;
}

export function CatalogViewToggle({value, onChange}: {value: "grid" | "list"; onChange: (value: "grid" | "list") => void}) {
  return <div role="group" aria-label="Kiểu hiển thị" className="inline-flex border border-slate-200 bg-white p-0.5">
    {([{value: "grid", label: "Thẻ", icon: LayoutGrid}, {value: "list", label: "Danh sách", icon: List}] as const).map(item => <Button
      key={item.value} variant="ghost" aria-pressed={value === item.value} onClick={() => onChange(item.value)}
      className={`h-8 gap-1.5 rounded-none px-2.5 text-xs ${value === item.value ? "bg-[#0A3268] text-white hover:bg-[#0A3268] hover:text-white" : "text-slate-600 hover:bg-slate-50"}`}
    ><item.icon className="size-3.5" aria-hidden="true" />{item.label}</Button>)}
  </div>;
}

export function CatalogPagination({page, pageSize, total, noun, disabled = false, onChange}: {
  page: number; pageSize: number; total: number; noun: string; disabled?: boolean; onChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const selected = new Set([1, pages, page - 1, page, page + 1]);
  if (page <= 3) {selected.add(2); selected.add(3); selected.add(4);}
  if (page >= pages - 2) {selected.add(pages - 1); selected.add(pages - 2); selected.add(pages - 3);}
  const numbers = [...selected].filter(value => value >= 1 && value <= pages).sort((a, b) => a - b);
  return <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3">
    <p className="text-xs tabular-nums text-slate-500">{total ? `Hiển thị ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} / ${total} ${noun}` : `0 ${noun}`}</p>
    {total > 0 && <nav aria-label={`Phân trang ${noun === "đề" ? "đề OSCE" : "danh sách trạm"}`} className="flex flex-wrap items-center gap-1">
      <Button variant="outline" aria-label="Trang trước" disabled={disabled || page <= 1} onClick={() => onChange(page - 1)} className={`${studioButtonClass} w-8 px-0`}><ChevronLeft className="size-4" aria-hidden="true" /></Button>
      {numbers.map((number, index) => <span key={number} className="inline-flex items-center gap-1">
        {index > 0 && number - numbers[index - 1] > 1 && <span className="px-1 text-xs text-slate-400" aria-hidden="true">…</span>}
        <Button variant="outline" aria-label={`Trang ${number}`} aria-current={page === number ? "page" : undefined} disabled={disabled} onClick={() => onChange(number)}
          className={`${studioButtonClass} min-w-8 px-2 tabular-nums ${page === number ? "border-[#0A3268] bg-[#0A3268] text-white hover:bg-[#0A3268] hover:text-white" : ""}`}>{number}</Button>
      </span>)}
      <Button variant="outline" aria-label="Trang sau" disabled={disabled || page >= pages} onClick={() => onChange(page + 1)} className={`${studioButtonClass} w-8 px-0`}><ChevronRight className="size-4" aria-hidden="true" /></Button>
      <span className="ml-2 text-xs tabular-nums text-slate-500">Trang {page} / {pages}</span>
    </nav>}
  </footer>;
}
