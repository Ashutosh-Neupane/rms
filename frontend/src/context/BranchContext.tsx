import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';

interface Branch {
  id: string;
  name: string;
  code?: string;
  is_active?: boolean;
  address?: string;
}

interface BranchFilterContext {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  statusFilter: string;
  setStatusFilter: (status: string) => void;
}

export interface BranchContextType {
  activeBranchId: string;
  setActiveBranchId: (id: string) => void;
  selectedBranch: string;
  setSelectedBranch: (id: string) => void;
  branches: Branch[];
  setBranches: React.Dispatch<React.SetStateAction<Branch[]>>;
  activeBranch: Branch | null;
  isLoading: boolean;
  /** The site shape and the branch list have arrived, so "which branch" can be answered. */
  branchesReady: boolean;
  filterContext: BranchFilterContext;
  refreshDashboard: () => void;
  dashboardRevision: number;
  /** True only when the user can see more than one branch. Hide every branch control otherwise. */
  isMultiBranch: boolean;
}

interface SiteShape {
  branches: number;
  kitchens: number;
  rooms: number;
  menus: number;
  multi_branch: boolean;
  multi_kitchen: boolean;
}

const SHAPE_KEY = 'trevo_site_shape';

const readShape = (): SiteShape | null => {
  try {
    return JSON.parse(localStorage.getItem(SHAPE_KEY) || 'null');
  } catch {
    return null;
  }
};



const BranchContext = createContext<BranchContextType | undefined>(undefined);

export const BranchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeBranchId, setActiveBranchIdState] = useState<string>(() => {
    return localStorage.getItem('trevo_active_branch_id') || 'all';
  });
  const [branches, setBranches] = useState<Branch[]>([]);
  // Cached copy avoids a one-frame flash of branch controls on single-branch sites.
  const [shape, setShape] = useState<SiteShape | null>(readShape);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [refreshKey, setRefreshKey] = useState<number>(0);

  const setActiveBranchId = useCallback((id: string) => {
    setActiveBranchIdState(id);
    localStorage.setItem('trevo_active_branch_id', id);
  }, []);

  const refreshDashboard = useCallback(() => {
    setRefreshKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    call
      .get<FrappeResponse<SiteShape>>('trevo.trevo.api.trevo_setup.get_site_shape')
      .then((res) => {
        const next = res.message;
        if (next && typeof next.multi_branch === 'boolean') {
          setShape(next);
          localStorage.setItem(SHAPE_KEY, JSON.stringify(next));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const fetchBranches = async () => {
      setIsLoading(true);
      try {
        const res = await call<FrappeResponse<Branch[]>>('trevo.trevo.api.minimal.business_setup.get_branches');
        setBranches(res.message || []);
      } catch {
        // Handle error without fallback
      } finally {
        setIsLoading(false);
      }
    };
    fetchBranches();
  }, []);

  const isMultiBranch = shape?.multi_branch === true;
  // One branch: it is always the active one, no "All branches" view exists.
  const soleBranch = shape && !shape.multi_branch && branches.length === 1 ? branches[0] : null;
  const effectiveBranchId = soleBranch ? soleBranch.id : activeBranchId;

  const activeBranch = effectiveBranchId === 'all'
    ? null
    : branches.find((b) => b.id === effectiveBranchId) || null;

  const branchesReady = shape !== null && (!shape.multi_branch || branches.length > 0);

  const value = useMemo<BranchContextType>(() => ({
    activeBranchId: effectiveBranchId,
    setActiveBranchId,
    selectedBranch: effectiveBranchId,
    isMultiBranch,
    setSelectedBranch: setActiveBranchId,
    branches,
    setBranches,
    activeBranch,
    isLoading,
    branchesReady,
    dashboardRevision: refreshKey,
    filterContext: {
      searchQuery,
      setSearchQuery,
      statusFilter,
      setStatusFilter
    },
    refreshDashboard
  }), [
    effectiveBranchId,
    setActiveBranchId,
    isMultiBranch,
    branches,
    activeBranch,
    isLoading,
    branchesReady,
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    refreshDashboard,
    refreshKey,
    setBranches,
  ]);

  return (
    <BranchContext.Provider value={value}>
      {children}
    </BranchContext.Provider>
  );
};

export const useBranchContext = (): BranchContextType => {
  const context = useContext(BranchContext);
  if (!context) {
    throw new Error('useBranchContext must be used within a BranchProvider');
  }
  return context;
};

/**
 * The branch a one-branch screen (stock, menu import, sample, guest rules) must work on.
 * "All branches" has no meaning there, so on a site with several branches it means the first one;
 * `note` is the text to show so the user knows which branch they are looking at.
 */
export const useWorkingBranch = (): { branch: string; note: string | null; ready: boolean } => {
  const { activeBranchId, branches, isMultiBranch, branchesReady } = useBranchContext();
  if (activeBranchId === 'all' && isMultiBranch && branches.length) {
    const first = branches[0];
    return { branch: first.id, note: first.name || first.id, ready: branchesReady };
  }
  return { branch: activeBranchId, note: null, ready: branchesReady };
};
