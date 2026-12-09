import { act, renderHook } from '@testing-library/react-native';
import { changeLocale } from '@/i18n';
import { getApiMessageMetadata } from '@/i18n/api-message';
import { useSingleArticlePayment } from '@/hooks/pages/payment/useSingleArticlePayment';
import { useArticlesPayment } from '@/hooks/pages/payment/useArticlesPayment';

const mockSecurePost = jest.fn();
jest.mock('@/hooks/api/useSecureApi', () => ({
  useSecureApi: () => ({ securePost: mockSecurePost }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  changeLocale('es');
});

it.each([
  ['errors.payment.offerExpired', 'La oferta ha caducado.'],
  ['errors.payment.totalMismatch', 'El total del pago no coincide.'],
  ['errors.payment.invalidShippingAddress', 'La dirección no es válida.'],
])(
  'preserves the server payment error %s in both checkouts',
  async (code, message) => {
    const payload = {
      messageCode: code,
      error: { es: message, en: 'Payment rejected' },
    };
    mockSecurePost.mockResolvedValue({
      status: 400,
      error: payload.error,
      ...getApiMessageMetadata(payload),
    });
    const single = renderHook(() => useSingleArticlePayment());
    const auction = renderHook(() => useArticlesPayment());
    const params = {
      clientTotalAmount: 100,
      clientIntent: 'test-intent',
      country: 'ES',
      userAddressId: '1',
    };

    await act(async () => {
      expect(
        await single.result.current.createPayment({ ...params, articleId: '1' })
      ).toEqual({ userPaymentId: null, error: message });
      expect(
        await auction.result.current.createPayment({
          ...params,
          auctionId: '1',
          articlesIds: [1],
        })
      ).toEqual({ userPaymentId: null, error: message });
    });
    expect(single.result.current.errorMessage).toBe(message);
    expect(auction.result.current.errorMessage).toBe(message);
  }
);
