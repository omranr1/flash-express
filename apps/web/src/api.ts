import { QueryClient, useQuery } from '@tanstack/react-query'
import type {
  Paginated,
  PublicConfigDto,
  RequestDetailDto,
  RequestSummaryDto,
  ShippingCompanyDto,
  UserDto,
  WalletDto,
} from '@flash/shared'
import { ApiError, createApi } from '@flash/ui'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    },
  },
})

/** A 401 anywhere means the session ended: forget the user, the router sends them to login. */
export const api = createApi(() => queryClient.setQueryData(['me'], null))

export const keys = {
  me: ['me'] as const,
  config: ['config'] as const,
  wallet: (page = 1) => ['wallet', page] as const,
  topUps: ['top-ups'] as const,
  requests: (filter: string, page: number) => ['requests', filter, page] as const,
  request: (id: string) => ['request', id] as const,
  companies: ['shipping-companies'] as const,
  methods: ['payment-methods'] as const,
}

export function useMe() {
  return useQuery({
    queryKey: keys.me,
    queryFn: async () => {
      try {
        return await api.get<UserDto>('/auth/me')
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },
    staleTime: Infinity,
  })
}

export const useConfig = () => useQuery({ queryKey: keys.config, queryFn: () => api.get<PublicConfigDto>('/config'), staleTime: 5 * 60_000 })

export const useWallet = (page = 1) => useQuery({ queryKey: keys.wallet(page), queryFn: () => api.get<WalletDto>(`/wallet?page=${page}`) })

export const useRequests = (filter: string, page = 1) =>
  useQuery({
    queryKey: keys.requests(filter, page),
    queryFn: () => api.get<Paginated<RequestSummaryDto>>(`/requests?page=${page}${filter ? `&status=${filter}` : ''}`),
  })

export const useRequest = (id: string) => useQuery({ queryKey: keys.request(id), queryFn: () => api.get<RequestDetailDto>(`/requests/${id}`) })

export const useCompanies = () => useQuery({ queryKey: keys.companies, queryFn: () => api.get<ShippingCompanyDto[]>('/shipping-companies'), staleTime: 5 * 60_000 })

/** Statuses where the customer has something to do. */
export const ACTION_STATUSES = 'QUOTED,AWAITING_SHIPPING_PAYMENT'
export const ACTIVE_STATUSES = 'PENDING_QUOTE,PAID,PURCHASED,SELLER_SHIPPED,AT_CHINA_WAREHOUSE,SHIPPING_PAID,IN_TRANSIT,ARRIVED_LIBYA'
export const DONE_STATUSES = 'DELIVERED,CANCELLED'
