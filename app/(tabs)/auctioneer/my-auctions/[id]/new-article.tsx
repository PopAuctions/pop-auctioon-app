import { formatApiDisplayMessage } from '@/i18n/api-message';
import { View, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Controller } from 'react-hook-form';
import { useLocalSearchParams, router } from 'expo-router';
import { useTranslation } from '@/hooks/i18n/useTranslation';
import { CustomText } from '@/components/ui/CustomText';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { getErrorMessage } from '@/utils/form-errors';
import { useToast } from '@/hooks/useToast';
import { useArticleForm } from '@/hooks/components/useArticleForm';
import { AuctionCategories, AuctionCategoriesConst } from '@/types/types';
import {
  ARTICLE_IMAGES_MAX,
  ARTICLE_STATE_VALUES,
  REQUEST_STATUS,
} from '@/constants';
import { Loading } from '@/components/ui/Loading';
import { CustomError } from '@/components/ui/CustomError';
import { supabase } from '@/utils/supabase/supabase-store';
import { useArticleImages } from '@/hooks/components/useArticleImages';
import { ARTICLE_IMAGES_MIN } from '@/constants/files';
import { ImageUploadButton } from '@/components/ui/ImageUploadButton';
import { ArticleExtraFields } from '@/components/articles/ArticleExtraFields';
import { Tooltip } from '@/components/ui/Tooltip';
import { SelectField } from '@/components/fields/SelectField';
import { useArticle } from '@/hooks/pages/my-auction/useArticle';
import { useState } from 'react';
import { useGetMyAuction } from '@/hooks/pages/auction/useGetMyAuction';
import type { MessageKey } from '@/i18n';

const IMAGES_STILL_COMPRESSING =
  'errors.articleImages.stillCompressing' as const satisfies MessageKey;

