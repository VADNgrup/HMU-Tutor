"use client";

import { useState, useEffect } from "react";
import { fetchMedicalRecords } from "../services/mini-cex.api";
import { MedicalRecordItem } from "../types/mini-cex.types";

export function useOsceRecords() {
  const [records, setRecords] = useState<MedicalRecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function load() {
      try {
        setLoading(true);
        const data = await fetchMedicalRecords(30);
        if (isMounted) {
          setRecords(data.items || []);
        }
      } catch (err: unknown) {
        if (isMounted) {
          setError(err instanceof Error ? err.message : "Lỗi tải danh sách ca bệnh");
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    load();
    return () => {
      isMounted = false;
    };
  }, []);

  return { records, loading, error };
}
