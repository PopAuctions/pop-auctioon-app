import React from 'react';
import { render } from '@testing-library/react-native';
import { ArticlePriceBreakdown } from '@/components/articles/ArticlePriceBreakdown';

describe('ArticlePriceBreakdown', () => {
  it('renders price breakdown with all props', () => {
    const { getByText } = render(
      <ArticlePriceBreakdown
        lang='en'
        price={100}
        buyerCommissionValue={15}
        texts={{
          commission: 'Commission',
          shipping: 'Shipping',
          price: 'Price',
        }}
      />
    );
    // With price=100 and buyerCommissionValue=15 (15%)
    // Buyer price includes the commission and rounds up to the next ten: 120
    expect(getByText('€120')).toBeTruthy();
  });

  it('renders with zero commission', () => {
    const { getByText } = render(
      <ArticlePriceBreakdown
        lang='en'
        price={200}
        buyerCommissionValue={0}
        texts={{
          commission: 'Commission',
          shipping: 'Shipping',
          price: 'Price',
        }}
      />
    );
    // With zero commission, price stays the same
    expect(getByText('€200')).toBeTruthy();
  });
});
