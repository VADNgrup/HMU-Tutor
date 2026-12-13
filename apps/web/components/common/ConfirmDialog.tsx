"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

interface Confirmation {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

/** A confirmation belongs to its mounted screen, never to a later station. */
export function useConfirmDialog() {
  const [options, setOptions] = useState<Confirmation | null>(null);
  const pending = useRef<((answer: boolean) => void) | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {mounted.current = false; pending.current?.(false); pending.current = null;};
  }, []);
  const settle = useCallback((answer: boolean) => {
    const resolve = pending.current;
    pending.current = null;
    setOptions(null);
    resolve?.(answer);
  }, []);
  const confirm = useCallback((request: Confirmation): Promise<boolean> => {
    if (!mounted.current || pending.current) return Promise.resolve(false);
    return new Promise(resolve => {pending.current = resolve; setOptions(request);});
  }, []);
  const confirmationDialog = <AlertDialog open={Boolean(options)} onOpenChange={open => {if (!open) settle(false);}}>
    <AlertDialogContent className="border border-slate-200 bg-white p-6 sm:max-w-md">
      <AlertDialogHeader className="gap-3 text-left">
        <div className="flex items-center gap-3"><span className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${options?.destructive ? "bg-rose-50 text-rose-600" : "bg-blue-50 text-[#0A3268]"}`}><AlertTriangle className="size-5" aria-hidden="true" /></span><AlertDialogTitle className="text-base font-bold text-slate-900">{options?.title}</AlertDialogTitle></div>
        <AlertDialogDescription className="text-left text-sm leading-6 text-slate-600">{options?.description}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter className="mt-2 gap-2">
        <Button variant="outline" onClick={() => settle(false)}>{options?.cancelLabel || "Quay lại"}</Button>
        <Button className={options?.destructive ? "bg-rose-600 text-white hover:bg-rose-700" : "bg-[#0A3268] text-white hover:bg-blue-800"} onClick={() => settle(true)}>{options?.confirmLabel || "Xác nhận"}</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
  return {confirm, confirmationDialog};
}
