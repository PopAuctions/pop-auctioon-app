import { getCurrentLocale, isMessageKey, t, type MessageKey } from '@/i18n';
import { SUPPORTED_LANGUAGES, type Lang } from '@/i18n/locales';
import type { LangMap } from '@/types/types';

export type ApiMessageParam = string | number | boolean;
export type ApiMessageParams = Readonly<Record<string, ApiMessageParam>>;
export type ApiMessageField = 'error' | 'success';

export type ApiMessageMetadata = {
  messageCode: MessageKey;
  messageParams: ApiMessageParams;
};

function isApiMessageParams(value: unknown): value is ApiMessageParams {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every(
      (param) =>
        typeof param === 'string' ||
        typeof param === 'number' ||
        typeof param === 'boolean'
    )
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getApiMessageMetadata(
  payload: unknown
): ApiMessageMetadata | undefined {
  if (!isRecord(payload) || !isMessageKey(payload.messageCode)) {
    return undefined;
  }

  const params = payload.messageParams ?? {};
  if (!isApiMessageParams(params)) return undefined;

  return {
    messageCode: payload.messageCode,
    messageParams: params,
  };
}

export function createLocalizedMessage(
  messageCode: MessageKey,
  messageParams: ApiMessageParams = {}
): LangMap {
  return Object.fromEntries(
    SUPPORTED_LANGUAGES.map((locale) => [
      locale,
      String(t(messageCode, { ...messageParams, locale })),
    ])
  ) as LangMap;
}

function getLegacyMessage(
  payload: Record<string, unknown>,
  field: ApiMessageField
): LangMap | undefined {
  const legacyMessage = payload[field];

  if (
    isRecord(legacyMessage) &&
    SUPPORTED_LANGUAGES.some(
      (locale) => typeof legacyMessage[locale] === 'string'
    )
  ) {
    return Object.fromEntries(
      SUPPORTED_LANGUAGES.filter(
        (locale) => typeof legacyMessage[locale] === 'string'
      ).map((locale) => [locale, legacyMessage[locale]])
    ) as LangMap;
  }

  if (typeof legacyMessage === 'string' && legacyMessage.trim()) {
    return Object.fromEntries(
      SUPPORTED_LANGUAGES.map((locale) => [locale, legacyMessage])
    ) as LangMap;
  }

  return undefined;
}

export function resolveApiMessage(
  payload: unknown,
  field: ApiMessageField
): LangMap | undefined {
  if (!isRecord(payload) || payload[field] == null) return undefined;

  const metadata = getApiMessageMetadata(payload);
  return metadata
    ? createLocalizedMessage(metadata.messageCode, metadata.messageParams)
    : getLegacyMessage(payload, field);
}

/**
 * Resolves an API message at the UI boundary. New endpoints provide stable
 * message metadata; released endpoints can still provide their legacy map.
 */
export function resolveApiResponseMessage(
  response: {
    messageCode?: MessageKey;
    messageParams?: ApiMessageParams;
    error?: unknown;
    success?: unknown;
    data?: unknown;
  },
  field: ApiMessageField,
  locale: Lang,
  fallback: MessageKey
): string {
  const metadata = getApiMessageMetadata(response);
  if (metadata) {
    return String(
      t(metadata.messageCode, {
        ...metadata.messageParams,
        locale,
      })
    );
  }

  const legacyMessage =
    field === 'error' ? response.error : (response.success ?? response.data);

  if (isRecord(legacyMessage) && typeof legacyMessage[locale] === 'string') {
    return legacyMessage[locale];
  }

  if (typeof legacyMessage === 'string' && legacyMessage.trim())
    return legacyMessage;

  return String(t(fallback, { locale }));
}

/** Preserve server text and interpolation parameters when storing an API error. */
export function getApiErrorMessage(
  response: Parameters<typeof resolveApiResponseMessage>[0] | undefined,
  fallback: MessageKey
): string {
  const metadata = getApiMessageMetadata(response);
  if (metadata && Object.keys(metadata.messageParams).length === 0) {
    return metadata.messageCode;
  }
  const locale = getCurrentLocale();
  const message = resolveApiMessage(response, 'error');
  return message?.[locale] ?? fallback;
}

/** API errors can be translated server text or a local fallback key. */
export function formatApiDisplayMessage(
  message: string,
  options?: { locale?: Lang }
): string {
  return isMessageKey(message) ? String(t(message, options)) : message;
}
