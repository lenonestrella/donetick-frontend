import { useQuery } from '@tanstack/react-query'

import { readForkFeatures } from '@/fork/notifications/emailChannel'
import { apiClient } from '@/utils/ApiClient'

// Server-side fork feature flags (GET /api/v1/fork/features in the backend fork).
export const useForkFeatures = () =>
  useQuery({
    queryKey: ['forkFeatures'],
    queryFn: () => readForkFeatures(() => apiClient.get('/fork/features')),
    staleTime: 10 * 60 * 1000,
  })
