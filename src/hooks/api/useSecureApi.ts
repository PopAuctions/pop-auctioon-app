import { useCallback } from 'react';
import { supabase } from '@/utils/supabase/supabase-store';
import {
  API_CONFIG,
  HEADERS_CONFIG,
  buildProtectedUrl,
  buildSecureUrl,
} from '@/config/api-config';
import { ApiEndpoint, LangMap } from '@/types/types';
import { sentryErrorReport } from '@/lib/error/sentry-error-report';
import {
  createLocalizedMessage,
  getApiMessageMetadata,
  resolveApiMessage,
  type ApiMessageMetadata,
} from '@/i18n/api-message';
import type { MessageKey } from '@/i18n';

const REQUEST_GET_FAILED = 'errors.request.getFailed' satisfies MessageKey;
const REQUEST_UPDATE_FAILED =
  'errors.request.updateFailed' satisfies MessageKey;
const REQUEST_DELETE_FAILED =
  'errors.request.deleteFailed' satisfies MessageKey;
const SERVER_CONNECTION_FAILED =
  'errors.server.connection' satisfies MessageKey;

interface ApiResponse<T = any> {
  data: T;
  error: LangMap;
  success: LangMap;
  messageCode: ApiMessageMetadata['messageCode'];
  messageParams: ApiMessageMetadata['messageParams'];
  responseText: string;
  status: number;
  contentType: string;
  headers?: Headers;
}

interface RequestOptions {
  timeout?: number;
  retries?: number;
}

