import { getApiErrorMessage } from '@/i18n/api-message';
import { SECURE_ENDPOINTS } from '@/config/api-config';
import { useSecureApi } from '@/hooks/api/useSecureApi';
import type { ActionResponse, MyOffers, RequestStatus } from '@/types/types';
import { useCallback, useEffect, useState } from 'react';
import type { MessageKey } from '@/i18n';

const OFFERS_MADE_LOAD_ERROR =
  'errors.offer.offersMadeLoadFailed' as const satisfies MessageKey;

export const useGetOffersMade = (): ActionResponse<
  MyOffers[] | null,
  string
> & {
  refetch: () => Promise<void>;
} => {
  const [offers, setOffers] = useState<MyOffers[] | null>(null);
  const [status, setStatus] = useState<RequestStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { secureGet } = useSecureApi();

  const fetchOffersMade = useCallback(async () => {
    setStatus('loading');

    const res = await secureGet<MyOffers[]>({
      endpoint: SECURE_ENDPOINTS.OFFERS.MADE,
    });

    if (res.error) {
      setStatus('error');
      setErrorMessage(getApiErrorMessage(res, OFFERS_MADE_LOAD_ERROR));
      return {
        message: getApiErrorMessage(res, OFFERS_MADE_LOAD_ERROR),
      };
    }

    setOffers(res.data || null);
    setStatus('success');

    return {
      error: null,
      success: null,
      res,
    };
  }, [secureGet]);

  const refetchOffersMade = useCallback(async () => {
    const res = await secureGet<MyOffers[]>({
      endpoint: SECURE_ENDPOINTS.OFFERS.MADE,
    });

    if (res.error) {
      return;
    }

    setOffers(res.data || null);

    return;
  }, [secureGet]);

  useEffect(() => {
    fetchOffersMade();
  }, [fetchOffersMade]);

  return {
    data: offers,
    status,
    errorMessage,
    setErrorMessage,
    refetch: refetchOffersMade,
  };
};
