import { Loader2 } from "lucide-react";

interface SpinnerProps {
  className?: string;
  size?: number;
  text?: string;
}

export function Spinner({ className = "text-blue-600", size = 28 }: SpinnerProps) {
  return (
    <div className="flex items-center justify-center py-6">
      <Loader2 className={`animate-spin ${className}`} style={{ width: size, height: size }} />
    </div>
  );
}