export const useSecureApi = () => {
  // Función auxiliar para crear headers básicos
  const createBaseHeaders = useCallback(() => {
    return {
      [HEADERS_CONFIG.CONTENT_TYPE_HEADER]: HEADERS_CONFIG.CONTENT_TYPE_VALUE,
      [HEADERS_CONFIG.API_KEY_HEADER]: API_CONFIG.API_KEY,
      [HEADERS_CONFIG.TIMESTAMP_HEADER]: Date.now().toString(),
    };
  }, []);

  // Función auxiliar para crear headers con JWT
  const createSecureHeaders = useCallback(async () => {
    const baseHeaders = createBaseHeaders();

    try {
      // Obtener sesión actual de Supabase (with timeout protection)
      const sessionPromise = supabase.auth.getSession();
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('getSession timeout')), 10000)
      );

      const {
        data: { session },
      } = (await Promise.race([sessionPromise, timeoutPromise])) as any;

      const accessToken = session?.access_token;

      if (!accessToken) {
        return baseHeaders;
      }

      return {
        ...baseHeaders,
        [HEADERS_CONFIG.AUTHORIZATION_HEADER]: `Bearer ${accessToken}`,
      };
    } catch (error) {
      console.error('ERROR_CREATE_SECURE_HEADERS', error);
      // Return base headers if session retrieval fails
      return baseHeaders;
    }
  }, [createBaseHeaders]);

  // Función auxiliar para hacer requests HTTP
  const makeRequest = useCallback(
    async <T>(
      url: string,
      options: RequestInit,
      requestOptions: RequestOptions = {},
      parseJson: boolean = true,
      includeHeaders: boolean = false
    ): Promise<Partial<ApiResponse<T>>> => {
      const { timeout = API_CONFIG.TIMEOUT, retries = API_CONFIG.MAX_RETRIES } =
        requestOptions;

      for (let attempt = 0; attempt <= retries; attempt++) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), timeout);

          const response = await fetch(url, {
            ...options,
            signal: controller.signal,
          });

          clearTimeout(timeoutId);

          // We’ll use this clone for text/json parsing when needed
          const responseClone = response.clone();

          // Keep the released LangMap shape, deriving it from the locale registry.
          const defaultError = createLocalizedMessage(REQUEST_GET_FAILED);

          const getErrorMessage = (data: unknown): LangMap => {
            const metadata = getApiMessageMetadata(data);
            return metadata
              ? createLocalizedMessage(
                  metadata.messageCode,
                  metadata.messageParams
                )
              : (resolveApiMessage(data, 'error') ?? defaultError);
          };

          // 🔹 BINARY / NON-JSON MODE (parseJson === false)
          if (!parseJson) {
            const contentType =
              response.headers.get('content-type') || 'unknown';

            // ✅ Success: return raw binary (ArrayBuffer)
            if (response.ok) {
              const arrayBuffer = await response.arrayBuffer();

              return {
                data: arrayBuffer as T,
                status: response.status,
                error: undefined,
                contentType,
                ...(includeHeaders ? { headers: response.headers } : {}),
              };
            }

            // ❌ Error: try to parse JSON error, then text
            let errorMessage = defaultError;
            let responseText = '';
            let messageMetadata: ApiMessageMetadata | undefined;

            try {
              const maybeJson = await responseClone.json();
              errorMessage = getErrorMessage(maybeJson);
              messageMetadata = getApiMessageMetadata(maybeJson);
            } catch {
              try {
                const textResponse = await response.text();
                const safeText =
                  typeof textResponse === 'string' ? textResponse : '';
                responseText =
                  safeText.substring(0, 200) +
                  (safeText.length > 200 ? '...' : '');
              } catch {
                // ignore – keep default error + empty responseText
              }
            }

            return {
              data: undefined,
              status: response.status,
              error: errorMessage,
              responseText,
              contentType,
              ...(messageMetadata ?? {}),
              ...(includeHeaders ? { headers: response.headers } : {}),
            };
          }

          // 🔹 JSON MODE (parseJson === true) – your original logic
          let responseData: Partial<ApiResponse<T>>;
          try {
            responseData = await response.json();
          } catch {
            const textResponse = await responseClone.text();
            const safeText =
              typeof textResponse === 'string' ? textResponse : '';

            return {
              status: response.status,
              error: defaultError,
              messageCode: REQUEST_GET_FAILED,
              messageParams: {},
              responseText:
                safeText.substring(0, 200) +
                (safeText.length > 200 ? '...' : ''),
              contentType: response.headers.get('content-type') || 'unknown',
              ...(includeHeaders ? { headers: response.headers } : {}),
            };
          }

          if (responseData === null || typeof responseData !== 'object') {
            return {
              status: response.status,
              error: defaultError,
              messageCode: REQUEST_GET_FAILED,
              messageParams: {},
              ...(includeHeaders ? { headers: response.headers } : {}),
            };
          }

          const messageMetadata = getApiMessageMetadata(responseData);
          const hasError = !response.ok || Boolean(responseData.error);
          const successMessage = !hasError
            ? resolveApiMessage(responseData, 'success')
            : undefined;

          return {
            // Si responseData tiene .data, usarlo; si no, usar responseData completo
            data: (responseData.data === undefined
              ? responseData
              : responseData.data) as T | undefined,
            status: response.status,
            error: hasError ? getErrorMessage(responseData) : undefined,
            ...(successMessage ? { success: successMessage } : {}),
            ...(messageMetadata ?? {}),
            ...(includeHeaders ? { headers: response.headers } : {}),
          };
        } catch {
          if (attempt === retries) {
            break;
          }

          await new Promise((resolve) =>
            setTimeout(
              resolve,
              Math.min(
                Math.pow(2, attempt) * API_CONFIG.RETRY_DELAY,
                API_CONFIG.RETRY_DELAY_CAP
              )
            )
          );
        }
      }

      return {
        status: 0,
        error: createLocalizedMessage(SERVER_CONNECTION_FAILED),
        messageCode: SERVER_CONNECTION_FAILED,
        messageParams: {},
      };
    },
    []
  );

  // ========================================
  // MÉTODOS PROTEGIDOS (Solo API Key)
  // ========================================

  const protectedGet = useCallback(
    async <T>({
      endpoint,
      options = {},
      secureHeader = false,
    }: {
      endpoint: ApiEndpoint;
      options?: RequestOptions;
      secureHeader?: boolean;
    }): Promise<Partial<ApiResponse<T>>> => {
      try {
        const headers = secureHeader
          ? await createSecureHeaders()
          : createBaseHeaders();
        const url = buildProtectedUrl(endpoint);

        return makeRequest<T>(
          url,
          {
            method: 'GET',
            headers,
          },
          options
        );
      } catch (error) {
        sentryErrorReport(error, `${endpoint} - protectedGet failed`);
        return {
          status: 400,
          error: createLocalizedMessage(REQUEST_GET_FAILED),
        };
      }
    },
    [createBaseHeaders, makeRequest, createSecureHeaders]
  );

  const protectedPost = useCallback(
    async <T>({
      endpoint,
      data = {},
      options = {},
    }: {
      endpoint: ApiEndpoint;
      data?: any;
      options?: RequestOptions;
    }): Promise<Partial<ApiResponse<T>>> => {
      try {
        const headers = createBaseHeaders();
        const url = buildProtectedUrl(endpoint);

        return makeRequest<T>(
          url,
          {
            method: 'POST',
            headers,
            body: JSON.stringify(data),
          },
          options
        );
      } catch (error) {
        sentryErrorReport(error, `${endpoint} - protectedPost failed`);
        return {
          status: 400,
          error: createLocalizedMessage(REQUEST_GET_FAILED),
        };
      }
    },
    [createBaseHeaders, makeRequest]
  );

  const protectedPatch = useCallback(
    async <T>({
      endpoint,
      data = {},
      options = {},
    }: {
      endpoint: ApiEndpoint;
      data?: any;
      options?: RequestOptions;
    }): Promise<Partial<ApiResponse<T>>> => {
      try {
        const headers = createBaseHeaders();
        const url = buildProtectedUrl(endpoint);

        return makeRequest<T>(
          url,
          {
            method: 'PATCH',
            headers,
            body: JSON.stringify(data),
          },
          options
        );
      } catch (error) {
        sentryErrorReport(error, `${endpoint} - protectedPatch failed`);
        return {
          status: 400,
          error: createLocalizedMessage(REQUEST_UPDATE_FAILED),
        };
      }
    },
    [createBaseHeaders, makeRequest]
  );

  const protectedDelete = useCallback(
    async <T>({
      endpoint,
      options = {},
    }: {
      endpoint: ApiEndpoint;
      options?: RequestOptions;
    }): Promise<Partial<ApiResponse<T>>> => {
      try {
        const headers = createBaseHeaders();
        const url = buildProtectedUrl(endpoint);

        return makeRequest<T>(
          url,
          {
            method: 'DELETE',
            headers,
          },
          options
        );
      } catch (error) {
        sentryErrorReport(error, `${endpoint} - protectedDelete failed`);
        return {
          status: 400,
          error: createLocalizedMessage(REQUEST_DELETE_FAILED),
        };
      }
    },
    [createBaseHeaders, makeRequest]
  );

  // ========================================
  // MÉTODOS SEGUROS (JWT + API Key)
  // ========================================

  const secureGet = useCallback(
    async <T>({
      endpoint,
      options = {},
      parseJson = true,
      includeHeaders = false,
    }: {
      endpoint: ApiEndpoint;
      options?: RequestOptions;
      parseJson?: boolean;
      includeHeaders?: boolean;
    }): Promise<Partial<ApiResponse<T>>> => {
      try {
        const headers = await createSecureHeaders();
        const url = buildSecureUrl(endpoint);

        return makeRequest<T>(
          url,
          {
            method: 'GET',
            headers,
          },
          options,
          parseJson,
          includeHeaders
        );
      } catch (error) {
        sentryErrorReport(error, `${endpoint} - secureGet failed`);
        return {
          status: 400,
          error: createLocalizedMessage(REQUEST_GET_FAILED),
        };
      }
    },
    [createSecureHeaders, makeRequest]
  );

  const securePost = useCallback(
    async <T>({
      endpoint,
      data = {},
      options = {},
    }: {
      endpoint: ApiEndpoint;
      data?: any;
      options?: RequestOptions;
    }): Promise<Partial<ApiResponse<T>>> => {
      try {
        const headers = await createSecureHeaders();
        const url = buildSecureUrl(endpoint);

        // Detectar si data es FormData
        const isFormData = data instanceof FormData;

        // Si es FormData, no agregar Content-Type (fetch lo establece automáticamente)
        // y no usar JSON.stringify
        const requestHeaders = isFormData
          ? Object.fromEntries(
              Object.entries(headers).filter(
                ([key]) => key !== HEADERS_CONFIG.CONTENT_TYPE_HEADER
              )
            )
          : headers;

        return makeRequest<T>(
          url,
          {
            method: 'POST',
            headers: requestHeaders,
            body: isFormData ? data : JSON.stringify(data),
          },
          options
        );
      } catch (error) {
        sentryErrorReport(error, `${endpoint} - securePost failed`);
        return {
          status: 400,
          error: createLocalizedMessage(REQUEST_GET_FAILED),
        };
      }
    },
    [createSecureHeaders, makeRequest]
  );

  const securePatch = useCallback(
    async <T>({
      endpoint,
      data = {},
      options = {},
    }: {
      endpoint: ApiEndpoint;
      data?: any;
      options?: RequestOptions;
    }): Promise<Partial<ApiResponse<T>>> => {
      try {
        const headers = await createSecureHeaders();
        const url = buildSecureUrl(endpoint);

        // Detectar si data es FormData
        const isFormData = data instanceof FormData;

        // Si es FormData, no agregar Content-Type (fetch lo establece automáticamente)
        // y no usar JSON.stringify
        const requestHeaders = isFormData
          ? Object.fromEntries(
              Object.entries(headers).filter(
                ([key]) => key !== HEADERS_CONFIG.CONTENT_TYPE_HEADER
              )
            )
          : headers;

        return makeRequest<T>(
          url,
          {
            method: 'PATCH',
            headers: requestHeaders,
            body: isFormData ? data : JSON.stringify(data),
          },
          options
        );
      } catch (error) {
        sentryErrorReport(error, `${endpoint} - securePatch failed`);
        return {
          status: 400,
          error: createLocalizedMessage(REQUEST_UPDATE_FAILED),
        };
      }
    },
    [createSecureHeaders, makeRequest]
  );

  const secureDelete = useCallback(
    async <T>({
      endpoint,
      options = {},
    }: {
      endpoint: ApiEndpoint;
      options?: RequestOptions;
    }): Promise<Partial<ApiResponse<T>>> => {
      try {
        const headers = await createSecureHeaders();
        const url = buildSecureUrl(endpoint);

        return makeRequest<T>(
          url,
          {
            method: 'DELETE',
            headers,
          },
          options
        );
      } catch (error) {
        sentryErrorReport(error, `${endpoint} - secureDelete failed`);
        return {
          status: 400,
          error: createLocalizedMessage(REQUEST_DELETE_FAILED),
        };
      }
    },
    [createSecureHeaders, makeRequest]
  );

  // ========================================
  // MÉTODOS DE UTILIDAD
  // ========================================

  // Verificar si el usuario está autenticado
  const isAuthenticated = useCallback(async (): Promise<boolean> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return !!session?.access_token;
  }, []);

  // Obtener información del usuario actual
  const getCurrentUser = useCallback(async () => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    return { user, error };
  }, []);

  // Refrescar token si es necesario
  const refreshAuth = useCallback(async () => {
    const { data, error } = await supabase.auth.refreshSession();
    return { session: data.session, error };
  }, []);

  return {
    // Métodos principales
    protectedGet,
    protectedPost,
    protectedPatch,
    protectedDelete,
    secureGet,
    securePost,
    securePatch,
    secureDelete,

    // Utilidades
    isAuthenticated,
    getCurrentUser,
    refreshAuth,
  };
};

