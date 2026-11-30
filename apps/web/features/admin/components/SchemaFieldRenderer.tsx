"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { HelpCircle } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export interface SchemaFieldDef {
  type: "int" | "integer" | "float" | "number" | "bool" | "boolean" | "str" | "string" | "select";
  label?: string;
  default?: any;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  description?: string;
}

interface SchemaFieldRendererProps {
  name: string;
  fieldDef: SchemaFieldDef;
  value: any;
  onChange: (val: any) => void;
}

export function SchemaFieldRenderer({
  name,
  fieldDef,
  value,
  onChange,
}: SchemaFieldRendererProps) {
  const type = (fieldDef.type || "string").toLowerCase();
  const labelText = fieldDef.label || name;
  const description = fieldDef.description;

  const currentValue =
    value !== undefined
      ? value
      : fieldDef.default !== undefined
      ? fieldDef.default
      : type.includes("bool")
      ? false
      : type.includes("int") || type.includes("float") || type.includes("number")
      ? 0
      : "";

  const renderInput = () => {
    if (type === "bool" || type === "boolean") {
      const isChecked = Boolean(currentValue);
      return (
        <div className="flex items-center space-x-3 pt-1">
          <button
            type="button"
            id={`field-${name}`}
            role="switch"
            aria-checked={isChecked}
            onClick={() => onChange(!isChecked)}
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-none border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
              isChecked ? "bg-[#0A3268]" : "bg-slate-300"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 transform rounded-none bg-white shadow ring-0 transition duration-200 ease-in-out ${
                isChecked ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </button>
          <span className="text-xs font-semibold text-slate-700">
            {isChecked ? "Đang bật" : "Đang tắt"}
          </span>
        </div>
      );
    }

    if (type === "int" || type === "integer") {
      return (
        <Input
          id={`field-${name}`}
          type="number"
          step={1}
          min={fieldDef.min}
          max={fieldDef.max}
          value={currentValue ?? ""}
          onChange={(e) => {
            const raw = e.target.value;
            onChange(raw === "" ? "" : parseInt(raw, 10));
          }}
          className="font-mono text-xs rounded-none bg-white border-slate-200 text-slate-900 h-9 shadow-2xs focus-visible:ring-1 focus-visible:ring-[#0A3268]"
        />
      );
    }

    if (type === "float" || type === "number") {
      return (
        <Input
          id={`field-${name}`}
          type="number"
          step={fieldDef.step || 0.01}
          min={fieldDef.min}
          max={fieldDef.max}
          value={currentValue ?? ""}
          onChange={(e) => {
            const raw = e.target.value;
            onChange(raw === "" ? "" : parseFloat(raw));
          }}
          className="font-mono text-xs rounded-none bg-white border-slate-200 text-slate-900 h-9 shadow-2xs focus-visible:ring-1 focus-visible:ring-[#0A3268]"
        />
      );
    }

    if (type === "select" && Array.isArray(fieldDef.options)) {
      return (
        <select
          id={`field-${name}`}
          value={currentValue}
          onChange={(e) => onChange(e.target.value)}
          className="w-full h-9 rounded-none bg-white border border-slate-200 text-slate-900 text-xs px-3 shadow-2xs focus:outline-none focus:ring-1 focus:ring-[#0A3268]"
        >
          {fieldDef.options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      );
    }

    return (
      <Input
        id={`field-${name}`}
        type="text"
        value={currentValue ?? ""}
        onChange={(e) => onChange(e.target.value)}
        className="font-mono text-xs rounded-none bg-white border-slate-200 text-slate-900 h-9 shadow-2xs focus-visible:ring-1 focus-visible:ring-[#0A3268]"
      />
    );
  };

  return (
    <div className="p-4 bg-slate-50 border border-slate-200 space-y-2 transition-all hover:border-slate-300">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Label
            htmlFor={`field-${name}`}
            className="text-xs sm:text-sm font-extrabold text-slate-900 tracking-tight cursor-pointer"
          >
            {labelText}
          </Label>
          <span className="font-mono text-xs text-slate-400 font-semibold">{name}</span>
          {description && (
            <Tooltip>
              <TooltipTrigger
                type="button"
                tabIndex={-1}
                className="text-slate-400 hover:text-slate-600 focus:outline-none cursor-help inline-flex items-center"
              >
                <HelpCircle className="w-4 h-4" />
              </TooltipTrigger>
              <TooltipContent
                side="top"
                className="max-w-xs text-xs bg-slate-900 text-white rounded-none p-2 shadow-md"
              >
                <p>{description}</p>
              </TooltipContent>
            </Tooltip>
          )}
        </div>
        <span className="text-[11px] font-mono uppercase px-2 py-0.5 bg-slate-200 text-slate-700 font-bold">
          {type}
        </span>
      </div>

      {description && (
        <p className="text-xs text-slate-500 leading-relaxed">{description}</p>
      )}

      <div className="pt-1">{renderInput()}</div>
    </div>
  );
}
