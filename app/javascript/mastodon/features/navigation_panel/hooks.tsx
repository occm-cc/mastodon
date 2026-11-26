import { useCallback, useEffect } from 'react';

import { FormattedMessage } from 'react-intl';

import { useRouteMatch } from 'react-router';

import type { Map as ImmutableMap } from 'immutable';

import FediIcon from '@/images/icons/icon_fediverse.svg?react';
import { fetchFollowRequests } from '@/mastodon/actions/accounts';
import { fetchUnreadCount } from '@/mastodon/actions/dm';
import { fetchLists } from '@/mastodon/actions/lists';
import { fetchFollowedHashtags } from '@/mastodon/actions/tags_typed';
import { selectComposeType } from '@/mastodon/features/compose/components/selectors';
import { useComposerPlacement } from '@/mastodon/features/compose/useComposerPlacement';
import { useIdentity } from '@/mastodon/identity_context';
import {
  localLiveFeedAccess,
  remoteLiveFeedAccess,
} from '@/mastodon/initial_state';
import { canViewFeed } from '@/mastodon/permissions';
import {
  openNewComposer,
  requestComposerFocus,
} from '@/mastodon/reducers/slices/composer';
import { closeMobileMenu } from '@/mastodon/reducers/slices/navigation';
import { getOrderedLists } from '@/mastodon/selectors/lists';
import { selectUnreadNotificationGroupsCount } from '@/mastodon/selectors/notifications';
import { useAppDispatch, useAppSelector } from '@/mastodon/store';

import { useHasAnnouncements } from '../announcements/hooks';

export function useCustomFeeds() {
  const dispatch = useAppDispatch();
  const { signedIn } = useIdentity();
  const customFeeds = useAppSelector((state) => getOrderedLists(state));

  useEffect(() => {
    if (signedIn) {
      void dispatch(fetchLists());
    }
  }, [dispatch, signedIn]);

  return {
    customFeeds,
  };
}

export function useFollowedHashtags() {
  const dispatch = useAppDispatch();
  const { signedIn } = useIdentity();
  const { tags, stale } = useAppSelector((state) => state.followedTags);

  useEffect(() => {
    if (stale && signedIn) {
      void dispatch(fetchFollowedHashtags());
    }
  }, [dispatch, stale, signedIn]);

  return { followedHashtags: tags };
}

export function useFollowRequestsCount({
  fetch = true,
}: { fetch?: boolean } = {}) {
  const followRequestsCount = useAppSelector(
    (state) =>
      (
        state.user_lists.getIn(['follow_requests', 'items']) as
          | ImmutableMap<string, unknown>
          | undefined
      )?.size ?? 0,
  );
  const dispatch = useAppDispatch();

  useEffect(() => {
    if (fetch) {
      dispatch(fetchFollowRequests());
    }
  }, [dispatch, fetch]);

  return followRequestsCount;
}

export function useNotificationsCount() {
  const unreadNotificationsCount = useAppSelector(
    selectUnreadNotificationGroupsCount,
  );
  const { signedIn } = useIdentity();
  const followRequestsCount = useFollowRequestsCount({ fetch: signedIn });

  const { unreadAnnouncementCount } = useHasAnnouncements({ fetch: signedIn });

  return (
    unreadNotificationsCount + followRequestsCount + unreadAnnouncementCount
  );
}

const isFediverseFeedsLinkActive = (
  match: unknown,
  { pathname }: { pathname: string },
) => {
  return !!match || pathname.startsWith('/public');
};

export function usePublicFeedsLink() {
  const { signedIn, permissions } = useIdentity();

  const canViewLocalFeed = canViewFeed(
    signedIn,
    permissions,
    localLiveFeedAccess,
  );
  const canViewRemoteFeed = canViewFeed(
    signedIn,
    permissions,
    remoteLiveFeedAccess,
  );

  if (!canViewLocalFeed && !canViewRemoteFeed) {
    return null;
  }

  const canViewOnlyOneFeed = canViewLocalFeed !== canViewRemoteFeed;

  return {
    link: canViewLocalFeed ? '/public/local' : '/public/remote',
    icon: FediIcon,
    isActive: isFediverseFeedsLinkActive,
    label: canViewOnlyOneFeed ? (
      <FormattedMessage
        id='tabs_bar.public_feed'
        defaultMessage='Public Feed'
      />
    ) : (
      <FormattedMessage
        id='tabs_bar.public_feeds'
        defaultMessage='Public Feeds'
      />
    ),
  };
}

export function useDmUnreadCount() {
  const dispatch = useAppDispatch();
  const { signedIn } = useIdentity();
  const count = useAppSelector((state) => state.dm.unreadCount);

  useEffect(() => {
    if (signedIn) {
      dispatch(fetchUnreadCount());
    }
  }, [dispatch, signedIn]);

  return count;
}

export function useNavigationComposer() {
  const dispatch = useAppDispatch();
  const isHome = !!useRouteMatch({
    path: ['/home', '/timelines/home'],
    exact: true,
  });
  const composeType = useAppSelector(selectComposeType);
  const isEditing = useAppSelector((state) => !!state.compose.get('id'));
  const composerPlacement = useComposerPlacement();

  const openComposer = useCallback(() => {
    dispatch(closeMobileMenu());
    if (
      (composerPlacement === 'sidebar' ||
        (composerPlacement === 'top' && isHome)) &&
      composeType === 'post' &&
      !isEditing
    ) {
      dispatch(requestComposerFocus());
    } else {
      dispatch(openNewComposer({ type: 'post' }));
    }
  }, [dispatch, composerPlacement, isHome, composeType, isEditing]);

  return { openComposer, composerPlacement };
}
