"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { User } from "@/types/user";
import { getCurrentUser, logout as logoutApi } from "@/services/auth";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  logout: async () => {},
  refreshUser: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    try {
      const data = await getCurrentUser();
      setUser(data);
      if (typeof document !== "undefined" && data?.id) {
        document.cookie = `osce_user_id=${encodeURIComponent(data.id)}; path=/; SameSite=Lax`;
      }
    } catch {
      setUser(null);
      if (typeof document !== "undefined") {
        document.cookie = "osce_user_id=; path=/; max-age=0";
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const logout = async () => {
    try {
      await logoutApi();
    } finally {
      if (typeof document !== "undefined") {
        document.cookie = "osce_user_id=; path=/; max-age=0";
      }
      setUser(null);
      window.location.href = "/";
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