export default function NewAuctionArticleScreen() {
  const params = useLocalSearchParams<{
    id: string;
  }>();
  const { t, locale } = useTranslation();
  const articleSpecificationLabels = t('displayLabels.articleSpecification', {
    locale,
  });
  const articleStateOptions = ARTICLE_STATE_VALUES.map((value) => ({
    value,
    label: articleSpecificationLabels.state[value],
  }));
  const auctionCategoryLabels = t('displayLabels.auctionCategory', { locale });
  const { callToast } = useToast(locale);
  const [isUploadingArticle, setIsUploadingArticle] = useState(false);
  const [isCompressingImages, setIsCompressingImages] = useState(false);

  const auctionId = params.id;

  const { createArticle } = useArticle({
    auctionId,
  });

  const {
    images,
    isUploading: isUploadingImages,
    handleImagesSelected,
    handleRemoveImageAt,
    validateMinImages,
    uploadAllAndGetPublicUrls,
  } = useArticleImages({
    supabase,
    bucket: 'develop',
    folder: 'images',
    minImages: ARTICLE_IMAGES_MIN,
    callToast: callToast,
  });

  const {
    data: auctionData,
    status,
    errorMessage,
  } = useGetMyAuction({
    auctionId,
  });

  const auction = auctionData?.auction;
  const auctionCategory = auction?.category
    ? AuctionCategoriesConst[auction.category]
    : AuctionCategoriesConst.BAGS;

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useArticleForm({
    category: auctionCategory,
    mode: 'create',
  });

  if (status === REQUEST_STATUS.idle || status === REQUEST_STATUS.loading) {
    return <Loading locale={locale} />;
  }

  if (status === REQUEST_STATUS.error || !auction) {
    return (
      <CustomError
        customMessage={
          errorMessage
            ? formatApiDisplayMessage(errorMessage, { locale })
            : undefined
        }
        refreshRoute={`/(tabs)/auctioneer/my-auctions/${auctionId}/new-article`}
      />
    );
  }

  const tooltipContent = (
    <View className='gap-2'>
      {Object.entries(articleSpecificationLabels.stateDescription).map(
        ([key, value]) => {
          const label =
            articleSpecificationLabels.state[
              key as keyof typeof articleSpecificationLabels.state
            ];

          return (
            <CustomText
              key={key}
              type='body'
              className='text-sm text-black/70'
            >
              <Text className='font-bold text-black'>{label}</Text>
              {`: ${value}`}
            </CustomText>
          );
        }
      )}
    </View>
  );

  const onSubmit = async (data: any) => {
    if (isCompressingImages) {
      callToast({
        variant: 'error',
        description: IMAGES_STILL_COMPRESSING,
      });
      return;
    }
    setIsUploadingArticle(true);

    if (!validateMinImages()) {
      callToast({
        variant: 'error',
        description: {
          code: 'errors.articleImages.minimumUploadRequired',
          params: { min: ARTICLE_IMAGES_MIN },
        },
      });
      setIsUploadingArticle(false);
      return;
    }

    const publicUrls = await uploadAllAndGetPublicUrls();

    const response = await createArticle({
      values: { ...data },
      auctionId,
      images: publicUrls,
    });

    if (response.status === 'error') {
      setIsUploadingArticle(false);
      return;
    }

    setIsUploadingArticle(false);
    router.replace(`/(tabs)/auctioneer/my-auctions/${auctionId}`);
  };

  const handleCancel = () => {
    router.back();
  };

  const isLoading = isSubmitting || isUploadingImages || isUploadingArticle;

  return (
    <SafeAreaView
      className='flex-1 bg-white'
      edges={['bottom']}
    >
      <ScrollView className='flex-1'>
        <View className='p-6 md:px-0'>
          <View className='w-full md:max-w-[700px] md:self-center'>
            <View className='mb-4'>
              <CustomText
                type='subtitle'
                className='mb-4 text-center text-3xl text-cinnabar'
              >
                {auctionCategoryLabels[auctionCategory as AuctionCategories]}
              </CustomText>

              {/* Info: category / required fields */}
              <CustomText
                type='body'
                className='text-red-600'
              >
                {t('screens.newArticle.required')}
              </CustomText>
            </View>

            {/* Title */}
            <View className='mb-4'>
              <CustomText
                type='body'
                className='mb-2'
              >
                {t('screens.newArticle.title')}*
              </CustomText>
              <Controller
                control={control}
                name='title'
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    value={value || ''}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    placeholder={t('screens.newArticle.title')}
                    editable={!isLoading}
                  />
                )}
              />
              {errors.title && (
                <CustomText
                  type='error'
                  className='mt-1'
                >
                  {getErrorMessage(errors.title.message, locale)}
                </CustomText>
              )}
            </View>

            {/* STATE */}
            <View className='mb-4'>
              <View className='flex flex-row gap-2'>
                <Tooltip content={tooltipContent} />
                <CustomText
                  type='body'
                  className='mb-2'
                >
                  {t('screens.newArticle.state')}*
                </CustomText>
              </View>
              <Controller
                control={control}
                name='state'
                render={({ field: { onChange, onBlur, value } }) => (
                  <SelectField
                    name='state'
                    value={value ?? null}
                    options={articleStateOptions}
                    placeholder={t('screens.newArticle.state')}
                    isSearchable={true}
                    isDisabled={isLoading}
                    formField={true}
                    isClearable={true}
                    onChange={onChange}
                  />
                )}
              />
              {errors.state && (
                <CustomText
                  type='error'
                  className='mt-1'
                >
                  {getErrorMessage(errors.state?.message, locale)}
                </CustomText>
              )}
            </View>

            {/* Starting Price */}
            <View className='mb-4'>
              <CustomText
                type='body'
                className='mb-2'
              >
                {t('screens.newArticle.startingPrice')}*
              </CustomText>
              <Controller
                control={control}
                name='startingPrice'
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    value={String(value ?? '')}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    placeholder={t('screens.newArticle.startingPrice')}
                    keyboardType='number-pad'
                    editable={!isLoading}
                  />
                )}
              />
              {errors.startingPrice && (
                <CustomText
                  type='error'
                  className='mt-1'
                >
                  {getErrorMessage(errors.startingPrice.message, locale)}
                </CustomText>
              )}
            </View>

            {/* Estimated Value */}
            <View className='mb-4'>
              <CustomText
                type='body'
                className='mb-2'
              >
                {t('screens.newArticle.estimatedValue')}
              </CustomText>
              <Controller
                control={control}
                name='estimatedValue'
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    value={
                      value === null || value === undefined ? '' : String(value)
                    }
                    onChangeText={onChange}
                    onBlur={onBlur}
                    placeholder={t('screens.newArticle.estimatedValue')}
                    keyboardType='number-pad'
                    editable={!isLoading}
                  />
                )}
              />
              {errors.estimatedValue && (
                <CustomText
                  type='error'
                  className='mt-1'
                >
                  {getErrorMessage(errors.estimatedValue.message, locale)}
                </CustomText>
              )}
            </View>

            <ArticleExtraFields
              control={control}
              errors={errors}
              isLoading={isLoading}
              category={auctionCategory}
            />

            {/* Description */}
            <View className='mb-6'>
              <CustomText
                type='body'
                className='mb-2'
              >
                {t('screens.newArticle.description')}*
              </CustomText>
              <Controller
                control={control}
                name='description'
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    value={value || ''}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    placeholder={t('screens.newArticle.description')}
                    editable={!isLoading}
                    multiline
                    numberOfLines={4}
                    textAlignVertical='top'
                    className='h-28'
                  />
                )}
              />
              {errors.description && (
                <CustomText
                  type='error'
                  className='mt-1'
                >
                  {getErrorMessage(errors.description.message, locale)}
                </CustomText>
              )}
            </View>

            <View className='mb-6'>
              <CustomText
                type='body'
                className='mb-2'
              >
                {t('screens.newArticle.images')}
              </CustomText>

              <ImageUploadButton
                multiple
                selectedImages={images}
                onImagesSelected={handleImagesSelected}
                onImageRemovedAt={handleRemoveImageAt}
                maxImages={ARTICLE_IMAGES_MAX}
                disabled={isLoading}
                onCompressingChange={setIsCompressingImages}
              />
            </View>

            {/* Submit Button */}
            <View className='mb-4'>
              <Button
                mode='primary'
                onPress={handleSubmit(onSubmit)}
                isLoading={isLoading}
                disabled={isLoading || isCompressingImages}
              >
                {t('screens.newArticle.submit')}
              </Button>
            </View>

            {/* Cancel Button */}
            <View className='mb-4'>
              <Button
                mode='secondary'
                onPress={handleCancel}
                disabled={isLoading}
              >
                {t('screens.newArticle.cancel')}
              </Button>
            </View>

            <View className='h-8' />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
