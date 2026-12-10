import React from 'react';
import { render } from '@testing-library/react-native';
import SplashLottie from '@/components/loading/splash-lottie';

describe('SplashLottie', () => {
  it('renders no animation while the legacy Lottie splash is disabled', () => {
    const onAnimationFinish = jest.fn();
    const { toJSON, unmount } = render(
      <SplashLottie onAnimationFinish={onAnimationFinish} />
    );
    expect(toJSON()).toBeNull();
    unmount();
    expect(onAnimationFinish).not.toHaveBeenCalled();
  });
});
