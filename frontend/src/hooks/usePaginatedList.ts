import { useCallback, useEffect, useState } from 'react';
import type { QueryParams } from '../services';
import type { PaginatedResponse } from '../types';
import { extractErrorMessage, showError } from '../utils/swal';

export interface UsePaginatedListOptions {
  pageSize?: number;
  errorTitle?: string;
  initialFilters?: Record<string, string>;
}

export function usePaginatedList<T>(
  fetcher: (params?: QueryParams) => Promise<PaginatedResponse<T>>,
  { pageSize = 10, errorTitle = 'Không thể tải dữ liệu', initialFilters = {} }: UsePaginatedListOptions = {}
) {
  const [data, setData] = useState<PaginatedResponse<T>>({
    items: [],
    total: 0,
    page: 1,
    page_size: pageSize,
    total_pages: 1,
  });
  const [loading, setLoading] = useState(false);
  const [search, setSearchState] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<Record<string, string>>(initialFilters);

  const filterKey = JSON.stringify(filters);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const parsedFilters = JSON.parse(filterKey) as Record<string, string>;
      const cleanFilters: QueryParams = {};
      Object.entries(parsedFilters).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) {
          cleanFilters[k] = v;
        }
      });
      const res = await fetcher({
        page,
        page_size: pageSize,
        search: search || undefined,
        ...cleanFilters,
      });
      setData(res);
    } catch (err) {
      showError(errorTitle, extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [fetcher, page, pageSize, search, filterKey, errorTitle]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const setSearch = useCallback((val: string) => {
    setSearchState(val);
    setPage(1);
  }, []);

  const setFilter = useCallback((key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  }, []);

  return {
    data,
    loading,
    search,
    setSearch,
    page,
    setPage,
    filters,
    setFilter,
    loadData,
  };
}
