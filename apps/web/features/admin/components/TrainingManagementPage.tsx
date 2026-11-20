"use client";

import { useState } from "react";
import { Layers, GitFork, GraduationCap, BookOpen } from "lucide-react";
import { TrainingTreeManagement } from "./TrainingTreeManagement";
import { TrainingConfigManagement } from "./TrainingConfigManagement";

const tabClass = (active: boolean) => `flex items-center gap-2 px-5 py-2.5 rounded-none text-xs font-bold transition-colors cursor-pointer ${active ? "bg-[#0A3268] text-white" : "text-slate-600 hover:bg-slate-100"}`;
const specialties = [{ code: "RESP", name: "Hô hấp" }, { code: "CARD", name: "Tim mạch" }, { code: "ORTHO", name: "Chấn thương chỉnh hình (CTCH)" }];

export function TrainingManagementPage() {
  const [tab, setTab] = useState<"config" | "tree">("config");
  const [configTab, setConfigTab] = useState<"framework" | "curriculum">("framework");
  const [specialtyTab, setSpecialtyTab] = useState("RESP");
  return <div className="space-y-6">
    <div><h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Khung đào tạo & Cây năng lực</h1><p className="mt-1 text-sm text-slate-500">Quản lý khung năng lực, chương trình đào tạo và cây năng lực theo chuyên ngành.</p></div>
    <div role="tablist" aria-label="Quản lý đào tạo" className="flex flex-wrap gap-2 border-b border-slate-200 bg-white p-2 shadow-xs"><button role="tab" aria-selected={tab === "config"} aria-controls="training-config-panel" id="training-config-tab" className={tabClass(tab === "config")} onClick={() => setTab("config")}><Layers className="h-4 w-4" />Cấu hình Khung đào tạo</button><button role="tab" aria-selected={tab === "tree"} aria-controls="training-tree-panel" id="training-tree-tab" className={tabClass(tab === "tree")} onClick={() => setTab("tree")}><GitFork className="h-4 w-4" />Cây năng lực</button></div>
    {tab === "config" ? <section role="tabpanel" id="training-config-panel" aria-labelledby="training-config-tab" className="space-y-6">
      <div role="tablist" aria-label="Loại khung đào tạo" className="flex flex-wrap gap-2 border-b border-slate-200 bg-white p-2 shadow-xs"><button role="tab" aria-selected={configTab === "framework"} aria-controls="training-content-panel" id="training-framework-tab" className={tabClass(configTab === "framework")} onClick={() => setConfigTab("framework")}><GraduationCap className="h-4 w-4" />Khung năng lực BSNT</button><button role="tab" aria-selected={configTab === "curriculum"} aria-controls="training-content-panel" id="training-curriculum-tab" className={tabClass(configTab === "curriculum")} onClick={() => setConfigTab("curriculum")}><BookOpen className="h-4 w-4" />Khung chương trình BSNT</button></div>
      <div role="tabpanel" id="training-content-panel" aria-labelledby={configTab === "framework" ? "training-framework-tab" : "training-curriculum-tab"}><TrainingConfigManagement key={configTab} kind={configTab} /></div>
    </section> : <section role="tabpanel" id="training-tree-panel" aria-labelledby="training-tree-tab" className="space-y-6">
      <div role="tablist" aria-label="Chuyên ngành cây năng lực" className="flex flex-wrap gap-2 border-b border-slate-200 bg-white p-2 shadow-xs">
        {specialties.map(specialty => <button key={specialty.code} role="tab" id={`tree-tab-${specialty.code}`} aria-controls={`tree-panel-${specialty.code}`} aria-selected={specialtyTab === specialty.code} className={tabClass(specialtyTab === specialty.code)} onClick={() => setSpecialtyTab(specialty.code)}><GitFork className="h-4 w-4" />{specialty.name}</button>)}
      </div>
      {specialties.filter(specialty => specialty.code === specialtyTab).map(specialty => <div key={specialty.code} role="tabpanel" id={`tree-panel-${specialty.code}`} aria-labelledby={`tree-tab-${specialty.code}`} className="border border-slate-200 bg-white p-4 sm:p-6"><TrainingTreeManagement specialty={specialty.code} specialtyName={specialty.name} /></div>)}
    </section>}
  </div>;
}
