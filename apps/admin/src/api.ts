import { QueryClient, useMutation, useQuery } from '@tanstack/react-query'
import type { AdminSettingsDto, AdminShippingCompanyDto, DashboardDto, UserDto } from '@flash/shared'
import { ApiError, createApi, errorMessage, useToast } from '@flash/ui'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: true,
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    },
  },
})

export const api = createApi(() => queryClient.setQueryData(['me'], null))

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await api.get<UserDto>('/admin/auth/me')
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },
    staleTime: Infinity,
  })
}

/** Dashboard counters also feed the sidebar badges; refreshed every 30 s. */
export const useDashboard = () => useQuery({ queryKey: ['dashboard'], queryFn: () => api.get<DashboardDto>('/admin/dashboard'), refetchInterval: 30_000 })

export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: () => api.get<AdminSettingsDto>('/admin/settings') })

export const useCompanies = () => useQuery({ queryKey: ['companies'], queryFn: () => api.get<AdminShippingCompanyDto[]>('/admin/shipping-companies') })

/**
 * Mutation with the standard admin behaviour: toast on success / error,
 * refresh the given queries (and the dashboard counters) afterwards.
 */
export function useAction<TVars = void>(fn: (vars: TVars) => Promise<unknown>, opts: { success: string; invalidate: unknown[][]; onSuccess?: () => void }) {
  const toast = useToast()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      toast(opts.success)
      opts.onSuccess?.()
    },
    onError: (error) => toast(errorMessage(error), 'error'),
    onSettled: () => Promise.all([...opts.invalidate, ['dashboard']].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  })
}
