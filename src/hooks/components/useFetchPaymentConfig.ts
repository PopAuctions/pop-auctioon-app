import { getApiErrorMessage } from '@/i18n/api-message';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSecureApi } from '@/hooks/api/useSecureApi';
import { SECURE_ENDPOINTS } from '@/config/api-config';
import { sentryErrorReport } from '@/lib/error/sentry-error-report';
import {
  ActionResponse,
  Lang,
  RequestStatus,
  CountryValue,
  PaymentShippingTax,
} from '@/types/types';

// Backend response format (diferentes nombres)
interface BackendPaymentConfig {
  taxPercentageArticles: number;
  taxForShipping: PaymentShippingTax;
  commissionsValue: {
    STANDARD: {
      PERCENTAGE: number;
      THRESHOLD: number | null;
      LABEL: string;
    };
  };
  auctionCommissionsValue?: BackendPaymentConfig['commissionsValue'];
  onlineStoreCommissionsValue?: BackendPaymentConfig['commissionsValue'];
  countries: Record<string, { label: string; value: CountryValue }[]>;
  countriesLabel: Record<string, Record<CountryValue, string>>;
}

// Frontend format (nuestro hook retorna esto)
interface PaymentConfigState {
  commission: number;
  onlineStoreCommission: number;
  shippingTaxes: PaymentShippingTax | null;
  taxPercentage: number;
  taxPercentageArticles: number;
  countries: Record<string, CountryValue[]>;
  countriesLabel: Record<string, Record<CountryValue, string>>;
}

interface PaymentConfigData {
  commission: number;
  onlineStoreCommission: number;
  shippingTaxes: PaymentShippingTax | null;
  taxPercentage: number;
  taxPercentageArticles: number;
  countries: CountryValue[];
  countryLabels: Partial<Record<CountryValue, string>>;
}

export const useFetchPaymentConfig = (
  locale: Lang
): ActionResponse<PaymentConfigData, string> => {
  const [data, setData] = useState<PaymentConfigState>({
    commission: 0,
    onlineStoreCommission: 0,
    shippingTaxes: null,
    taxPercentage: 0,
    taxPercentageArticles: 0,
    countries: {},
    countriesLabel: {},
  });
  const [status, setStatus] = useState<RequestStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { secureGet } = useSecureApi();

  const fetchPaymentConfig = useCallback(async () => {
    try {
      setStatus('loading');

      const response = await secureGet<BackendPaymentConfig>({
        endpoint: SECURE_ENDPOINTS.PAYMENT.INFO,
      });

      if (response.error) {
        setStatus('error');
        setErrorMessage(
          getApiErrorMessage(response, 'errors.payment.configLoadFailed')
        );
        return;
      }

      if (response.data === null || response.data === undefined) {
        setStatus('error');
        setErrorMessage('errors.payment.configMissing');
        return;
      }

      // Transform backend data to frontend format
      const transformedData: PaymentConfigState = {
        commission:
          response.data.auctionCommissionsValue?.STANDARD.PERCENTAGE ??
          response.data.commissionsValue.STANDARD.PERCENTAGE,
        onlineStoreCommission:
          response.data.onlineStoreCommissionsValue?.STANDARD.PERCENTAGE ??
          response.data.commissionsValue.STANDARD.PERCENTAGE,
        shippingTaxes: response.data.taxForShipping,
        taxPercentage: response.data.taxPercentageArticles,
        taxPercentageArticles: response.data.taxPercentageArticles || 0,
        // Transform countries from array of objects to array of values
        countries: Object.keys(response.data.countries).reduce(
          (acc, locale) => {
            acc[locale] = response.data!.countries[locale].map((c) => c.value);
            return acc;
          },
          {} as Record<string, CountryValue[]>
        ),
        countriesLabel: response.data.countriesLabel,
      };

      setData(transformedData);
      setStatus('success');
    } catch (error) {
      const errorMsg =
        error instanceof Error ? error.message : 'Unknown error occurred';

      sentryErrorReport(
        errorMsg,
        'USE_FETCH_PAYMENT_CONFIG - Unexpected error'
      );

      setStatus('error');
      setErrorMessage('errors.payment.configLoadFailed');
    }
  }, [secureGet]);

  useEffect(() => {
    fetchPaymentConfig();
  }, [fetchPaymentConfig]);

  const localizedData = useMemo<PaymentConfigData>(
    () => ({
      commission: data.commission,
      onlineStoreCommission: data.onlineStoreCommission,
      shippingTaxes: data.shippingTaxes,
      taxPercentage: data.taxPercentage,
      taxPercentageArticles: data.taxPercentageArticles,
      countries: data.countries[locale] ?? [],
      countryLabels: data.countriesLabel[locale] ?? {},
    }),
    [data, locale]
  );

  return {
    data: localizedData,
    status,
    errorMessage,
    setErrorMessage,
  };
};
