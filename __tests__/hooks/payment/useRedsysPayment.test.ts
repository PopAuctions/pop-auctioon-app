import { act, renderHook } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import { changeLocale, t } from '@/i18n';
import { getApiMessageMetadata } from '@/i18n/api-message';
import { useRedsysPayment } from '@/hooks/payment/useRedsysPayment';

const mockSecurePost = jest.fn();
jest.mock('@/hooks/api/useSecureApi', () => ({
  useSecureApi: () => ({ securePost: mockSecurePost }),
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));

beforeEach(() => {
  jest.resetAllMocks();
  changeLocale('es');
});

describe.each(['online_store', 'auction_73'])(
  'Redsys session for %s',
  (type) => {
    it.each([
      [
        'errors.server.internal',
        'ignored legacy message',
        'errors.server.internal',
      ],
      [
        'errors.payment.configurationUnavailable',
        'La configuración del pago no está disponible.',
        null,
      ],
    ])(
      'returns the current server error %s directly to the checkout',
      async (code, message, knownCode) => {
        const payload = {
          messageCode: code,
          error: { es: message, en: message },
        };
        mockSecurePost.mockResolvedValue({
          status: 400,
          error: payload.error,
          ...getApiMessageMetadata(payload),
        });
        const { result } = renderHook(() => useRedsysPayment({ type }));
        const initialize = result.current.initializePaymentSession;
        const expected = knownCode
          ? t('errors.server.internal', { locale: 'es' })
          : message;

        await act(async () => {
          expect(await initialize(100, [1])).toEqual({
            redsysOrderId: null,
            error: expected,
          });
          mockSecurePost.mockResolvedValue({
            status: 400,
            error: { es: 'Otro error', en: 'Another error' },
          });
          expect(await initialize(100, [1])).toEqual({
            redsysOrderId: null,
            error: 'Otro error',
          });
        });
        expect(result.current.errorMessage).toBe('Otro error');
        expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
      }
    );

    it('returns a fallback for an incomplete session', async () => {
      mockSecurePost.mockResolvedValue({ data: { redsysOrder: '123' } });
      const { result } = renderHook(() => useRedsysPayment({ type }));
      await act(async () => {
        expect(await result.current.initializePaymentSession(100, [1])).toEqual(
          {
            redsysOrderId: null,
            error: 'errors.payment.redsysSessionCreateFailed',
          }
        );
      });
      expect(result.current.isLoading).toBe(false);
    });

    it('returns a fallback when session preparation throws', async () => {
      mockSecurePost.mockRejectedValue(new Error('Request failed'));
      const { result } = renderHook(() => useRedsysPayment({ type }));
      await act(async () => {
        expect(await result.current.initializePaymentSession(100, [1])).toEqual(
          {
            redsysOrderId: null,
            error: 'errors.payment.redsysPrepareUnexpected',
          }
        );
      });
      expect(result.current.isLoading).toBe(false);
    });

    it('preserves the successful session and opens its payment URL', async () => {
      mockSecurePost.mockResolvedValue({
        data: { redsysOrder: '123', launchUrl: 'https://example.com/pay' },
      });
      jest
        .mocked(WebBrowser.openAuthSessionAsync)
        .mockResolvedValue({ type: 'cancel' });
      const { result } = renderHook(() => useRedsysPayment({ type }));
      await act(async () => {
        expect(await result.current.initializePaymentSession(100, [1])).toEqual(
          {
            redsysOrderId: '123',
            error: null,
          }
        );
      });
      expect(result.current.errorMessage).toBeNull();
      expect(result.current.status).toBe('success');
      await act(async () => {
        await result.current.openPaymentBrowser();
      });
      expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith(
        'https://example.com/pay',
        'popauctioonapp://'
      );
    });
  }
);
