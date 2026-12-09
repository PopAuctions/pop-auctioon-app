import { formatApiDisplayMessage } from '@/i18n/api-message';
/**
 * Pantalla de pago con Redsys
 * Patrón similar a Next.js web:
 * 1. Recibe auctionId como query param
 * 2. Carga artículos ganados y direcciones
 * 3. Permite seleccionar dirección de envío
 * 4. Calcula breakdown de costos (subtotal, comisión, envío, descuento)
 * 5. Aplica códigos de descuento
 * 6. Crea sesión Redsys y abre la pasarela en browser
 */

import { useState, useMemo, useCallback, useEffect } from 'react';
import { View, ScrollView } from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from '@/hooks/i18n/useTranslation';
import { isMessageKey } from '@/i18n';
import { useGetWonArticles } from '@/hooks/pages/payment/useGetWonArticles';
import { useGetAddresses } from '@/hooks/pages/address/useGetAddresses';
import { useRedsysPayment } from '@/hooks/payment/useRedsysPayment';
import { usePaymentSubmission } from '@/hooks/payment/usePaymentSubmission';
import { useFetchPaymentConfig } from '@/hooks/components/useFetchPaymentConfig';
import { useGetDiscountCode } from '@/hooks/pages/payment/useGetDiscountCode';
import { useArticlesPayment } from '@/hooks/pages/payment/useArticlesPayment';
import { useToggleArticleSelection } from '@/hooks/pages/payment/useToggleArticleSelection';
import { Loading } from '@/components/ui/Loading';
import { CustomError } from '@/components/ui/CustomError';
import { CustomText } from '@/components/ui/CustomText';
import { Button } from '@/components/ui/Button';
import { AddressFormModal } from '@/components/addresses/AddressFormModal';
import { PaymentCheckoutSummary } from '@/components/payment/PaymentCheckoutSummary';
import { AddressSelector } from '@/components/payment/AddressSelector';
import { PaymentArticlesList } from '@/components/payment/PaymentArticlesList';
import { PaymentAttemptRecoveryModal } from '@/components/payment/PaymentAttemptRecoveryModal';
import { FontAwesomeIcon } from '@/components/ui/FontAwesomeIcon';
import { REQUEST_STATUS } from '@/constants';
import { useToast } from '@/hooks/useToast';
import { calculatePaymentDetails } from '@/utils/calculate-payment-details';
import { euroFormatter } from '@/utils/euroFormatter';
import { savePaymentResultContext } from '@/utils/payments/payment-result-context';
import type { CountryValue } from '@/types/types';
import { ceilToNearestTen } from '@/utils/ceilToNearestTen';
import { getArticleCommissionedPrice } from '@/utils/getArticleCommissionedPrice';
import { isValidPayableAmount } from '@/utils/is-valid-payable-amount';
import {
  INVALID_DISCOUNT_AMOUNT_ERROR,
  PAYMENT_TOAST_KEYS,
} from '@/constants/payment-errors';

