import { Loader2 } from "lucide-react";

interface SpinnerProps {
  className?: string;
  size?: number;
  text?: string;
}

export function Spinner({ className = "text-blue-600", size = 20, text }: SpinnerProps) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-6">
      <Loader2 className={`animate-spin ${className}`} style={{ width: size, height: size }} />
      {text && <span className="text-xs text-slate-500 font-medium">{text}</span>}
    </div>
  );
}
