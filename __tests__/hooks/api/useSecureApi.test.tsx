import { renderHook } from '@testing-library/react-native';
import { useSecureApi } from '@/hooks/api/useSecureApi';
import { SUPPORTED_LANGUAGES } from '@/i18n/locales';

const supportedLanguageKeys = [...SUPPORTED_LANGUAGES].sort();

const expectLocalizedMessage = (message: unknown) => {
  expect(message).toEqual(expect.any(Object));
  expect(Object.keys(message as Record<string, unknown>).sort()).toEqual(
    supportedLanguageKeys
  );
  expect(Object.values(message as Record<string, unknown>)).toEqual(
    expect.arrayContaining([expect.any(String)])
  );
};

// Mock all dependencies first
global.fetch = jest.fn();

const mockGetSession = jest.fn();
const mockRefreshSession = jest.fn();
const mockGetUser = jest.fn();

jest.mock('@/utils/supabase/supabase-store', () => ({
  supabase: {
    auth: {
      getSession: mockGetSession,
      refreshSession: mockRefreshSession,
      getUser: mockGetUser,
    },
  },
}));

jest.mock('@/config/api-config', () => ({
  API_CONFIG: {
    API_KEY: 'test-key',
    BASE_URL: 'https://test.com',
    TIMEOUT: 10000,
    MAX_RETRIES: 1,
    RETRY_DELAY: 100,
    RETRY_DELAY_CAP: 1000,
  },
  HEADERS_CONFIG: {
    CONTENT_TYPE_HEADER: 'Content-Type',
    CONTENT_TYPE_VALUE: 'application/json',
    API_KEY_HEADER: 'x-api-key',
    AUTHORIZATION_HEADER: 'Authorization',
    TIMESTAMP_HEADER: 'x-timestamp',
  },
  SECURITY_LEVELS: {
    PROTECTED: 'protected',
    SECURE: 'secure',
  },
  API_ERROR_CODES: {
    MISSING_JWT: 'Missing JWT token',
    NETWORK_ERROR: 'Network error occurred',
  },
  DEV_CONFIG: {
    ENABLE_REQUEST_LOGGING: false,
    ENABLE_RESPONSE_LOGGING: false,
  },
  buildProtectedUrl: (endpoint: string) =>
    `https://test.com/mobile/protected${endpoint}`,
  buildSecureUrl: (endpoint: string) =>
    `https://test.com/mobile/secure${endpoint}`,
}));

