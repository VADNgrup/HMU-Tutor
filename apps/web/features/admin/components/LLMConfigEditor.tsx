"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/common/Spinner";
import {
  Brain,
  Sparkles,
  Bot,
  Stethoscope,
  MessageSquareQuote,
  Route,
  Activity,
  CheckCircle2,
  XCircle,
  Zap,
  Lock,
  Eye,
  EyeOff,
  Server,
  KeyRound,
  Sliders,
} from "lucide-react";
import { testAdminLLMConnection, LLMTestConnectionResult } from "../services/admin.api";
import { toast } from "sonner";

export interface LLMFunctionConfig {
  inherit_default?: boolean;
  provider: string;
  model_name: string;
  api_key: string;
  base_url: string;
  temperature: number;
  max_tokens: number;
  timeout_seconds: number;
}

export interface LLMProviderConfigMap {
  default: LLMFunctionConfig;
  advisor_chat?: LLMFunctionConfig;
  minicex_patient?: LLMFunctionConfig;
  cbd_exam?: LLMFunctionConfig;
  learning_path?: LLMFunctionConfig;
  [key: string]: LLMFunctionConfig | undefined;
}

const FUNCTION_TABS = [
  {
    id: "default",
    label: "Cấu hình Chung (Default)",
    desc: "Cấu hình nền tảng mặc định cho toàn bộ các dịch vụ nếu không đặt riêng",
    icon: Server,
    color: "text-slate-800 bg-slate-100 border-slate-200",
  },
  {
    id: "advisor_chat",
    label: "AI Cố vấn Học tập (Advisor)",
    desc: "Chatbot suy luận y khoa, phân tích năng lực và hội chẩn đa tác nhân",
    icon: Bot,
    color: "text-blue-700 bg-blue-50 border-blue-200",
  },
  {
    id: "minicex_patient",
    label: "Bệnh nhân ảo Mini-CEX",
    desc: "Đóng vai người bệnh thời gian thực, hỏi bệnh & phản xạ lâm sàng",
    icon: Stethoscope,
    color: "text-teal-700 bg-teal-50 border-teal-200",
  },
  {
    id: "cbd_exam",
    label: "Thảo luận Ca bệnh (CbD)",
    desc: "Vấn đáp chẩn đoán phân biệt, cận lâm sàng & phác đồ điều trị",
    icon: MessageSquareQuote,
    color: "text-indigo-700 bg-indigo-50 border-indigo-200",
  },
  {
    id: "learning_path",
    label: "Đề xuất Lộ trình Cá nhân hóa",
    desc: "Phân tích điểm yếu và gợi ý bước học tập tiếp theo",
    icon: Route,
    color: "text-amber-700 bg-amber-50 border-amber-200",
  },
];

const PRESET_PROVIDERS = [
  { label: "OpenAI Compatible", defaultBase: "https://api.openai.com/v1", defaultModel: "gpt-4o" },
  { label: "Google Gemini (OpenAI compat)", defaultBase: "https://generativelanguage.googleapis.com/v1beta/openai/", defaultModel: "gemini-1.5-flash" },
  { label: "DeepSeek API", defaultBase: "https://api.deepseek.com/v1", defaultModel: "deepseek-chat" },
  { label: "Groq (Siêu tốc)", defaultBase: "https://api.groq.com/openai/v1", defaultModel: "llama-3.3-70b-versatile" },
  { label: "Local Ollama / vLLM", defaultBase: "http://localhost:11434/v1", defaultModel: "llama3:latest" },
  { label: "Tùy chỉnh khác (Custom)", defaultBase: "", defaultModel: "" },
];

interface LLMConfigEditorProps {
  config: LLMProviderConfigMap;
  onChange: (newConfig: LLMProviderConfigMap) => void;
}

