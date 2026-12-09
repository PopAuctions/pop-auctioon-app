import { getApiErrorMessage } from '@/i18n/api-message';
import { ActionResponse, RequestStatus } from '@/types/types';
import { useSecureApi } from '../api/useSecureApi';
import { useCallback, useEffect, useState } from 'react';
import { PROTECTED_ENDPOINTS } from '@/config/api-config';
import { sentryErrorReport } from '@/lib/error/sentry-error-report';

// Este hook solo trae el valor de comisión (número)
// Para payment checkout completo con impuestos, shipping, etc, usar useFetchPaymentConfig
export type CommissionSaleType = 'auction' | 'online-store';

export const useFetchCommissions = (
  saleType: CommissionSaleType = 'auction'
): ActionResponse<number, string> => {
  const [data, setData] = useState<number>(0);
  const [status, setStatus] = useState<RequestStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { protectedGet } = useSecureApi();

  const fetchCommission = useCallback(async () => {
    try {
      setStatus('loading');

      const response = await protectedGet<number>({
        endpoint: `${PROTECTED_ENDPOINTS.PAYMENT.COMMISSIONS}?saleType=${saleType}`,
      });

      if (response.error) {
        setStatus('error');
        setErrorMessage(
          getApiErrorMessage(response, 'errors.payment.commissionLoadFailed')
        );
        return;
      }

      if (response.data === null || response.data === undefined) {
        setStatus('error');
        setErrorMessage('errors.payment.commissionMissing');
        return;
      }

      setData(response.data);
      setStatus('success');
    } catch (error) {
      const errorMsg =
        error instanceof Error ? error.message : 'Unknown error occurred';

      sentryErrorReport(errorMsg, 'USE_FETCH_COMMISSION - Unexpected error');

      setStatus('error');
      setErrorMessage('errors.payment.commissionLoadFailed');
    }
  }, [protectedGet, saleType]);

  useEffect(() => {
    fetchCommission();
  }, [fetchCommission]);

  return {
    data,
    status,
    refetch: fetchCommission,
    errorMessage,
    setErrorMessage,
  };
};
