import { MemoryRouter } from 'react-router';
import { Link } from 'react-router-dom';

import { configureStore } from '@reduxjs/toolkit';
import { fromJS } from 'immutable';
import { Provider } from 'react-redux';

import { useColumnIndexContext } from '@/mastodon/components/column/context';
import { reducerWithInitialState } from '@/mastodon/reducers';
import { defaultMiddleware } from '@/mastodon/store/store';
import { accountFactoryImmutable } from '@/testing/factories';
import { fireEvent, render, screen, within } from '@/testing/rendering';

import { ColumnsContextProvider } from '../../util/columns_context';

import { MultiColumnContent } from './multi_column_content';

import '@testing-library/jest-dom';

vi.mock('@/mastodon/features/navigation_panel', () => ({
  NavigationPanel: () => <nav aria-label='Main' />,
}));
vi.mock('@/mastodon/features/navigation_panel/account_menu_items', () => ({
  NavigationAccountCardAndMenu: () => <div>Account</div>,
}));
vi.mock('@/mastodon/features/compose/form', () => ({
  ComposeForm: () => <textarea aria-label='Post' />,
}));
vi.mock('@/mastodon/features/ui/hooks/useBreakpoint', () => ({
  useBreakpoint: () => false,
}));
vi.mock('@/mastodon/hooks/useScrollSensor', () => ({
  useScrollSensor: () => ({ sensor: null, isInViewport: true }),
}));
vi.mock('@/mastodon/features/announcements/hooks', () => ({
  useHasAnnouncements: () => ({ unreadAnnouncementCount: 0 }),
}));
vi.mock('../bundle', () => ({
  default: ({
    children,
  }: {
    children: (component: React.FC<{ columnId: string }>) => React.ReactNode;
  }) => children(PinnedColumn),
}));

const PinnedColumn: React.FC<{ columnId: string }> = ({ columnId }) => (
  <div data-column-root>
    {columnId} {useColumnIndexContext()}
  </div>
);

const Page: React.FC<{ multiColumn?: boolean }> = ({ multiColumn }) => (
  <Link to='/deck'>{multiColumn ? 'Details' : 'Single column'}</Link>
);

function renderDeck(path: string, ids = ['COMPOSE', 'HOME', 'NOTIFICATIONS']) {
  const store = configureStore({
    reducer: reducerWithInitialState({
      accounts: { '123': accountFactoryImmutable({ id: '123' }) },
      meta: { me: '123', composer_position: 'popup' },
      settings: { columns: fromJS(ids.map((id) => ({ id, uuid: id }))) },
    }),
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware(defaultMiddleware),
  });

  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <ColumnsContextProvider multiColumn>
          <MultiColumnContent>
            <Page />
          </MultiColumnContent>
        </ColumnsContextProvider>
      </MemoryRouter>
    </Provider>,
  );
}

describe('Advanced web interface', () => {
  it.each(['/deck', '/deck/home', '/deck/getting-started'])(
    'shows the drawer, pinned columns and menu in order on %s',
    (path) => {
      const { container } = renderDeck(path);
      const columns =
        container.querySelectorAll<HTMLElement>('[data-column-root]');
      expect(columns).toHaveLength(4);
      const drawer = within(columns.item(0));
      expect(drawer.getByRole('search')).toBeInTheDocument();
      expect(drawer.getByText('Account')).toBeInTheDocument();
      expect(drawer.getByLabelText('Post')).toBeInTheDocument();
      expect(drawer.queryByRole('link', { name: 'Home' })).toBeNull();
      expect(columns[1]).toHaveTextContent('HOME 1');
      expect(columns[2]).toHaveTextContent('NOTIFICATIONS 2');
      expect(columns[3]).toContainElement(
        screen.getByRole('navigation', { name: 'Main' }),
      );
      expect(screen.queryByText('Details')).toBeNull();
    },
  );

  it('opens pages in place of the menu while keeping the composer and saved order', () => {
    renderDeck('/deck/bookmarks', ['NOTIFICATIONS', 'COMPOSE', 'HOME']);
    expect(screen.getByText('NOTIFICATIONS 1')).toBeInTheDocument();
    expect(screen.getByText('HOME 2')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
    expect(screen.getByText('Details')).toBeInTheDocument();
    const post = screen.getByLabelText('Post');
    fireEvent.change(post, { target: { value: 'draft' } });
    fireEvent.click(screen.getByText('Details'));
    expect(
      screen.getByRole('navigation', { name: 'Main' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Post')).toHaveValue('draft');
  });

  it('links to unpinned feeds even if saved settings omit the drawer', () => {
    renderDeck('/deck/home', []);
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute(
      'href',
      '/home',
    );
    expect(screen.getByRole('link', { name: 'Notifications' })).toHaveAttribute(
      'href',
      '/notifications',
    );
    expect(screen.getByText('Details')).toBeInTheDocument();
    expect(screen.getByLabelText('Post')).toBeInTheDocument();
  });

  it.each(['/deck/publish', '/deck/statuses/new'])(
    'leaves the composer to the standalone page on %s',
    (path) => {
      renderDeck(path);
      expect(screen.queryByLabelText('Post')).toBeNull();
      expect(screen.getByText('Details')).toBeInTheDocument();
    },
  );
});
