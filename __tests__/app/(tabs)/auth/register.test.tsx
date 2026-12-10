import React from 'react';
import {
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react-native';
import RegisterScreen from '@/app/(tabs)/auth/register';
import { CustomLink } from '@/components/ui/CustomLink';
import { supabase } from '@/utils/supabase/supabase-store';
import * as WebBrowser from 'expo-web-browser';
import { router } from 'expo-router';
import { useTranslation } from '@/hooks/i18n/useTranslation';

jest.mock('@/utils/supabase/supabase-store', () => ({
  supabase: { auth: { signInWithOAuth: jest.fn() } },
}));
jest.mock('expo-linking', () => ({
  createURL: () => 'popauctioon://auth/callback',
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

// Mock dependencies
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
  },
  useRouter: jest.fn(() => ({
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
  })),
  usePathname: jest.fn(() => '/'),
}));

jest.mock('@/hooks/i18n/useTranslation', () => ({
  useTranslation: jest.fn(),
}));

describe('RegisterScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (supabase.auth.signInWithOAuth as jest.Mock).mockResolvedValue({
      data: { url: 'https://auth.example.test/google' },
      error: null,
    });
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({
      type: 'cancel',
    });
    (useTranslation as jest.Mock).mockReturnValue({
      t: (key: string) => key,
      locale: 'en',
      changeLanguage: jest.fn(),
      isPending: false,
    });
  });

  it('should render registration options screen', () => {
    render(<RegisterScreen />);

    expect(screen.getByText('screens.account.registerOptions')).toBeTruthy();
    expect(screen.getByText('screens.account.orRegisterWith')).toBeTruthy();
  });

  it('should render provider buttons (Google, Apple)', () => {
    render(<RegisterScreen />);

    expect(screen.getByText(/Google/i)).toBeTruthy();
    expect(screen.getByText(/Apple/i)).toBeTruthy();
  });

  it('starts Google OAuth when its provider button is pressed', async () => {
    render(<RegisterScreen />);
    fireEvent.press(screen.getByText(/Google/i));
    await waitFor(() =>
      expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith(
        'https://auth.example.test/google',
        'popauctioon://auth/callback'
      )
    );
    expect(supabase.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: 'popauctioon://auth/callback' },
    });
  });

  it('should navigate to register-user when user registration pressed', () => {
    render(<RegisterScreen />);

    const registerUserButton = screen.getByText(
      'screens.account.registerAsUser'
    );
    fireEvent.press(registerUserButton);

    expect(router.push).toHaveBeenCalledWith('/(tabs)/auth/register-user');
  });

  it('should navigate to register-auctioneer when auctioneer link pressed', () => {
    render(<RegisterScreen />);

    const registerAuctioneerLink = screen.getByText(
      'screens.account.registerAsAuctioneer'
    );
    fireEvent.press(registerAuctioneerLink);

    expect(router.push).toHaveBeenCalledWith(
      '/(tabs)/auth/register-auctioneer'
    );
  });

  it('should render divider between sections', () => {
    render(<RegisterScreen />);

    // Verify divider text exists (uses translation key)
    expect(screen.getByText('commonActions.or')).toBeTruthy();
  });

  it('should render register as user button as primary mode', () => {
    render(<RegisterScreen />);

    const registerUserLink = screen
      .UNSAFE_getAllByType(CustomLink)
      .find((link) => link.props.href === '/(tabs)/auth/register-user');
    expect(registerUserLink?.props.mode).toBe('primary');
  });

  it('should render both provider buttons', () => {
    render(<RegisterScreen />);

    // Providers render their names directly (not translated)
    expect(screen.getByText(/Google/i)).toBeTruthy();
    expect(screen.getByText(/Apple/i)).toBeTruthy();
  });

  it('should render all main sections', () => {
    render(<RegisterScreen />);

    // Verify all main content is rendered (using translation keys)
    expect(screen.getByText('screens.account.registerOptions')).toBeTruthy();
    expect(screen.getByText(/Google/i)).toBeTruthy();
    expect(screen.getByText('screens.account.registerAsUser')).toBeTruthy();
    expect(
      screen.getByText('screens.account.registerAsAuctioneer')
    ).toBeTruthy();
  });
});
