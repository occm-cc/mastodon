import { Children, cloneElement, isValidElement } from 'react';

import { useRouteMatch } from 'react-router-dom';

import type { List, Record } from 'immutable';

import { ColumnIndexContext } from '@/mastodon/components/column/context';
import { NavigationPanel } from '@/mastodon/features/navigation_panel';
import { useAppSelector } from '@/mastodon/store';

import {
  Notifications,
  HomeTimeline,
  CommunityTimeline,
  PublicTimeline,
  HashtagTimeline,
  DirectTimeline,
  FavouritedStatuses,
  BookmarkedStatuses,
  ListTimeline,
  Directory,
} from '../../util/async-components';
import Bundle from '../bundle';
import { BundleColumnError } from '../bundle_column_error';
import { ColumnLoading } from '../column_loading';
import { getColumnSkipLinkId } from '../skip_links';

import { ComposeDrawer } from './compose_drawer';
import classes from './styles_multi_column.module.scss';

const componentMap = {
  HOME: HomeTimeline,
  NOTIFICATIONS: Notifications,
  PUBLIC: PublicTimeline,
  REMOTE: PublicTimeline,
  COMMUNITY: CommunityTimeline,
  HASHTAG: HashtagTimeline,
  DIRECT: DirectTimeline,
  FAVOURITES: FavouritedStatuses,
  BOOKMARKS: BookmarkedStatuses,
  LIST: ListTimeline,
  DIRECTORY: Directory,
} as const;

interface Column {
  uuid: string;
  id: 'COMPOSE' | keyof typeof componentMap;
  params?: null | Record<{ other?: unknown }>;
}

type FetchedComponent = React.FC<{
  columnId?: string;
  multiColumn?: boolean;
  params: unknown;
}>;

const ErrorComponent = (props: { onRetry: () => void }) => (
  <BundleColumnError multiColumn errorType='network' {...props} />
);

export const MultiColumnContent: React.FC<{
  children: React.ReactElement | React.ReactElement[];
}> = ({ children }) => {
  const columns = useAppSelector(
    (state) => state.settings.get('columns') as List<Record<Column>>,
  );
  // Older settings include a movable COMPOSE entry. Keep one drawer at
  // the start, regardless of where (or whether) that entry was saved.
  const pinned = columns.flatMap((column) => {
    const id = column.get('id');
    if (id === 'COMPOSE') return [];

    return [
      {
        id,
        uuid: column.get('uuid'),
        params: column.get('params')?.toJS() ?? null,
      },
    ];
  });
  const pinnedIds = new Set(pinned.map(({ id }) => id));
  const isMenuRoute = !!useRouteMatch({
    path: ['/deck', '/deck/getting-started'],
    exact: true,
  });
  const isHomeRoute = !!useRouteMatch({ path: '/deck/home', exact: true });
  const showMenu = isMenuRoute || (isHomeRoute && pinnedIds.has('HOME'));

  return (
    <>
      <ComposeDrawer pinnedIds={pinnedIds} />
      {pinned.map(({ id, uuid, params }, index) => {
        const other = params?.other ?? {};
        return (
          <ColumnIndexContext.Provider value={index + 1} key={uuid}>
            <Bundle
              fetchComponent={componentMap[id]}
              loading={ColumnLoading}
              error={ErrorComponent}
            >
              {(SpecificComponent: FetchedComponent) => (
                <SpecificComponent
                  columnId={uuid}
                  params={params}
                  multiColumn
                  {...other}
                />
              )}
            </Bundle>
          </ColumnIndexContext.Provider>
        );
      })}

      <ColumnIndexContext.Provider value={pinned.size + 1}>
        {showMenu ? (
          <div
            className={classes.navigationWrapper}
            data-column-root
            id={getColumnSkipLinkId(pinned.size + 1)}
            tabIndex={-1}
          >
            <NavigationPanel multiColumn />
          </div>
        ) : (
          Children.map(children, (child) =>
            isValidElement<{ multiColumn?: boolean }>(child)
              ? cloneElement(child, { multiColumn: true })
              : child,
          )
        )}
      </ColumnIndexContext.Provider>
    </>
  );
};
