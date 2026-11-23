"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { CAResultResponse, CAInteractionItem, CASessionDetailResponse } from "../types/mini-cex.types";

interface TeacherReviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: CASessionDetailResponse;
  result: CAResultResponse | null;
  interactions: CAInteractionItem[];
  onResultUpdated?: (updated: CAResultResponse) => void;
}

export function TeacherReviewModal({ open, onOpenChange, session, result, interactions }: TeacherReviewModalProps) {
  const [tab, setTab] = useState<"form" | "interactions">("form");
  const form = session.assessment_type === "CBD" ? result?.cbd_form : result?.minicex_form;
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="w-[95vw] sm:max-w-4xl max-h-[90vh] overflow-y-auto bg-white p-6">
      <DialogHeader><DialogTitle>Xem kết quả {session.assessment_type}</DialogTitle></DialogHeader>
      <div className="flex gap-2">
        <Button variant={tab === "form" ? "default" : "outline"} onClick={() => setTab("form")}>Form đánh giá</Button>
        <Button variant={tab === "interactions" ? "default" : "outline"} onClick={() => setTab("interactions")}>Nhật ký tương tác</Button>
      </div>
      {tab === "form" ? <div className="space-y-3">
        <p className="text-sm text-slate-500">Form biểu đạt kết quả đánh giá theo năng lực.</p>
        {!form && <p className="text-sm">Chưa có kết quả đánh giá.</p>}
        {form?.sections.map(section => <div key={section.code} className="border border-slate-200 p-3 space-y-1">
          <p className="font-semibold">{section.label}</p>
          <p className="text-sm">{section.status === "ASSESSED"
            ? form.ratings.find(r => r.level === section.level)?.label || section.level
            : "Chưa quan sát"}</p>
          {section.comment && <p className="text-sm text-slate-600">{section.comment}</p>}
        </div>)}
      </div> : <div className="space-y-3">
        {interactions.map(item => <div key={item.id} className="border border-slate-200 p-3">
          <p className="text-xs font-semibold text-slate-500">{item.source_type}</p>
          <p className="whitespace-pre-wrap text-sm">{typeof item.content === "string" ? item.content : JSON.stringify(item.content)}</p>
        </div>)}
      </div>}
    </DialogContent>
  </Dialog>;
}
