import { formatApiDisplayMessage } from '@/i18n/api-message';
import { View, Pressable } from 'react-native';
import { useTranslation } from '@/hooks/i18n/useTranslation';
import { useLocalSearchParams } from 'expo-router';
import { CustomText } from '@/components/ui/CustomText';
import { AuctionStatus, LIVE_URL } from '@/constants/auctions';
import { useGetLiveAuction } from '@/hooks/pages/auction/useGetLiveAuction';
import { REQUEST_STATUS } from '@/constants';
import { CustomImage } from '@/components/ui/CustomImage';
import { CustomLink } from '@/components/ui/CustomLink';
import { HowAutoLiveWorksModal } from '@/components/modal/HowAutoLiveWorks';
import { AuctionMode, type CountryValue } from '@/types/types';
import { ShareButton } from '@/components/ui/ShareButton';
import { AuctionDisplayDateTime } from '@/components/auctions/AuctionDisplayDateTime';
import { MINUTES_BEFORE_ENTERING } from '@/constants/autoLiveAuction';
import { AuctionCountdownComponent } from '@/components/auctions/AuctionCountdownComponent';
import { ArticlesInfiniteScroll } from '@/components/articles/ArticlesInfiniteScroll';
import { Loading } from '@/components/ui/Loading';
import { AuctionSubscriber } from '@/components/subscribers/AuctionSubscriber';
import { FontAwesomeIcon } from '@/components/ui/FontAwesomeIcon';
import { FollowButton } from '@/components/ui/FollowButton';
import { useGetUserFollowsAuction } from '@/hooks/pages/auction/useGetUserFollowsAuction';
import { useGetArticlesUserFollows } from '@/hooks/pages/article/useGetArticlesUserFollows';
import { ArticleFilters } from '@/components/articles/ArticleFilters';
import { CustomError } from '@/components/ui/CustomError';

