"use client";

import React, { Component, ErrorInfo, ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  onRetry?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class SimulationErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error("SimulationErrorBoundary caught an error:", error, errorInfo);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, error: null });
    if (this.props.onRetry) {
      this.props.onRetry();
    }
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center p-8 text-center bg-slate-900 border border-red-500/30 rounded-xl shadow-2xl w-full min-h-[420px] text-white">
          <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center mb-4 text-red-400">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-semibold mb-2">
            {this.props.fallbackTitle || "Lỗi khởi tạo môi trường mô phỏng 3D"}
          </h3>
          <p className="text-sm text-slate-300 max-w-md mb-6 leading-relaxed">
            Trình duyệt hoặc phần cứng đồ họa gặp sự cố khi dựng khung cảnh WebGL.
            Vui lòng kiểm tra hỗ trợ tăng tốc phần cứng (Hardware Acceleration) hoặc tải lại trạm thi.
          </p>
          {this.state.error && (
            <div className="w-full max-w-lg mb-6 p-3 bg-black/50 border border-slate-800 rounded text-left overflow-x-auto text-xs text-red-300 font-mono">
              {this.state.error.message}
            </div>
          )}
          <button
            type="button"
            onClick={this.handleRetry}
            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors shadow-lg"
          >
            <RefreshCw className="w-4 h-4" />
            Khởi động lại mô phỏng
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
