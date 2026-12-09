import React from 'react';
import { act, render, waitFor } from '@testing-library/react-native';
import { FlatList, Text } from 'react-native';
import { ArticlesInfiniteScroll } from '@/components/articles/ArticlesInfiniteScroll';
import { OnlineStoreArticlesInfiniteScroll } from '@/components/online-store/OnlineStoreArticlesInfiniteScroll';

const mockFetchArticles = jest.fn();
jest.mock('@/hooks/components/useFetchAuctionArticlesInifinte', () => ({
  useFetchAuctionArticlesInfinite: () => ({ fetchArticles: mockFetchArticles }),
}));
jest.mock('@/hooks/components/useFetchOnlineStoreArticlesInfinite', () => ({
  useFetchOnlineStoreArticlesInfinite: () => ({
    fetchArticles: mockFetchArticles,
  }),
}));
jest.mock('@/hooks/components/useFetchCommissions', () => ({
  useFetchCommissions: () => ({ data: 0, status: 'success' }),
}));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({}) }));
jest.mock('@/components/articles/ArticleItem', () => ({
  ArticleItem: () => null,
}));
jest.mock('@/components/online-store/OnlineStoreArticleItem', () => ({
  OnlineStoreArticleItem: () => null,
}));

const lists = [
  {
    name: 'auction',
    element: (
      <ArticlesInfiniteScroll
        lang='en'
        auctionId={1}
        ListHeaderComponent={<Text>Header</Text>}
        articlesFollowed={[]}
        filtersKey=''
        texts={{ currentBid: 'Bid', bid: 'Bid' }}
      />
    ),
  },
  {
    name: 'online store',
    element: (
      <OnlineStoreArticlesInfiniteScroll
        lang='en'
        ListHeaderComponent={<Text>Header</Text>}
        filtersKey=''
        texts={{ price: 'Price' }}
      />
    ),
  },
];

describe.each(lists)('$name API messages', ({ element }) => {
  beforeEach(() => {
    mockFetchArticles.mockReset();
  });

  it('displays the server error on initial loading', async () => {
    mockFetchArticles.mockResolvedValue({
      error: 'Service temporarily unavailable',
    });
    const screen = render(element);
    await waitFor(() =>
      expect(screen.getByText('Service temporarily unavailable')).toBeTruthy()
    );
  });

  it('preserves loaded articles and displays an error on the next page', async () => {
    const articles = [1, 2, 3, 4].map((id) => ({ id }));
    mockFetchArticles
      .mockResolvedValueOnce({ data: articles })
      .mockResolvedValueOnce({ error: 'Cannot load next page' });
    const screen = render(element);
    await waitFor(() =>
      expect(screen.UNSAFE_getByType(FlatList).props.data).toEqual(articles)
    );
    await act(async () => {
      await screen.UNSAFE_getByType(FlatList).props.onEndReached();
    });
    expect(screen.getByText('Cannot load next page')).toBeTruthy();
    expect(screen.UNSAFE_getByType(FlatList).props.data).toEqual(articles);
  });
});
