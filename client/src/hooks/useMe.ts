import { useQuery } from '@tanstack/react-query';

import { fetchMe } from '../api/auth';

// The source of truth for "is this visitor signed in": the session lives in
// an HttpOnly cookie, so the only way to know is to ask the server. 401 is
// an expected answer here, not an error state; 4xx answers are final, while
// network failures and 5xx are transient and retried a couple of times.
export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: fetchMe,
    retry: (failureCount, error) => {
      const status = (error as { status?: number }).status;
      return (status === undefined || status >= 500) && failureCount < 2;
    },
  });
}