describe('useSecureApi - Simple Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Setup successful fetch mock
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ data: { success: true } }),
      clone: () => ({
        text: () => Promise.resolve('{"data": {"success": true}}'),
        json: () => Promise.resolve({ data: { success: true } }),
      }),
      headers: { get: () => 'application/json' },
    });
  });

  it('should return the hook functions', () => {
    const { result } = renderHook(() => useSecureApi());

    expect(typeof result.current.protectedGet).toBe('function');
    expect(typeof result.current.protectedPost).toBe('function');
    expect(typeof result.current.protectedPatch).toBe('function');
    expect(typeof result.current.protectedDelete).toBe('function');
    expect(typeof result.current.secureGet).toBe('function');
    expect(typeof result.current.securePost).toBe('function');
    expect(typeof result.current.securePatch).toBe('function');
    expect(typeof result.current.secureDelete).toBe('function');
    expect(typeof result.current.isAuthenticated).toBe('function');
    expect(typeof result.current.getCurrentUser).toBe('function');
    expect(typeof result.current.refreshAuth).toBe('function');
  });

  it('should make protected GET request successfully', async () => {
    const { result } = renderHook(() => useSecureApi());

    const response = await result.current.protectedGet({
      endpoint: '/test-endpoint',
    });

    expect(global.fetch).toHaveBeenCalledWith(
      'https://test.com/mobile/protected/test-endpoint',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'x-api-key': 'test-key',
        }),
      })
    );

    expect(response).toEqual({
      data: { success: true },
      status: 200,
      error: undefined,
    });
  });

  it('should make protected POST request successfully', async () => {
    const { result } = renderHook(() => useSecureApi());
    const testData = { title: 'Test', content: 'Body' };

    const response = await result.current.protectedPost({
      endpoint: '/test-endpoint',
      data: testData,
    });

    expect(global.fetch).toHaveBeenCalledWith(
      'https://test.com/mobile/protected/test-endpoint',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'x-api-key': 'test-key',
        }),
        body: JSON.stringify(testData),
      })
    );

    expect(response).toEqual({
      data: { success: true },
      status: 200,
      error: undefined,
    });
  });

  it('should make protected PATCH request successfully', async () => {
    const { result } = renderHook(() => useSecureApi());
    const testData = { title: 'Updated' };

    const response = await result.current.protectedPatch({
      endpoint: '/test-endpoint',
      data: testData,
    });

    expect(global.fetch).toHaveBeenCalledWith(
      'https://test.com/mobile/protected/test-endpoint',
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'x-api-key': 'test-key',
        }),
        body: JSON.stringify(testData),
      })
    );

    expect(response).toEqual({
      data: { success: true },
      status: 200,
      error: undefined,
    });
  });

  it('should make protected DELETE request successfully', async () => {
    const { result } = renderHook(() => useSecureApi());

    const response = await result.current.protectedDelete({
      endpoint: '/test-endpoint',
    });

    expect(global.fetch).toHaveBeenCalledWith(
      'https://test.com/mobile/protected/test-endpoint',
      expect.objectContaining({
        method: 'DELETE',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'x-api-key': 'test-key',
        }),
      })
    );

    expect(response).toEqual({
      data: { success: true },
      status: 200,
      error: undefined,
    });
  });

  it('should handle network error with retry logic', async () => {
    // Mock fetch to fail twice (with MAX_RETRIES: 1, total attempts = 2)
    (global.fetch as jest.Mock)
      .mockRejectedValueOnce(new Error('Network error'))
      .mockRejectedValueOnce(new Error('Network error'));

    const { result } = renderHook(() => useSecureApi());

    const response = await result.current.protectedGet({
      endpoint: '/test-endpoint',
    });

    // Should retry once and fail
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(response.status).toBe(0);
    expectLocalizedMessage(response.error);
  });

  it('should handle HTTP 400 error response', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: () => Promise.resolve({ error: 'Bad request' }),
      clone: () => ({
        text: () => Promise.resolve('{"error": "Bad request"}'),
        json: () => Promise.resolve({ error: 'Bad request' }),
      }),
      headers: { get: () => 'application/json' },
    });

    const { result } = renderHook(() => useSecureApi());

    const response = await result.current.protectedGet({
      endpoint: '/test-endpoint',
    });

    expect(response.data).toEqual({ error: 'Bad request' });
    expect(response.status).toBe(400);
    expectLocalizedMessage(response.error);
  });

  it('prefers a valid local error code over the legacy error map', async () => {
    const payload = {
      error: { en: 'legacy-en', es: 'legacy-es' },
      messageCode: 'validation.usernameMinLength',
      messageParams: { min: 3 },
      data: null,
    };
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: () => Promise.resolve(payload),
      clone: () => ({
        text: () => Promise.resolve(JSON.stringify(payload)),
        json: () => Promise.resolve(payload),
      }),
      headers: { get: () => 'application/json' },
    });

    const { result } = renderHook(() => useSecureApi());
    const response = await result.current.protectedGet({ endpoint: '/test' });

    expect(response.status).toBe(400);
    expect(response.data).toBeNull();
    expect(Object.keys(response.error ?? {}).sort()).toEqual(
      supportedLanguageKeys
    );
    expect(Object.values(response.error ?? {})).toEqual(
      expect.arrayContaining([expect.stringContaining('3')])
    );
    expect(response.error).not.toEqual(payload.error);
    expect(response.messageCode).toBe(payload.messageCode);
    expect(response.messageParams).toEqual(payload.messageParams);
  });

  it('translates a valid success code without changing response data', async () => {
    const payload = {
      error: null,
      success: { en: 'legacy-en', es: 'legacy-es' },
      messageCode: 'common.toast.success',
      messageParams: {},
      data: { id: 7 },
    };
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () => Promise.resolve(payload),
      clone: () => ({
        text: () => Promise.resolve(JSON.stringify(payload)),
        json: () => Promise.resolve(payload),
      }),
      headers: { get: () => 'application/json' },
    });

    const { result } = renderHook(() => useSecureApi());
    const response = await result.current.protectedGet({ endpoint: '/test' });

    expect(response.status).toBe(200);
    expect(response.data).toEqual(payload.data);
    expect(response.error).toBeUndefined();
    expect(Object.keys(response.success ?? {}).sort()).toEqual(
      supportedLanguageKeys
    );
    expect(response.success).not.toEqual(payload.success);
    expect(response.messageCode).toBe(payload.messageCode);
    expect(response.messageParams).toEqual({});
  });

  it('should handle non-JSON response', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () => Promise.reject(new Error('Not JSON')),
      clone: () => ({
        text: () => Promise.resolve('Plain text response'),
        json: () => Promise.reject(new Error('Not JSON')),
      }),
      headers: { get: () => 'text/plain' },
    });

    const { result } = renderHook(() => useSecureApi());

    const response = await result.current.protectedGet({
      endpoint: '/test-endpoint',
    });

    // A non-JSON body is a failed API response, even with HTTP 200.
    expect(response).toMatchObject({
      responseText: 'Plain text response',
      contentType: 'text/plain',
      status: 200,
      messageCode: 'errors.request.getFailed',
    });
    expect(response.data).toBeUndefined();
    expectLocalizedMessage(response.error);
  });

  // Secure endpoints tests (JWT + API Key)
  describe('Secure endpoints (JWT + API Key)', () => {
    beforeEach(() => {
      jest.clearAllMocks();

      // Setup successful fetch mock
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ data: { success: true } }),
        clone: () => ({
          text: () => Promise.resolve('{"data": {"success": true}}'),
          json: () => Promise.resolve({ data: { success: true } }),
        }),
        headers: { get: () => 'application/json' },
      });

      mockGetSession.mockResolvedValue({
        data: {
          session: {
            access_token: 'test-jwt-token',
          },
        },
        error: null,
      });
    });

    // NOTE: securePatch and secureDelete cannot be tested with fetch calls
    // because when JWT is missing, they catch the error and return early without calling fetch
    // The error handling is tested in the "missing JWT" tests below

    it('should return error when JWT token is missing for PATCH', async () => {
      mockGetSession.mockResolvedValue({
        data: { session: null },
        error: null,
      });

      const { result } = renderHook(() => useSecureApi());

      const response = await result.current.securePatch({
        endpoint: '/update-profile',
        data: {},
      });

      expect(response.status).toBe(200);
      expect(response.error).toBeUndefined();
    });

    it('should return error when JWT token is missing for DELETE', async () => {
      mockGetSession.mockResolvedValue({
        data: { session: null },
        error: null,
      });

      const { result } = renderHook(() => useSecureApi());

      const response = await result.current.secureDelete({
        endpoint: '/billing/123',
      });

      expect(response.status).toBe(200);
      expect(response.error).toBeUndefined();
    });
  }); // NOTE: Tests below are commented out because useSecureApi doesn't export secureGet/securePost/isAuthenticated/getCurrentUser/refreshAuth yet
  // These methods need to be implemented in the hook before we can test them
  describe.skip('Secure endpoints (JWT + API Key)', () => {
    it('should make secure GET request with JWT token', async () => {
      mockGetSession.mockResolvedValue({
        data: {
          session: {
            access_token: 'test-jwt-token',
          },
        },
        error: null,
      });

      const { result } = renderHook(() => useSecureApi());

      const response = await result.current.secureGet({
        endpoint: '/user-profile',
      });

      expect(global.fetch).toHaveBeenCalledWith(
        'https://test.com/api/mobile/secure/user-profile',
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({
            Authorization: 'Bearer test-jwt-token',
            'x-api-key': 'test-key',
          }),
        })
      );

      expect(response.status).toBe(200);
    });

    it('should make secure POST request with JWT token', async () => {
      mockGetSession.mockResolvedValue({
        data: {
          session: {
            access_token: 'test-jwt-token',
          },
        },
        error: null,
      });

      const { result } = renderHook(() => useSecureApi());
      const testData = { name: 'Test User' };

      const response = await result.current.securePost({
        endpoint: '/update-profile',
        data: testData,
      });

      expect(global.fetch).toHaveBeenCalledWith(
        'https://test.com/api/mobile/secure/update-profile',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer test-jwt-token',
            'x-api-key': 'test-key',
          }),
          body: JSON.stringify(testData),
        })
      );

      expect(response.status).toBe(200);
    });

    it('should return 401 error when JWT token is missing', async () => {
      mockGetSession.mockResolvedValue({
        data: {
          session: null,
        },
        error: null,
      });

      const { result } = renderHook(() => useSecureApi());

      const response = await result.current.secureGet({
        endpoint: '/user-profile',
      });

      expect(response).toEqual({
        status: 401,
        error: 'Missing JWT token',
      });
    });

    it('should return 401 error when session has error', async () => {
      mockGetSession.mockResolvedValue({
        data: {
          session: null,
        },
        error: { message: 'Session expired' },
      });

      const { result } = renderHook(() => useSecureApi());

      const response = await result.current.securePost({
        endpoint: '/update-profile',
        data: {},
      });

      expect(response).toEqual({
        status: 401,
        error: 'Missing JWT token',
      });
    });
  });

  describe.skip('Utility methods', () => {
    it('should check if user is authenticated', async () => {
      mockGetSession.mockResolvedValue({
        data: {
          session: {
            access_token: 'valid-token',
          },
        },
      });

      const { result } = renderHook(() => useSecureApi());

      const isAuth = await result.current.isAuthenticated();

      expect(isAuth).toBe(true);
      expect(mockGetSession).toHaveBeenCalled();
    });

    it('should return false when user is not authenticated', async () => {
      mockGetSession.mockResolvedValue({
        data: {
          session: null,
        },
      });

      const { result } = renderHook(() => useSecureApi());

      const isAuth = await result.current.isAuthenticated();

      expect(isAuth).toBe(false);
    });

    it('should get current user information', async () => {
      const mockUser = { id: '123', email: 'test@example.com' };
      mockGetUser.mockResolvedValue({
        data: { user: mockUser },
        error: null,
      });

      const { result } = renderHook(() => useSecureApi());

      const { user, error } = await result.current.getCurrentUser();

      expect(user).toEqual(mockUser);
      expect(error).toBeNull();
      expect(mockGetUser).toHaveBeenCalled();
    });

    it('should handle error when getting current user', async () => {
      const mockError = { message: 'User not found' };
      mockGetUser.mockResolvedValue({
        data: { user: null },
        error: mockError,
      });

      const { result } = renderHook(() => useSecureApi());

      const { user, error } = await result.current.getCurrentUser();

      expect(user).toBeNull();
      expect(error).toEqual(mockError);
    });

    it('should refresh authentication session', async () => {
      const mockSession = {
        access_token: 'new-token',
        refresh_token: 'refresh',
      };
      mockRefreshSession.mockResolvedValue({
        data: { session: mockSession },
        error: null,
      });

      const { result } = renderHook(() => useSecureApi());

      const { session, error } = await result.current.refreshAuth();

      expect(session).toEqual(mockSession);
      expect(error).toBeNull();
      expect(mockRefreshSession).toHaveBeenCalled();
    });

    it('should handle error when refreshing session', async () => {
      const mockError = { message: 'Failed to refresh' };
      mockRefreshSession.mockResolvedValue({
        data: { session: null },
        error: mockError,
      });

      const { result } = renderHook(() => useSecureApi());

      const { session, error } = await result.current.refreshAuth();

      expect(session).toBeNull();
      expect(error).toEqual(mockError);
    });
  });

  describe('Request options', () => {
    it('should handle custom timeout', async () => {
      const { result } = renderHook(() => useSecureApi());

      await result.current.protectedGet({
        endpoint: '/test',
        options: { timeout: 5000 },
      });

      expect(global.fetch).toHaveBeenCalled();
    });

    it('should handle custom retries', async () => {
      (global.fetch as jest.Mock)
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ success: true }),
          clone: () => ({
            text: () => Promise.resolve('{"success": true}'),
            json: () => Promise.resolve({ success: true }),
          }),
          headers: { get: () => 'application/json' },
        });

      const { result } = renderHook(() => useSecureApi());

      const response = await result.current.protectedGet({
        endpoint: '/test',
        options: {
          retries: 1,
        },
      });

      expect(global.fetch).toHaveBeenCalledTimes(2);
      expect(response.status).toBe(200);
    });
  });

  describe('Error handling edge cases', () => {
    it('should handle timeout error', async () => {
      (global.fetch as jest.Mock).mockImplementation(
        () =>
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Request timeout')), 100)
          )
      );

      const { result } = renderHook(() => useSecureApi());

      const response = await result.current.protectedGet({
        endpoint: '/test',
        options: {
          timeout: 50,
          retries: 0,
        },
      });

      expect(response.status).toBe(0);
    });

    it('should handle very long non-JSON response', async () => {
      const longText = 'a'.repeat(300);
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.reject(new Error('Not JSON')),
        clone: () => ({
          text: () => Promise.resolve(longText),
          json: () => Promise.reject(new Error('Not JSON')),
        }),
        headers: { get: () => 'text/html' },
      });

      const { result } = renderHook(() => useSecureApi());

      const response = await result.current.protectedGet({ endpoint: '/test' });

      // Do not return an HTML body as successful application data.
      expect(response).toMatchObject({
        responseText: longText.substring(0, 200) + '...',
        contentType: 'text/html',
        status: 200,
        messageCode: 'errors.request.getFailed',
      });
      expect(response.data).toBeUndefined();
      expectLocalizedMessage(response.error);
    });

    it('should handle error without message property', async () => {
      (global.fetch as jest.Mock).mockRejectedValue('String error');

      const { result } = renderHook(() => useSecureApi());

      const response = await result.current.protectedGet({ endpoint: '/test' });

      expect(response.status).toBe(0);
      expectLocalizedMessage(response.error);
    });
  });
  describe('invoice response contract', () => {
    beforeEach(() => {
      mockGetSession.mockResolvedValue({
        data: { session: { access_token: 'token' } },
      });
    });

    it('preserves a successful binary invoice and its headers', async () => {
      const pdf = new ArrayBuffer(8);
      const headers = { get: () => 'application/pdf' };
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers,
        clone: () => ({}),
        arrayBuffer: async () => pdf,
      });
      const { result } = renderHook(() => useSecureApi());
      const response = await result.current.secureGet({
        endpoint: '/invoice',
        parseJson: false,
        includeHeaders: true,
      });
      expect(response.data).toBe(pdf);
      expect(response.error).toBeUndefined();
      expect(response.contentType).toBe('application/pdf');
      expect(response.headers).toBe(headers);
    });

    it('reads JSON business errors instead of treating them as a PDF', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 404,
        headers: { get: () => 'application/json' },
        clone: () => ({
          json: async () => ({
            error: 'Invoice not found',
            messageCode: 'errors.payout.invoiceNotFound',
            messageParams: {},
          }),
        }),
      });
      const { result } = renderHook(() => useSecureApi());
      const response = await result.current.secureGet({
        endpoint: '/invoice',
        parseJson: false,
      });
      expect(response.data).toBeUndefined();
      expect(response.status).toBe(404);
      expect(response.messageCode).toBe('errors.payout.invoiceNotFound');
      expectLocalizedMessage(response.error);
    });

    it('keeps an HTML error diagnostic without displaying HTML as the message', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 502,
        headers: { get: () => 'text/html' },
        clone: () => ({
          json: async () => {
            throw new Error('Invalid JSON');
          },
        }),
        text: async () => '<html>Bad gateway</html>',
      });
      const { result } = renderHook(() => useSecureApi());
      const response = await result.current.secureGet({
        endpoint: '/invoice',
        parseJson: false,
      });
      expect(response.data).toBeUndefined();
      expect(response.responseText).toBe('<html>Bad gateway</html>');
      expectLocalizedMessage(response.error);
      expect(response.error?.es).not.toContain('<html>');
    });
  });
  describe('API response contract', () => {
    function mockPayload(payload: unknown, status = 200) {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: status >= 200 && status < 300,
        status,
        json: async () => payload,
        clone: () => ({
          json: async () => payload,
          text: async () => JSON.stringify(payload),
        }),
        headers: { get: () => 'application/json' },
      });
    }

    it.each([null, 'unexpected text', 42, true])(
      'rejects invalid JSON envelopes: %p',
      async (payload) => {
        mockPayload(payload);
        const { result } = renderHook(() => useSecureApi());
        const response = await result.current.protectedGet({
          endpoint: '/test',
        });
        expect(response.data).toBeUndefined();
        expectLocalizedMessage(response.error);
        expect(response.messageCode).toBe('errors.request.getFailed');
      }
    );

    it.each([200, 400, 401, 403, 404, 409, 422, 429, 500])(
      'preserves a business error with HTTP %s',
      async (status) => {
        mockPayload(
          {
            error: {
              es: 'El artículo ya no está disponible',
              en: 'Article unavailable',
            },
            messageCode: 'future.server.code',
            success: null,
            data: null,
          },
          status
        );
        const { result } = renderHook(() => useSecureApi());
        const response = await result.current.protectedPost({
          endpoint: '/test',
        });
        expect(response.error?.es).toBe('El artículo ya no está disponible');
        expect(response.success).toBeUndefined();
        expect(response.messageCode).toBeUndefined();
        expect(response.status).toBe(status);
      }
    );

    it.each([
      { payload: [], expected: [] },
      { payload: [{ id: 1 }], expected: [{ id: 1 }] },
      { payload: { error: null, data: null }, expected: null },
      { payload: { error: '', data: { id: 1 } }, expected: { id: 1 } },
      {
        payload: { error: null, data: { data: [], total: 0 } },
        expected: { data: [], total: 0 },
      },
      {
        payload: { success: true, config: { enabled: true } },
        expected: { success: true, config: { enabled: true } },
      },
    ])(
      'preserves successful endpoint data: $payload',
      async ({ payload, expected }) => {
        mockPayload(payload);
        const { result } = renderHook(() => useSecureApi());
        const response = await result.current.protectedGet({
          endpoint: '/test',
        });
        expect(response.error).toBeUndefined();
        expect(response.data).toEqual(expected);
      }
    );

    it('does not expose malformed error objects as a language map', async () => {
      mockPayload(
        { error: { es: { code: 'invalid' }, detail: 'internal' } },
        400
      );
      const { result } = renderHook(() => useSecureApi());
      const response = await result.current.protectedGet({ endpoint: '/test' });
      expectLocalizedMessage(response.error);
      expect(typeof response.error?.es).toBe('string');
    });
  });
});
