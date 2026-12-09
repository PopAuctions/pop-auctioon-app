import { getApiErrorMessage } from '@/i18n/api-message';
import { useState, useCallback } from 'react';
import { useSecureApi } from '@/hooks/api/useSecureApi';
import { SECURE_ENDPOINTS } from '@/config/api-config';
import { REQUEST_STATUS } from '@/constants';
import type { RequestStatus } from '@/types/types';
import type { MessageKey } from '@/i18n';

const DISCOUNT_CODE_INVALID =
  'screens.payments.invalidDiscountCode' as const satisfies MessageKey;
const DISCOUNT_CODE_VALIDATION_FAILED =
  'errors.discountCode.validationFailed' as const satisfies MessageKey;

/**
 * Backend response for discount code validation
 */
interface DiscountCodeResponse {
  valid: boolean;
  amount: number;
}

/**
 * Hook to validate discount codes
 * Calls backend to check if code is valid and get discount amount
 *
 * @example
 * ```typescript
 * const { validateCode, isValidating, discountData, clearDiscount } = useGetDiscountCode();
 *
 * const handleApply = async () => {
 *   const result = await validateCode('SUMMER2024');
 *   if (result) {
 *     // discountData now contains { code, discountAmount, ... }
 *   }
 * };
 * ```
 */
export const useGetDiscountCode = () => {
  const { secureGet } = useSecureApi();
  const [status, setStatus] = useState<RequestStatus>(REQUEST_STATUS.idle);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [discountData, setDiscountData] = useState<{
    code: string;
    amount: number;
  } | null>(null);

  /**
   * Validate a discount code with the backend
   * @param code - Discount code to validate
   * @returns object with isValid flag and discount data if valid
   */
  const validateCode = useCallback(
    async (
      code: string
    ): Promise<{
      isValid: boolean;
      data: { code: string; amount: number } | null;
      error: string | null;
    }> => {
      setStatus(REQUEST_STATUS.loading);
      setErrorMessage(null);

      try {
        const cleanCode = code.trim().toUpperCase();
        const response = await secureGet<DiscountCodeResponse>({
          endpoint: SECURE_ENDPOINTS.DISCOUNT.VALIDATE(cleanCode),
        });

        if (response.error) {
          const error = getApiErrorMessage(response, DISCOUNT_CODE_INVALID);
          setErrorMessage(error);
          setStatus(REQUEST_STATUS.error);
          setDiscountData(null);
          return { isValid: false, data: null, error };
        }

        if (!response.data || !response.data.valid) {
          const error = getApiErrorMessage(response, DISCOUNT_CODE_INVALID);
          setErrorMessage(error);
          setStatus(REQUEST_STATUS.error);
          setDiscountData(null);
          return { isValid: false, data: null, error };
        }

        // Valid discount code - guardar code junto con amount
        const discountInfo = {
          code: cleanCode,
          amount: response.data.amount,
        };
        setDiscountData(discountInfo);
        setStatus(REQUEST_STATUS.success);
        setErrorMessage(null);
        return { isValid: true, data: discountInfo, error: null };
      } catch {
        setErrorMessage(DISCOUNT_CODE_VALIDATION_FAILED);
        setStatus(REQUEST_STATUS.error);
        setDiscountData(null);
        return {
          isValid: false,
          data: null,
          error: DISCOUNT_CODE_VALIDATION_FAILED,
        };
      }
    },
    [secureGet]
  );

  /**
   * Clear current discount data and reset state
   */
  const clearDiscount = useCallback(() => {
    setDiscountData(null);
    setStatus(REQUEST_STATUS.idle);
    setErrorMessage(null);
  }, []);

  return {
    validateCode,
    isValidating: status === REQUEST_STATUS.loading,
    status,
    errorMessage,
    discountData,
    clearDiscount,
  };
};