export default function PaymentScreen() {
  const { locale, t } = useTranslation();
  const router = useRouter();
  const { callToast } = useToast(locale);
  const { auctionId } = useLocalSearchParams<{ auctionId: string }>();

  // Cargar artículos ganados (equivalente a getUserWonAuctionArticles en web)
  const {
    data: articlesResponse,
    status: articlesStatus,
    errorMessage: articlesError,
    refetch: refetchArticles,
  } = useGetWonArticles({ auctionId: auctionId || '' });
  const articles = useMemo(
    () => (articlesResponse ? articlesResponse.articlesWon : []),
    [articlesResponse]
  );
  const auctionCountry = useMemo(
    () => (articlesResponse ? articlesResponse.country : null),
    [articlesResponse]
  );

  // Cargar direcciones (equivalente a getUserAddresses en web)
  const {
    data: addresses,
    status: addressesStatus,
    errorMessage: addressesError,
    refetch: refetchAddresses,
  } = useGetAddresses();

  const {
    initializePaymentSession,
    openPaymentBrowser,
    isLoading: paymentLoading,
  } = useRedsysPayment({ type: `auction_${auctionId}` });
  const { createPayment, checkPaymentAttemptRecovery, rejectPayment } =
    useArticlesPayment();

  // Hook para toggle de selección de artículos (sincronizar con backend)
  const {
    toggleArticleSelection: toggleArticleSelectionBackend,
    isLoading: isTogglingArticle,
  } = useToggleArticleSelection();

  // Hook para obtener porcentaje de comisión y costos de envío dinámicos
  const { data: paymentConfig, status: commissionStatus } =
    useFetchPaymentConfig(locale);
  const isCommissionReady = commissionStatus === REQUEST_STATUS.success;

  const [selectedArticleIds, setSelectedArticleIds] = useState<number[]>([]);

  // Inicializar artículos seleccionados cuando se cargan (como en web)
  useEffect(() => {
    if (articles.length > 0 && selectedArticleIds.length === 0) {
      const allIds = articles.map((a) => a.id);
      setSelectedArticleIds(allIds);
    }
  }, [articles, selectedArticleIds.length]);

  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    null
  );
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [discountCode, setDiscountCode] = useState('');
  const { isSubmittingPayment, runPaymentSubmission } = usePaymentSubmission();
  const [paymentAttemptRecovery, setPaymentAttemptRecovery] = useState<{
    recoverableArticleIds: number[];
    recoverablePendingAttemptIds: number[];
  } | null>(null);
  const [appliedDiscount, setAppliedDiscount] = useState<{
    code: string;
    amount: number;
  } | null>(null);

  const { validateCode, isValidating: isValidatingDiscount } =
    useGetDiscountCode();

  const paymentTranslations = t('screens.payment');
  const formatter = useMemo(() => euroFormatter(locale, 2), [locale]);

  // Obtener dirección seleccionada
  const selectedAddress = useMemo(() => {
    if (!selectedAddressId || !addresses) return null;
    return addresses.find((addr) => addr.id === selectedAddressId) || null;
  }, [selectedAddressId, addresses]);

  // Calcular subtotal de artículos seleccionados
  const subtotal = useMemo(() => {
    const commissionPercentage = paymentConfig.commission;

    return articles
      .filter((article) => selectedArticleIds.includes(article.id))
      .reduce((sum, article) => {
        const soldPriceBase = article.soldPrice ?? 0;

        if (!isCommissionReady || commissionPercentage === undefined) {
          return sum + soldPriceBase;
        }

        const buyerWinningBid = ceilToNearestTen(
          getArticleCommissionedPrice(soldPriceBase, commissionPercentage)
        );

        return sum + buyerWinningBid;
      }, 0);
  }, [
    articles,
    selectedArticleIds,
    isCommissionReady,
    paymentConfig.commission,
  ]);

  const baseSubtotal = useMemo(
    () =>
      articles
        .filter((article) => selectedArticleIds.includes(article.id))
        .reduce((sum, article) => sum + (article.soldPrice ?? 0), 0),
    [articles, selectedArticleIds]
  );

  // Calcular el breakdown completo de pago
  const paymentDetails = useMemo(() => {
    // Siempre mostrar el subtotal aunque no tengamos comisión
    if (!isCommissionReady || !paymentConfig.shippingTaxes) {
      return {
        subtotal,
        commission: 0,
        shipping: 0,
        discount: 0,
        taxes: 0,
        total: subtotal,
      };
    }

    const details = calculatePaymentDetails({
      articlesAmount: subtotal,
      selectedCountry: selectedAddress?.country as CountryValue | null,
      auctionCountry: auctionCountry,
      commissionPercentage: paymentConfig.commission || 0,
      includedCommissionAmount: subtotal - baseSubtotal,
      shippingTaxes: paymentConfig.shippingTaxes,
      taxPercentageArticles: paymentConfig.taxPercentageArticles || 0,
      discount: appliedDiscount?.amount || 0,
    });

    return details;
  }, [
    subtotal,
    baseSubtotal,
    auctionCountry,
    selectedAddress,
    appliedDiscount,
    isCommissionReady,
    paymentConfig,
  ]);

  // Inicializar Payment Sheet una sola vez al montar (como en web antes de React 18)
  const toggleArticleSelection = useCallback(
    (articleId: number) => {
      const isCurrentlySelected = selectedArticleIds.includes(articleId);

      // Prevenir deselección del último artículo (como en web)
      if (isCurrentlySelected && selectedArticleIds.length === 1) {
        callToast({
          variant: 'error',
          description: 'screens.payment.cannotDeselectLastItem',
        });
        return;
      }

      // ✅ ACTUALIZACIÓN OPTIMÍSTICA: Actualizar UI inmediatamente
      const newSelectedIds = isCurrentlySelected
        ? selectedArticleIds.filter((id) => id !== articleId)
        : [...selectedArticleIds, articleId];

      setSelectedArticleIds(newSelectedIds);

      // 👇 LLAMAR AL BACKEND en background (sin bloquear UI)
      toggleArticleSelectionBackend({
        articleId,
        isSelected: !isCurrentlySelected,
      }).then(({ error }) => {
        if (error) {
          // ❌ Si falla, revertir el cambio optimista
          setSelectedArticleIds(selectedArticleIds);
          callToast({
            variant: 'error',
            description: error,
          });
        }
      });
    },
    [selectedArticleIds, callToast, toggleArticleSelectionBackend]
  );

  // Manejar aplicación de código de descuento
  const handleApplyDiscount = useCallback(async () => {
    if (!discountCode.trim()) {
      callToast({
        variant: 'warning',
        description: 'screens.payments.emptyDiscountCode',
      });
      return;
    }

    const result = await validateCode(discountCode);

    if (result.isValid && result.data) {
      const discountedTotal =
        paymentDetails.subtotal + paymentDetails.shipping - result.data.amount;

      if (!isValidPayableAmount(discountedTotal)) {
        callToast({
          variant: 'error',
          description: INVALID_DISCOUNT_AMOUNT_ERROR,
        });
        return;
      }

      setAppliedDiscount({
        code: result.data.code,
        amount: result.data.amount,
      });
      setDiscountCode('');
      callToast({
        variant: 'success',
        description: {
          code: PAYMENT_TOAST_KEYS.discountApplied,
          params: { amount: formatter.format(result.data.amount) },
        },
      });
    } else {
      // Mostrar error específico del backend si existe
      callToast({
        variant: 'error',
        description: result.error || 'screens.payments.invalidDiscountCode',
      });
    }
  }, [
    discountCode,
    validateCode,
    callToast,
    formatter,
    paymentDetails.subtotal,
    paymentDetails.shipping,
  ]);

  useEffect(() => {
    if (appliedDiscount && !isValidPayableAmount(paymentDetails.total)) {
      setAppliedDiscount(null);
      callToast({
        variant: 'error',
        description: INVALID_DISCOUNT_AMOUNT_ERROR,
      });
    }
  }, [appliedDiscount, paymentDetails.total, callToast]);

  // Remover descuento aplicado
  const handleRemoveDiscount = useCallback(() => {
    setAppliedDiscount(null);
    callToast({
      variant: 'info',
      description: PAYMENT_TOAST_KEYS.discountRemoved,
    });
  }, [callToast]);

  const createPaymentAndOpenRedsys = useCallback(
    async (confirmedPendingAttemptIds?: number[]) => {
      if (!selectedAddress || !selectedAddressId) {
        return;
      }

      try {
        const { redsysOrderId, error: sessionError } =
          await initializePaymentSession(
            paymentDetails.total,
            selectedArticleIds
          );

        if (!redsysOrderId) {
          callToast({
            variant: 'error',
            description:
              sessionError ||
              PAYMENT_TOAST_KEYS.paymentSessionPreparationFailed,
          });
          return;
        }

        const { userPaymentId, error: createPaymentError } =
          await createPayment({
            auctionId: auctionId || '',
            articlesIds: selectedArticleIds,
            clientTotalAmount: paymentDetails.total,
            clientIntent: redsysOrderId,
            country: selectedAddress.country,
            userAddressId: selectedAddressId,
            discount: appliedDiscount,
            confirmedPendingAttemptIds,
          });

        if (createPaymentError || !userPaymentId) {
          callToast({
            variant: 'error',
            description:
              createPaymentError ||
              PAYMENT_TOAST_KEYS.paymentRecordCreationFailed,
          });
          return;
        }

        await savePaymentResultContext({
          flow: 'auction',
          retryRoute: `/(tabs)/account/payment?auctionId=${auctionId}`,
          paymentId: userPaymentId,
          paymentIntent: redsysOrderId,
        });

        const browserResult = await openPaymentBrowser();

        if (!browserResult.success) {
          const shouldRejectPayment =
            browserResult.type === 'cancel' ||
            (browserResult.type === 'error' && browserResult.status === 'ko');

          if (shouldRejectPayment) {
            await rejectPayment({
              userPaymentId,
              errorCode: browserResult.error?.code,
              errorDescription: browserResult.error?.message,
            });

            router.replace('/payment-result?status=ko');
            return;
          }

          router.replace('/payment-result?status=pending');
          return;
        }

        return;
      } catch (error: any) {
        console.error('❌ [PAYMENT] Unexpected error in payment flow:', error);
        callToast({
          variant: 'error',
          description: PAYMENT_TOAST_KEYS.unexpectedProcessingError,
        });
      }
    },
    [
      selectedArticleIds,
      selectedAddressId,
      selectedAddress,
      paymentDetails.total,
      auctionId,
      appliedDiscount,
      initializePaymentSession,
      createPayment,
      rejectPayment,
      openPaymentBrowser,
      callToast,
      router,
    ]
  );

  // Check for stale local payment attempts before creating a new Redsys session.
  const handlePayment = useCallback(async () => {
    if (selectedArticleIds.length === 0) {
      callToast({
        variant: 'warning',
        description: PAYMENT_TOAST_KEYS.noItemsSelected,
      });
      return;
    }

    if (!selectedAddressId || !selectedAddress) {
      callToast({
        variant: 'warning',
        description: PAYMENT_TOAST_KEYS.selectShippingAddress,
      });
      return;
    }

    if (!isValidPayableAmount(paymentDetails.total)) {
      callToast({
        variant: 'error',
        description: INVALID_DISCOUNT_AMOUNT_ERROR,
      });
      return;
    }

    await runPaymentSubmission(async () => {
      const recoveryCheck = await checkPaymentAttemptRecovery({
        auctionId: auctionId || '',
        articleIds: selectedArticleIds,
      });

      if (recoveryCheck.error || !recoveryCheck.data) {
        callToast({
          variant: 'error',
          description:
            recoveryCheck.error || PAYMENT_TOAST_KEYS.unexpectedProcessingError,
        });
        return;
      }

      if (recoveryCheck.data.recoverablePendingAttemptIds.length > 0) {
        setPaymentAttemptRecovery(recoveryCheck.data);
        return;
      }

      await createPaymentAndOpenRedsys();
    });
  }, [
    auctionId,
    callToast,
    checkPaymentAttemptRecovery,
    createPaymentAndOpenRedsys,
    paymentDetails.total,
    runPaymentSubmission,
    selectedAddress,
    selectedAddressId,
    selectedArticleIds,
  ]);

  const handleConfirmPaymentAttemptRecovery = useCallback(() => {
    if (!paymentAttemptRecovery) {
      return;
    }

    const confirmedPendingAttemptIds =
      paymentAttemptRecovery.recoverablePendingAttemptIds;
    void runPaymentSubmission(async () => {
      setPaymentAttemptRecovery(null);
      await createPaymentAndOpenRedsys(confirmedPendingAttemptIds);
    });
  }, [
    createPaymentAndOpenRedsys,
    paymentAttemptRecovery,
    runPaymentSubmission,
  ]);

  useFocusEffect(
    useCallback(() => {
      refetchArticles?.();
    }, [refetchArticles])
  );

  if (!auctionId) {
    return (
      <CustomError
        customMessage={t('commonErrors.auctionIdRequired')}
        refreshRoute={`/(tabs)/account/payment?auctionId=${auctionId}`}
      />
    );
  }

  if (
    articlesStatus === REQUEST_STATUS.loading ||
    articlesStatus === REQUEST_STATUS.idle ||
    addressesStatus === REQUEST_STATUS.loading ||
    addressesStatus === REQUEST_STATUS.idle
  ) {
    return <Loading locale={locale} />;
  }

  if (articlesStatus === REQUEST_STATUS.error) {
    return (
      <CustomError
        customMessage={
          articlesError
            ? isMessageKey(articlesError)
              ? t(articlesError, { locale })
              : articlesError
            : undefined
        }
        refreshRoute={`/(tabs)/account/payment?auctionId=${auctionId}`}
      />
    );
  }

  if (addressesStatus === REQUEST_STATUS.error) {
    return (
      <CustomError
        customMessage={
          addressesError
            ? formatApiDisplayMessage(addressesError, { locale })
            : undefined
        }
        refreshRoute={`/(tabs)/account/payment?auctionId=${auctionId}`}
      />
    );
  }

  // Sin artículos pendientes
  if (articles.length === 0) {
    return (
      <SafeAreaView
        className='flex-1 bg-white'
        edges={['bottom']}
      >
        <View className='flex-1 items-center justify-center px-6'>
          <CustomText
            type='h2'
            className='mb-4 text-center text-cinnabar'
          >
            {paymentTranslations.noPendingItems}
          </CustomText>
          <CustomText
            type='body'
            className='text-center'
          >
            {paymentTranslations.noPendingItemsDescription}
          </CustomText>
          <Button
            mode='primary'
            onPress={() => router.back()}
            className='mt-6'
          >
            {t('commonActions.close')}
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      className='flex-1 bg-white'
      edges={['bottom']}
    >
      <ScrollView
        className='flex-1'
        contentContainerClassName='px-6 py-6'
      >
        {/* Alerta de verificación */}
        <View className='border-hairline mb-6 flex-row items-start rounded-lg border-black  p-4'>
          <View className='mr-3 mt-1'>
            <FontAwesomeIcon
              variant='bold'
              name='exclamation-triangle'
              size={20}
              color='#f59e0b'
            />
          </View>
          <CustomText
            type='bold'
            className='flex-1 text-base text-cinnabar'
          >
            {paymentTranslations.paymentAlert}
          </CustomText>
        </View>

        <AddressSelector
          addresses={addresses || []}
          selectedAddressId={selectedAddressId}
          selectedAddress={selectedAddress || undefined}
          onAddressChange={setSelectedAddressId}
          onAddNewAddress={() => setShowAddressModal(true)}
        />

        {/* Lista de artículos */}
        <PaymentArticlesList
          articles={articles}
          selectedArticleIds={selectedArticleIds}
          onToggleArticle={toggleArticleSelection}
          isLoading={isTogglingArticle}
          commissionPercentage={paymentConfig.commission}
        />

        {/* Resumen de pago con código de descuento */}
        <PaymentCheckoutSummary
          paymentDetails={paymentDetails}
          appliedDiscount={appliedDiscount}
          discountCode={discountCode}
          onDiscountCodeChange={setDiscountCode}
          onApplyDiscount={handleApplyDiscount}
          onRemoveDiscount={handleRemoveDiscount}
          isValidatingDiscount={
            isValidatingDiscount ||
            !isCommissionReady ||
            !paymentConfig.shippingTaxes
          }
        />

        {/* Botón de pago */}
        <Button
          mode='primary'
          onPress={handlePayment}
          disabled={
            selectedArticleIds.length === 0 ||
            !selectedAddress ||
            !isCommissionReady ||
            !paymentConfig.shippingTaxes ||
            paymentLoading ||
            isSubmittingPayment ||
            !isValidPayableAmount(paymentDetails.total)
          }
          isLoading={
            !isCommissionReady || paymentLoading || isSubmittingPayment
          }
          className='mb-6'
        >
          {isSubmittingPayment
            ? paymentTranslations.processing
            : `${paymentTranslations.confirmAndPay} ${formatter.format(paymentDetails.total)}`}
        </Button>
      </ScrollView>

      {/* Modal para agregar dirección */}
      <AddressFormModal
        visible={showAddressModal}
        onClose={() => setShowAddressModal(false)}
        onSuccess={() => {
          setShowAddressModal(false);
          // Refetch addresses para actualizar la lista
          refetchAddresses();
        }}
        countries={isCommissionReady ? paymentConfig.countries : null}
        countryLabels={isCommissionReady ? paymentConfig.countryLabels : null}
      />

      <PaymentAttemptRecoveryModal
        visible={paymentAttemptRecovery !== null}
        articleTitles={articles
          .filter((article) =>
            paymentAttemptRecovery?.recoverableArticleIds.includes(article.id)
          )
          .map((article) => article.title)}
        isSubmitting={isSubmittingPayment}
        onCancel={() => setPaymentAttemptRecovery(null)}
        onConfirm={handleConfirmPaymentAttemptRecovery}
      />
    </SafeAreaView>
  );
}
