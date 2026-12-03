import type * as InitialState from '@/mastodon/initial_state';
import { render, screen, within } from '@/testing/rendering';

import { NavigationHeader } from '../header';

import '@testing-library/jest-dom';

const { settings, useAccount } = vi.hoisted(() => ({
  settings: { autoPlayGif: false },
  useAccount: vi.fn(),
}));

vi.mock('@/mastodon/hooks/useAccount', () => ({ useAccount }));
vi.mock('@/mastodon/initial_state', async (importOriginal) => ({
  ...(await importOriginal<typeof InitialState>()),
  me: '123',
  title: 'Server name',
  customAppIcon: '/app-icon.png',
  get autoPlayGif() {
    return settings.autoPlayGif;
  },
}));
vi.mock('../mini_nav', () => ({ MiniNav: () => null }));

const branding = {
  custom_logo_enabled: true,
  custom_logo: '/logo.gif',
  custom_logo_static: '/logo.png',
  custom_logo_description: 'My logo',
};

function renderHeader(
  mode: 'static' | 'slide-out' = 'static',
  siteName?: string,
) {
  render(
    <NavigationHeader
      siteName={siteName}
      mode={mode}
      birdUi
      isStuck={false}
      onCompose={vi.fn()}
    />,
  );
  return screen.getByRole('link');
}

describe('navigation header branding', () => {
  beforeEach(() => {
    settings.autoPlayGif = false;
    useAccount.mockReturnValue(branding);
  });

  it.each(['static', 'slide-out'] as const)(
    'replaces the server name with the current account logo in %s mode',
    (mode) => {
      const link = renderHeader(mode);
      expect(useAccount).toHaveBeenCalledWith('123');
      expect(link).toHaveAttribute('href', '/');
      expect(link).not.toHaveTextContent('Server name');
      expect(
        within(link).getByRole('img', { name: 'My logo' }),
      ).toHaveAttribute('src', '/logo.png');
      expect(within(link).getByAltText('')).toHaveAttribute(
        'src',
        '/app-icon.png',
      );
      expect(link).toHaveTextContent('powered by Mastodon');
    },
  );

  it('uses the original image when GIF autoplay is enabled', () => {
    settings.autoPlayGif = true;
    const link = renderHeader();
    expect(within(link).getByRole('img', { name: 'My logo' })).toHaveAttribute(
      'src',
      '/logo.gif',
    );
  });

  it('uses the site name as the alternative text when the description is empty', () => {
    useAccount.mockReturnValue({ ...branding, custom_logo_description: '' });
    const link = renderHeader('static', 'My server');
    expect(
      within(link).getByRole('img', { name: 'My server' }),
    ).toBeInTheDocument();
  });

  it.each([
    ['missing account', undefined],
    ['disabled logo', { ...branding, custom_logo_enabled: false }],
    ['missing upload', { ...branding, custom_logo: null }],
    ['missing static image', { ...branding, custom_logo_static: null }],
  ])('shows the server name for a %s', (_label, account) => {
    useAccount.mockReturnValue(account);
    const link = renderHeader();
    expect(link).toHaveTextContent('Server name');
    expect(within(link).queryByRole('img')).not.toBeInTheDocument();
  });
});