export default function AuctionDetailScreen() {
  const { t, locale } = useTranslation();
  const { id, brand, price } = useLocalSearchParams<{
    id: string;
    brand?: string;
    price?: string;
  }>();
  const {
    data: liveAuctionData,
    status,
    errorMessage,
    refetch: refetchAuction,
  } = useGetLiveAuction({
    auctionId: id,
  });
  const { data: userFollows, status: userFollowsStatus } =
    useGetUserFollowsAuction({
      auctionId: id,
    });
  const { data: userArticlesFollowed } = useGetArticlesUserFollows();
  const liveAuction = liveAuctionData?.auction;
  const auctionLang = t('screens.auction');
  const shareButtonTexts = t('components.shareButton');
  const auctionModeLabels = t('displayLabels.auctionMode', { locale });
  const countryLabels = t('displayLabels.country', { locale });

  if (status === REQUEST_STATUS.idle || status === REQUEST_STATUS.loading) {
    return <Loading locale={locale} />;
  }

  if (status === REQUEST_STATUS.error || !liveAuction) {
    return (
      <CustomError
        customMessage={
          errorMessage
            ? formatApiDisplayMessage(errorMessage, { locale })
            : undefined
        }
        refreshRoute={`/(tabs)/auctions/${id}`}
      />
    );
  }

  const { Auction: auction } = liveAuction;
  const auctionMode = auction.mode;

  const isAuctionAvailable =
    auction.status === AuctionStatus.AVAILABLE ||
    auction.status === AuctionStatus.PARTIALLY_AVAILABLE ||
    auction.status === AuctionStatus.PARTIALLY_AVAILABLE_CHANGES_MADE;

  const filtersKey = `${brand ?? ''}${price ?? ''}`;
  const country = countryLabels[auction.country as CountryValue];
  const formattedCountry = country.includes('-')
    ? country.split('-')[0].trim()
    : country;

  function renderAuctionHeader() {
    return (
      <View className='mt-5 flex w-full flex-col'>
        <View className='mt-0 flex w-full flex-col items-center justify-center gap-4'>
          <View className='flex w-full flex-col items-center gap-3 text-center'>
            <View className='flex'>
              {auctionMode === AuctionMode.AUTOMATIC ? (
                <HowAutoLiveWorksModal
                  locale={locale}
                  trigger={(open) => (
                    <Pressable
                      onPress={open}
                      className='flex flex-row items-center justify-center gap-2'
                    >
                      <CustomText
                        type='h4'
                        className='text-cinnabar underline'
                      >
                        {auctionModeLabels[auctionMode]}
                      </CustomText>
                      <FontAwesomeIcon
                        name='info-circle'
                        size={16}
                        color='cinnabar'
                      />
                    </Pressable>
                  )}
                />
              ) : (
                <CustomText
                  type='h4'
                  className='text-base text-cinnabar'
                >
                  {auctionModeLabels[auctionMode]}
                </CustomText>
              )}
            </View>

            <CustomText
              type='h1'
              className='text-center'
            >
              {auction.title}
            </CustomText>

            {auction.status !== AuctionStatus.LIVE && (
              <View className='flex w-full flex-row items-center justify-center gap-3'>
                <CustomText type='subtitle'>{formattedCountry}</CustomText>
                <FontAwesomeIcon
                  variant='bold'
                  name='circle'
                  size={5}
                  color='#000'
                />
                <AuctionDisplayDateTime
                  singleLine={true}
                  startDate={auction.startDate}
                  locale={locale}
                />
              </View>
            )}
          </View>

          <View className='flex flex-col md:flex-row'>
            {(auction.status === AuctionStatus.AVAILABLE ||
              auction.status === AuctionStatus.PARTIALLY_AVAILABLE ||
              auction.status ===
                AuctionStatus.PARTIALLY_AVAILABLE_CHANGES_MADE) && (
              <AuctionCountdownComponent
                dateString={auction.startDate}
                id={id}
                locale={locale}
                auctionLang={auctionLang}
                auctionMode={auctionMode}
                auctionView={true}
                minutesBefore={MINUTES_BEFORE_ENTERING}
              />
            )}

            {auction.status === AuctionStatus.LIVE && (
              <View className='flex flex-col items-center gap-2'>
                <CustomText
                  type='h4'
                  className='text-cinnabar'
                >
                  {auctionLang.start}
                </CustomText>
              </View>
            )}

            {auction.status === AuctionStatus.FINISHED && (
              <View className='flex flex-col items-center gap-2'>
                <CustomText
                  type='h3'
                  className='text-cinnabar'
                >
                  {auctionLang.finished}
                </CustomText>
              </View>
            )}
          </View>

          {auction.status !== AuctionStatus.FINISHED && (
            <View className='flex w-11/12 flex-row justify-center gap-5 md:w-2/3'>
              {auction.status === AuctionStatus.LIVE ? (
                <CustomLink
                  className='w-1/2'
                  mode='primary'
                  href={`/(tabs)/auctions/${LIVE_URL[auctionMode]}/${id}`}
                >
                  {auctionLang.watchButton}
                </CustomLink>
              ) : (
                <FollowButton
                  className='w-1/2 enabled:hover:cursor-pointer disabled:opacity-50'
                  mode='primary'
                  size='large'
                  follows={userFollows}
                  followEndpoint={`/auctions/${id}/follow`}
                  unfollowEndpoint={`/auctions/${id}/unfollow`}
                  lang={locale}
                  isAvailable={isAuctionAvailable}
                  extraDataIsLoaded={
                    userFollowsStatus === REQUEST_STATUS.success ||
                    userFollowsStatus === REQUEST_STATUS.error
                  }
                />
              )}

              <ShareButton
                lang={locale}
                className='w-1/2'
                mode='secondary'
                title={shareButtonTexts.auctionTitle}
              >
                {auctionLang.share}
              </ShareButton>
            </View>
          )}
        </View>

        <View className='mx-auto mt-5 h-[400px] w-full max-w-80 overflow-hidden rounded-xl'>
          <CustomImage
            src={auction.image}
            alt={auction.title}
            className='h-full w-full'
          />
        </View>

        <View className='mt-8'>
          <CustomText
            type='subtitle'
            className='text-center text-3xl text-cinnabar'
          >
            {auctionLang.articles}
          </CustomText>
          <View className='my-2'>
            <ArticleFilters locale={locale} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <>
      <View className='flex-1'>
        <ArticlesInfiniteScroll
          lang={locale}
          auctionId={id}
          texts={{
            currentBid: auctionLang.currentBid,
            bid: auctionLang.bid,
          }}
          ListHeaderComponent={renderAuctionHeader()}
          articlesFollowed={userArticlesFollowed || []}
          order={filtersKey.length > 0 ? undefined : liveAuction?.articlesOrder}
          filtersKey={filtersKey}
        />
      </View>
      <AuctionSubscriber
        auctionId={auction.id}
        refetch={refetchAuction}
        compareTo={AuctionStatus.LIVE}
      />
    </>
  );
}
