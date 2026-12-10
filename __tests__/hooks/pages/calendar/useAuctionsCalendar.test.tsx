import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useAuctionsCalendar } from '@/hooks/pages/calendar/useAuctionsCalendar';
import { REQUEST_STATUS } from '@/constants';

const mockProtectedGet = jest.fn();
jest.mock('@/hooks/api/useSecureApi', () => ({
  useSecureApi: () => ({ protectedGet: mockProtectedGet }),
}));

const emptyCalendar = { today: [], this_month: [], next_month: [] };
const calendar = {
  today: [{ id: 1, title: 'Today auction' }],
  this_month: [{ id: 2, title: 'This month auction' }],
  next_month: [{ id: 3, title: 'Next month auction' }],
};

describe('useAuctionsCalendar', () => {
  beforeEach(() => {
    mockProtectedGet.mockReset();
    mockProtectedGet.mockResolvedValue({ data: calendar });
  });

  it('loads the calendar through the mobile API', async () => {
    const { result } = renderHook(() => useAuctionsCalendar());
    expect(result.current.status).toBe(REQUEST_STATUS.loading);
    expect(result.current.data).toEqual(emptyCalendar);
    await waitFor(() =>
      expect(result.current.status).toBe(REQUEST_STATUS.success)
    );
    expect(mockProtectedGet).toHaveBeenCalledTimes(1);
    expect(mockProtectedGet).toHaveBeenCalledWith({
      endpoint: '/auctions/calendar',
    });
    expect(result.current.data).toEqual(calendar);
  });

  it('accepts a calendar with no auctions', async () => {
    mockProtectedGet.mockResolvedValue({ data: emptyCalendar });
    const { result } = renderHook(() => useAuctionsCalendar());
    await waitFor(() =>
      expect(result.current.status).toBe(REQUEST_STATUS.success)
    );
    expect(result.current.data).toEqual(emptyCalendar);
  });

  it('replaces calendar data on refetch', async () => {
    const { result } = renderHook(() => useAuctionsCalendar());
    await waitFor(() =>
      expect(result.current.status).toBe(REQUEST_STATUS.success)
    );
    mockProtectedGet.mockResolvedValueOnce({ data: emptyCalendar });
    await act(async () => {
      await result.current.refetch?.();
    });
    expect(mockProtectedGet).toHaveBeenCalledTimes(2);
    expect(result.current.data).toEqual(emptyCalendar);
    expect(result.current.status).toBe(REQUEST_STATUS.success);
  });

  it.each([
    {
      status: 400,
      error: 'Calendar unavailable',
      expected: 'Calendar unavailable',
    },
    // useSecureApi normalizes network failures and invalid response bodies.
    {
      status: 0,
      error: {},
      messageCode: 'errors.server.connection',
      expected: 'errors.server.connection',
    },
    {
      status: 200,
      error: {},
      messageCode: 'errors.request.getFailed',
      expected: 'errors.request.getFailed',
    },
    {
      status: 500,
      error: {},
      expected: 'errors.auction.upcomingAuctionsLoadFailed',
    },
  ])(
    'shows the normalized API error: $expected',
    async ({ expected, ...response }) => {
      mockProtectedGet.mockResolvedValue({ ...response, data: null });
      const { result } = renderHook(() => useAuctionsCalendar());
      await waitFor(() =>
        expect(result.current.status).toBe(REQUEST_STATUS.error)
      );
      expect(result.current.errorMessage).toBe(expected);
      expect(result.current.data).toEqual(emptyCalendar);
    }
  );

  it('preserves the loaded calendar when refetch returns an error', async () => {
    const { result } = renderHook(() => useAuctionsCalendar());
    await waitFor(() =>
      expect(result.current.status).toBe(REQUEST_STATUS.success)
    );
    mockProtectedGet.mockResolvedValueOnce({
      error: 'Refetch unavailable',
      data: null,
    });
    let response: unknown;
    await act(async () => {
      response = await result.current.refetch?.();
    });
    expect(response).toEqual({ message: 'Refetch unavailable' });
    expect(result.current.errorMessage).toBe('Refetch unavailable');
    expect(result.current.status).toBe(REQUEST_STATUS.error);
    expect(result.current.data).toEqual(calendar);
  });
});
