"use client";

import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";

export type DashboardHeaderDetails = {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
};

const DashboardHeaderContext = createContext<{
  setHeader: (header: DashboardHeaderDetails) => void;
} | null>(null);

export function DashboardHeaderProvider({
  children,
  setHeader,
}: {
  children: ReactNode;
  setHeader: (header: DashboardHeaderDetails) => void;
}) {
  const value = useMemo(() => ({ setHeader }), [setHeader]);

  return (
    <DashboardHeaderContext.Provider value={value}>
      {children}
    </DashboardHeaderContext.Provider>
  );
}

export function useDashboardHeader() {
  return useContext(DashboardHeaderContext);
}
