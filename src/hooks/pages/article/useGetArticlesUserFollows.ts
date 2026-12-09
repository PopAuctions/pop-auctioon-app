import { getApiErrorMessage } from '@/i18n/api-message';
import { useSecureApi } from '@/hooks/api/useSecureApi';
import { sentryErrorReport } from '@/lib/error/sentry-error-report';
import { ActionResponse, RequestStatus } from '@/types/types';
import { useCallback, useEffect, useState } from 'react';
import type { MessageKey } from '@/i18n';

const USER_FOLLOW_INFO_LOAD_ERROR =
  'errors.article.userFollowInfoLoadFailed' as const satisfies MessageKey;

export const useGetArticlesUserFollows = (): ActionResponse<
  number[],
  string
> => {
  const [followedArticles, setFollowedArticles] = useState<number[]>([]);
  const [status, setStatus] = useState<RequestStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { secureGet } = useSecureApi();

  const getUserFollows = useCallback(async () => {
    try {
      setStatus('loading');
      const res = await secureGet<number[]>({
        endpoint: `/articles/user-follows`,
      });

      if (res.error) {
        setStatus('error');
        setFollowedArticles([]);
        setErrorMessage(getApiErrorMessage(res, USER_FOLLOW_INFO_LOAD_ERROR));
        return {
          message: getApiErrorMessage(res, USER_FOLLOW_INFO_LOAD_ERROR),
        };
      }

      const followedArticles = res.data;

      setStatus('success');
      setFollowedArticles(followedArticles ?? []);

      return {
        error: null,
        followedArticles,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error occurred';

      sentryErrorReport(
        errorMessage,
        'GET_USER_FOLLOWS_ARTICLES - Unexpected error'
      );

      console.error('Unexpected error fetching articles:', errorMessage);

      return {
        message: USER_FOLLOW_INFO_LOAD_ERROR,
      };
    }
  }, [secureGet]);

  useEffect(() => {
    getUserFollows();
  }, [getUserFollows]);

  return {
    data: followedArticles,
    status,
    errorMessage,
    setErrorMessage,
  };
};