// ========================================
// TIPOS EXPORTADOS
// ========================================

export type { ApiResponse, RequestOptions };

// ========================================
// EJEMPLOS DE USO
// ========================================

/*
// Ejemplo 1: Enviar email (PROTECTED - solo API Key)
const { protectedPost } = useSecureApi();
const result = await protectedPost({
  endpoint: '/email/send',
  data: {
    to: 'user@example.com',
    subject: 'Bienvenido',
    template: 'welcome'
  }
});

// Ejemplo 2: Obtener variables de entorno (SECURE - JWT + API Key)
const { secureGet } = useSecureApi();
const envVars = await secureGet({ endpoint: '/config/variables' });

// Ejemplo 3: Crear subasta (SECURE - JWT + API Key)
const { securePost } = useSecureApi();
const newAuction = await securePost({
  endpoint: '/auctions/create',
  data: {
    title: 'Nueva Subasta',
    startingPrice: 100,
    duration: '24h'
  }
});

// Ejemplo 4: Actualizar billing address (SECURE PATCH - JWT + API Key)
const { securePatch } = useSecureApi();
const updated = await securePatch({
  endpoint: '/user/billing/123',
  data: {
    address: '456 New St',
    city: 'New City'
  }
});

// Ejemplo 5: Eliminar billing address (SECURE DELETE - JWT + API Key)
const { secureDelete } = useSecureApi();
const deleted = await secureDelete({
  endpoint: '/user/billing/123'
});

// Ejemplo 6: Verificar autenticación
const { isAuthenticated } = useSecureApi();
const isLoggedIn = await isAuthenticated();
*/
