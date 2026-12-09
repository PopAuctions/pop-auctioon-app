import { getApiErrorMessage } from '@/i18n/api-message';
import { useSecureApi } from '@/hooks/api/useSecureApi';
import { sentryErrorReport } from '@/lib/error/sentry-error-report';
import { SECURE_ENDPOINTS } from '@/config/api-config';
import type {
  ActionResponse,
  Countries,
  CountryObject,
  Lang,
  RequestStatus,
} from '@/types/types';
import { useCallback, useEffect, useState } from 'react';
import type { MessageKey } from '@/i18n';

const COUNTRIES_LOAD_ERROR =
  'errors.country.listLoadFailed' as const satisfies MessageKey;

export const useFetchAvailableCountries = (
  locale: Lang
): ActionResponse<CountryObject[], string> & {
  refetch: () => Promise<void>;
} => {
  const [countries, setCountries] = useState<Countries | null>(null);
  const [status, setStatus] = useState<RequestStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { secureGet } = useSecureApi();

  const fetchCountries = useCallback(async () => {
    try {
      setStatus('loading');

      const response = await secureGet<Countries>({
        endpoint: SECURE_ENDPOINTS.GLOBALS.COUNTRIES,
      });

      if (response.error) {
        console.error('ERROR_LOAD_COUNTRIES', response.error);
        setStatus('error');
        setErrorMessage(getApiErrorMessage(response, COUNTRIES_LOAD_ERROR));
        return;
      }

      setCountries(response.data as Countries);
      setStatus('success');
    } catch (error) {
      const errorMsg =
        error instanceof Error ? error.message : 'Unknown error occurred';

      sentryErrorReport(errorMsg, 'USE_GET_COUNTRIES - Unexpected error');

      console.error('ERROR_LOAD_COUNTRIES_CATCH', errorMsg);

      setStatus('error');
      setErrorMessage(COUNTRIES_LOAD_ERROR);
    }
  }, [secureGet]);

  useEffect(() => {
    fetchCountries();
  }, [fetchCountries]);

  return {
    data: (countries ? (countries[locale] ?? []) : null) as CountryObject[],
    status,
    errorMessage,
    setErrorMessage,
    refetch: fetchCountries,
  };
};
