import { getApiErrorMessage } from '@/i18n/api-message';
import { useEffect, useState, useCallback } from 'react';
import { useSecureApi } from '@/hooks/api/useSecureApi';
import { sentryErrorReport } from '@/lib/error/sentry-error-report';
import { SECURE_ENDPOINTS } from '@/config/api-config';
import type {
  ActionResponse,
  GeneratedInvoice,
  Lang,
  RequestStatus,
} from '@/types/types';
import type { InvoicePayloadType } from '@/utils/schemas/invoiceSchemas';
import { useToast } from '../useToast';
import type { MessageKey } from '@/i18n';

const INVOICE_CREATED_MESSAGE =
  'invoice.createdSuccessfully' as const satisfies MessageKey;
const INVOICE_LOAD_FAILED =
  'errors.invoice.loadFailed' as const satisfies MessageKey;
const INVOICE_CREATE_FAILED =
  'errors.invoice.createFailed' as const satisfies MessageKey;

// ==================== GET INVOICE ====================
export const useGetUserInvoice = ({
  paymentID,
}: {
  paymentID: string;
}): ActionResponse<GeneratedInvoice | null, string> & {
  refetch: () => Promise<void>;
} => {
  const [data, setData] = useState<GeneratedInvoice | null>(null);
  const [status, setStatus] = useState<RequestStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { secureGet } = useSecureApi();

  const fetchUserInvoice = useCallback(async (): Promise<void> => {
    try {
      setStatus('loading');
      setErrorMessage(null);

      const response = await secureGet<GeneratedInvoice>({
        endpoint: SECURE_ENDPOINTS.USER.INVOICE.GET(paymentID),
      });

      if (response.error) {
        setStatus('error');
        setErrorMessage(getApiErrorMessage(response, INVOICE_LOAD_FAILED));
        return;
      }

      setData(response.data ?? null);
      setStatus('success');
    } catch (error) {
      const errorMsg =
        error instanceof Error ? error.message : 'Unknown error occurred';

      sentryErrorReport(errorMsg, 'USE_GET_INVOICE - Unexpected error');

      console.error('ERROR_LOAD_INVOICE_CATCH', errorMsg);

      const message = INVOICE_LOAD_FAILED;

      setStatus('error');
      setErrorMessage(message);
    }
  }, [secureGet, paymentID]);

  useEffect(() => {
    fetchUserInvoice();
  }, [fetchUserInvoice]);

  return {
    data,
    status,
    errorMessage,
    setErrorMessage,
    refetch: fetchUserInvoice,
  };
};

// ==================== CREATE Invoice ====================
export const useCreateUserInvoice = ({
  paymentID,
  locale,
}: {
  paymentID: string;
  locale: Lang;
}): ActionResponse<null, string> & {
  createUserInvoice: (data: InvoicePayloadType) => Promise<void>;
} => {
  const [status, setStatus] = useState<RequestStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { securePost } = useSecureApi();
  const { callToast } = useToast(locale);

  const createUserInvoice = async (data: InvoicePayloadType): Promise<void> => {
    try {
      setStatus('loading');
      setErrorMessage(null);

      const response = await securePost({
        endpoint: SECURE_ENDPOINTS.USER.INVOICE.CREATE(paymentID),
        data,
      });

      if (response.error) {
        setStatus('error');
        const message = getApiErrorMessage(response, INVOICE_CREATE_FAILED);
        setErrorMessage(message);
        callToast({
          variant: 'error',
          description: message,
        });

        return;
      }

      callToast({
        variant: 'success',
        description: INVOICE_CREATED_MESSAGE,
      });

      setStatus('success');
    } catch (error) {
      const errorMsg =
        error instanceof Error ? error.message : 'Unknown error occurred';

      sentryErrorReport(errorMsg, 'USE_CREATE_INVOICE - Unexpected error');

      console.error('ERROR_CREATE_INVOICE_CATCH', errorMsg);

      const message = INVOICE_CREATE_FAILED;

      setStatus('error');
      setErrorMessage(message);
    }
  };

  return {
    data: null,
    status,
    errorMessage,
    setErrorMessage,
    createUserInvoice,
  };
};