export function LLMConfigEditor({ config, onChange }: LLMConfigEditorProps) {
  const [activeFuncId, setActiveFuncId] = useState<string>("default");
  const [showKey, setShowKey] = useState<Record<string, boolean>>({});
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<LLMTestConnectionResult | null>(null);

  const currentFuncConfig: LLMFunctionConfig = config[activeFuncId] || {
    inherit_default: activeFuncId !== "default",
    provider: "OpenAI Compatible",
    model_name: "gpt-4o-mini",
    api_key: "",
    base_url: "https://api.openai.com/v1",
    temperature: 0.3,
    max_tokens: 2048,
    timeout_seconds: 60,
  };

  const isDefaultTab = activeFuncId === "default";
  const isInheriting = !isDefaultTab && (currentFuncConfig.inherit_default ?? true);

  const handleUpdateField = (field: keyof LLMFunctionConfig, value: any) => {
    const updatedFunc = { ...currentFuncConfig, [field]: value };
    onChange({
      ...config,
      [activeFuncId]: updatedFunc,
    });
    setTestResult(null);
  };

  const handleToggleInherit = (inherit: boolean) => {
    handleUpdateField("inherit_default", inherit);
  };

  const handleApplyPreset = (preset: typeof PRESET_PROVIDERS[0]) => {
    onChange({
      ...config,
      [activeFuncId]: {
        ...currentFuncConfig,
        provider: preset.label,
        base_url: preset.defaultBase || currentFuncConfig.base_url,
        model_name: preset.defaultModel || currentFuncConfig.model_name,
      },
    });
    setTestResult(null);
  };

  const handleTestConnection = async () => {
    const targetConfig = isInheriting ? config.default : currentFuncConfig;
    if (!targetConfig.api_key && !targetConfig.base_url.includes("localhost")) {
      toast.error("Vui lòng nhập API Key để kiểm tra kết nối");
      return;
    }

    try {
      setTesting(true);
      setTestResult(null);
      const res = await testAdminLLMConnection({
        provider: targetConfig.provider,
        model_name: targetConfig.model_name,
        api_key: targetConfig.api_key,
        base_url: targetConfig.base_url,
        timeout_seconds: targetConfig.timeout_seconds || 30,
      });
      setTestResult(res);
      if (res.success) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } catch (err: any) {
      setTestResult({
        success: false,
        latency_ms: 0,
        message: err.message || "Lỗi gọi API kiểm tra",
      });
      toast.error("Không thể kết nối đến máy chủ kiểm tra");
    } finally {
      setTesting(false);
    }
  };

  const currentTabMeta = FUNCTION_TABS.find((t) => t.id === activeFuncId) || FUNCTION_TABS[0];
  const IconComp = currentTabMeta.icon;

  return (
    <div className="flex flex-col h-full space-y-4">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 shrink-0">
        {FUNCTION_TABS.map((t) => {
          const isActive = t.id === activeFuncId;
          const funcCfg = config[t.id];
          const hasCustom = t.id !== "default" && funcCfg && !funcCfg.inherit_default;

          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setActiveFuncId(t.id);
                setTestResult(null);
              }}
              className={`px-3 py-2 text-xs font-extrabold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                isActive
                  ? "border-[#0A3268] text-[#0A3268] bg-blue-50/50"
                  : "border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {hasCustom && (
                <span className="w-2 h-2 rounded-full bg-emerald-500" title="Đang dùng cấu hình riêng" />
              )}
            </button>
          );
        })}
      </div>

      <div className="p-4 bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className={`w-9 h-9 flex items-center justify-center border shrink-0 ${currentTabMeta.color}`}>
            <IconComp className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-extrabold text-slate-900">{currentTabMeta.label}</h4>
            <p className="text-xs text-slate-500 mt-0.5">{currentTabMeta.desc}</p>
          </div>
        </div>

        {!isDefaultTab && (
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 border border-slate-200 self-start sm:self-center">
            <input
              type="checkbox"
              id="inherit-toggle"
              checked={isInheriting}
              onChange={(e) => handleToggleInherit(e.target.checked)}
              className="w-4 h-4 text-[#0A3268] rounded-none cursor-pointer"
            />
            <label htmlFor="inherit-toggle" className="text-xs font-bold text-slate-700 cursor-pointer select-none">
              Dùng chung cấu hình Mặc định (Default)
            </label>
          </div>
        )}
      </div>

      {isInheriting ? (
        <div className="p-8 text-center border border-dashed border-slate-200 bg-slate-50/40 space-y-3 my-auto">
          <Server className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="space-y-1">
            <h5 className="text-sm font-bold text-slate-800">
              Chức năng này đang tự động kế thừa cấu hình Mặc định (Default)
            </h5>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Model đang dùng: <strong className="font-mono text-[#0A3268]">{config.default?.model_name || "gpt-4o-mini"}</strong> • 
              Endpoint: <span className="font-mono text-slate-600">{config.default?.base_url || "https://api.openai.com/v1"}</span>
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleToggleInherit(false)}
            className="text-xs font-bold rounded-none border-blue-300 text-blue-800 bg-blue-50 hover:bg-blue-100"
          >
            Tách ra cấu hình Model & Key riêng cho chức năng này
          </Button>
        </div>
      ) : (
        <div className="space-y-4 flex-1 overflow-y-auto pr-1">
          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-slate-700">Mẫu thiết lập nhanh (Preset Providers):</Label>
            <div className="flex flex-wrap gap-2">
              {PRESET_PROVIDERS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => handleApplyPreset(p)}
                  className="px-2.5 py-1 text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-semibold cursor-pointer transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3 bg-slate-50 border border-slate-200 space-y-1.5">
              <Label className="text-xs font-extrabold text-slate-800 flex items-center justify-between">
                <span>Tên Mô Hình (Model ID)</span>
                <span className="text-[10px] text-slate-400 font-mono">model_name</span>
              </Label>
              <Input
                value={currentFuncConfig.model_name || ""}
                onChange={(e) => handleUpdateField("model_name", e.target.value)}
                placeholder="Ví dụ: gpt-4o, gemini-1.5-flash, deepseek-chat..."
                className="font-mono text-xs h-9 bg-white rounded-none border-slate-200 text-slate-900"
              />
              <p className="text-[11px] text-slate-500">Mã định danh model theo quy chuẩn của provider</p>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 space-y-1.5">
              <Label className="text-xs font-extrabold text-slate-800 flex items-center justify-between">
                <span>Base URL Endpoint</span>
                <span className="text-[10px] text-slate-400 font-mono">base_url</span>
              </Label>
              <Input
                value={currentFuncConfig.base_url || ""}
                onChange={(e) => handleUpdateField("base_url", e.target.value)}
                placeholder="https://api.openai.com/v1"
                className="font-mono text-xs h-9 bg-white rounded-none border-slate-200 text-slate-900"
              />
              <p className="text-[11px] text-slate-500">Tương thích hoàn toàn chuẩn OpenAI v1 endpoint</p>
            </div>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 space-y-1.5">
            <Label className="text-xs font-extrabold text-slate-800 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                <span>Khóa API (API Key)</span>
              </span>
              <span className="text-[10px] text-slate-400 font-mono">api_key</span>
            </Label>
            <div className="relative">
              <Input
                type={showKey[activeFuncId] ? "text" : "password"}
                value={currentFuncConfig.api_key || ""}
                onChange={(e) => handleUpdateField("api_key", e.target.value)}
                placeholder="sk-..."
                className="font-mono text-xs h-9 bg-white rounded-none border-slate-200 text-slate-900 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => ({ ...prev, [activeFuncId]: !prev[activeFuncId] }))}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                title={showKey[activeFuncId] ? "Ẩn khóa" : "Hiện khóa"}
              >
                {showKey[activeFuncId] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">Khóa được mã hóa an toàn và lưu trực tiếp trong DB hệ thống</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 bg-slate-50 border border-slate-200 space-y-1.5">
              <Label className="text-xs font-extrabold text-slate-800 flex items-center justify-between">
                <span>Nhiệt độ (Temperature)</span>
                <span className="font-mono text-[11px] text-[#0A3268]">{currentFuncConfig.temperature ?? 0.3}</span>
              </Label>
              <Input
                type="number"
                step="0.1"
                min="0"
                max="2"
                value={currentFuncConfig.temperature ?? 0.3}
                onChange={(e) => handleUpdateField("temperature", parseFloat(e.target.value) || 0)}
                className="font-mono text-xs h-9 bg-white rounded-none border-slate-200 text-slate-900"
              />
              <p className="text-[10px] text-slate-400">0.0 (chính xác/chặt chẽ) → 1.0 (sáng tạo)</p>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 space-y-1.5">
              <Label className="text-xs font-extrabold text-slate-800 flex items-center justify-between">
                <span>Max Tokens</span>
                <span className="font-mono text-[11px] text-[#0A3268]">{currentFuncConfig.max_tokens ?? 2048}</span>
              </Label>
              <Input
                type="number"
                step="256"
                min="256"
                max="32768"
                value={currentFuncConfig.max_tokens ?? 2048}
                onChange={(e) => handleUpdateField("max_tokens", parseInt(e.target.value) || 1024)}
                className="font-mono text-xs h-9 bg-white rounded-none border-slate-200 text-slate-900"
              />
              <p className="text-[10px] text-slate-400">Độ dài tối đa mỗi lượt phản hồi</p>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 space-y-1.5">
              <Label className="text-xs font-extrabold text-slate-800 flex items-center justify-between">
                <span>Timeout (Giây)</span>
                <span className="font-mono text-[11px] text-[#0A3268]">{currentFuncConfig.timeout_seconds ?? 60}s</span>
              </Label>
              <Input
                type="number"
                step="5"
                min="10"
                max="300"
                value={currentFuncConfig.timeout_seconds ?? 60}
                onChange={(e) => handleUpdateField("timeout_seconds", parseFloat(e.target.value) || 30)}
                className="font-mono text-xs h-9 bg-white rounded-none border-slate-200 text-slate-900"
              />
              <p className="text-[10px] text-slate-400">Thời gian chờ tối đa trước khi ngắt</p>
            </div>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h5 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-amber-500 fill-amber-500" />
                  <span>Kiểm tra kết nối trực tiếp (Live Test)</span>
                </h5>
                <p className="text-xs text-slate-500 mt-0.5">
                  Gửi prompt thử nghiệm đến model để kiểm tra API Key và thời gian phản hồi
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleTestConnection}
                disabled={testing}
                className="rounded-none border-[#0A3268] text-[#0A3268] hover:bg-blue-50 font-bold text-xs h-8 px-3 shrink-0 cursor-pointer"
              >
                {testing ? (
                  <>
                    <Spinner />
                    <span className="ml-1.5">Đang gọi thử nghiệm...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-3.5 h-3.5 mr-1 text-amber-600 fill-amber-600" />
                    <span>Kiểm tra kết nối</span>
                  </>
                )}
              </Button>
            </div>

            {testResult && (
              <div
                className={`p-3 border text-xs space-y-1.5 animate-in fade-in-50 duration-150 ${
                  testResult.success
                    ? "bg-emerald-50/80 border-emerald-300 text-emerald-900"
                    : "bg-red-50/80 border-red-300 text-red-900"
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  {testResult.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-600" />
                  )}
                  <span>{testResult.message}</span>
                </div>
                {testResult.response_sample && (
                  <div className="p-2 bg-white/80 border border-emerald-200 font-mono text-[11px] text-slate-700">
                    Phản hồi mẫu từ model: "{testResult.response_sample}"
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
