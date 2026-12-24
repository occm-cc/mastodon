import { useCallback } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import {
  AtIcon,
  CalendarIcon,
  CirclesFourIcon,
  HashIcon,
  HeartIcon,
  HouseIcon,
  BellIcon,
  ChatCircleDotsIcon,
  ChatCircleIcon,
  ArrowsLeftRightIcon,
  MagnifyingGlassIcon,
  PenNibIcon,
  StackIcon,
  BookmarkSimpleIcon,
  PlusIcon,
  InfoIcon,
  GavelIcon,
  ShieldStarIcon,
  CompassIcon,
  UserPlusIcon,
} from '@phosphor-icons/react';

import { openModal } from '@/mastodon/actions/modal';
import { Button } from '@/mastodon/components/button';
import { Callout } from '@/mastodon/components/callout/redesign';
import { FOCUS_TARGET } from '@/mastodon/components/navigation_focus_target';
import { useAccount } from '@/mastodon/hooks/useAccount';
import { useScrollSensor } from '@/mastodon/hooks/useScrollSensor';
import { useIdentity } from '@/mastodon/identity_context';
import { disabledAccountId, trendsEnabled } from '@/mastodon/initial_state';
import { transientSingleColumn } from '@/mastodon/is_mobile';
import {
  canManageReports,
  canViewAdminDashboard,
} from '@/mastodon/permissions';
import { useAppDispatch } from '@/mastodon/store';
import { isBirdUiEnabled } from '@/mastodon/utils/bird_ui';
import { invokeVirtualIosKeyboard } from '@/mastodon/utils/invoke_virtual_ios_keyboard';

import { AccountSwitcher } from '../ui/components/account_switcher';

import { NavigationAccountCardAndMenu } from './account_menu_items';
import { CollapsedNavigationPanel } from './collapsed';
import { FooterLinks } from './footer_links';
import { NavigationHeader } from './header';
import {
  useDmUnreadCount,
  useNotificationsCount,
  useNavigationComposer,
  useCustomFeeds,
  useFollowedHashtags,
  useFollowRequestsCount,
  usePublicFeedsLink,
} from './hooks';
import { ListSection } from './list_section';
import { DisabledAccountBanner, LoggedOutInfo } from './logged_out_info';
import { NavigationLink } from './navigation_link';
import classes from './styles.module.scss';

const messages = defineMessages({
  main: {
    id: 'navigation_bar.main',
    defaultMessage: 'Main',
    description:
      'Label for the main navigation; should not contain the word "navigation".',
  },
});

const MAX_HASHTAG_COUNT = 5;

interface NavigationPanelProps {
  siteName?: string;
  /**
   * In 'slide-out' mode (used on mobile), some menu items
   * are hidden and the design is tweaked slightly
   */
  mode?: 'static' | 'slide-out';
  multiColumn?: boolean;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  shouldFocusToggleButtonRef?: React.RefObject<boolean>;
}

export const NavigationPanel: React.FC<NavigationPanelProps> = (props) => {
  const {
    mode = 'static',
    multiColumn,
    collapsed,
    onToggleCollapsed,
    shouldFocusToggleButtonRef,
  } = props;

  if (mode === 'static' && collapsed) {
    return (
      <CollapsedNavigationPanel
        multiColumn={multiColumn}
        onToggleCollapsed={onToggleCollapsed}
        shouldFocusToggleButtonRef={shouldFocusToggleButtonRef}
      />
    );
  } else {
    return <ExpandedNavigationPanel {...props} />;
  }
};

const ExpandedNavigationPanel: React.FC<NavigationPanelProps> = ({
  siteName,
  mode = 'static',
  multiColumn,
  onToggleCollapsed,
  shouldFocusToggleButtonRef,
}) => {
  const intl = useIntl();
  const { signedIn, permissions } = useIdentity();

  const birdUi = isBirdUiEnabled();
  const { openComposer, composerPlacement } = useNavigationComposer();

  const isManager = canManageReports(permissions);
  const isAdmin = canViewAdminDashboard(permissions);
  const followRequestsCount = useFollowRequestsCount({ fetch: signedIn });

  const { customFeeds } = useCustomFeeds();
  const { followedHashtags } = useFollowedHashtags();

  const { sensor: topSensor, isInViewport: isScrolledToTop } = useScrollSensor({
    placement: 'top',
    tolerance: 2,
  });
  const { sensor: bottomSensor, isInViewport: isScrolledToBottom } =
    useScrollSensor({
      placement: 'bottom',
    });

  const explore = birdUi ? (
    <NavigationLink
      to={{
        pathname: trendsEnabled ? '/explore' : '/search',
        state: { focusTarget: FOCUS_TARGET.SEARCH },
      }}
      icon={MagnifyingGlassIcon}
      onClick={handleSearchLinkClick}
    >
      <FormattedMessage
        id='bird_ui.navigation.explore'
        defaultMessage='Explore'
      />
    </NavigationLink>
  ) : trendsEnabled ? (
    <NavigationLink to='/explore' icon={CompassIcon}>
      <FormattedMessage id='tabs_bar.explore' defaultMessage='Explore' />
    </NavigationLink>
  ) : null;

  const publicFeedsLink = usePublicFeedsLink();
  const publicFeeds = (!birdUi || multiColumn) && publicFeedsLink && (
    <NavigationLink
      to={publicFeedsLink.link}
      icon={publicFeedsLink.icon}
      isActive={publicFeedsLink.isActive}
    >
      {publicFeedsLink.label}
    </NavigationLink>
  );

  return (
    <nav
      className={classes.root}
      data-mode={mode}
      data-scrollable={!isScrolledToTop || !isScrolledToBottom}
      aria-label={intl.formatMessage(messages.main)}
    >
      {topSensor}
      <NavigationHeader
        multiColumn={multiColumn}
        siteName={siteName}
        isStuck={!isScrolledToTop}
        onToggleCollapsed={onToggleCollapsed}
        shouldFocusToggleButtonRef={shouldFocusToggleButtonRef}
        mode={mode}
        birdUi={birdUi}
        onCompose={openComposer}
      />
      {signedIn && (
        <>
          {transientSingleColumn && <TransientSingleColumnCallout />}
          <ul className={classes.list}>
            {(birdUi || multiColumn) && (
              <NavigationLink to='/home' icon={HouseIcon}>
                <FormattedMessage id='tabs_bar.home' defaultMessage='Home' />
              </NavigationLink>
            )}
            {explore}
            {publicFeeds}
            {(birdUi || multiColumn) && <NotificationsLink />}
            {multiColumn && <MultiColumnLinks />}
            <NavigationLink to='/pending-mentions' icon={ChatCircleIcon}>
              <FormattedMessage
                id='navigation_bar.pending_mentions'
                defaultMessage='Awaiting reply'
              />
            </NavigationLink>
            {(birdUi || multiColumn) && <ChatLink />}
            {!multiColumn && (
              <NavigationLink to='/bookmarks' icon={BookmarkSimpleIcon}>
                {birdUi ? (
                  <FormattedMessage
                    id='navigation_bar.bookmarks'
                    defaultMessage='Bookmarks'
                  />
                ) : (
                  <FormattedMessage
                    id='navigation_bar.saved_posts'
                    defaultMessage='Saved Posts'
                  />
                )}
              </NavigationLink>
            )}

            <AccountSwitcher renderTrigger={renderAccountSwitchLink} />
            {birdUi && !multiColumn && composerPlacement !== 'sidebar' && (
              <li>
                <Button
                  leadingIcon={PenNibIcon}
                  onClick={openComposer}
                  variant='solid'
                  color='accent'
                  size='md'
                  className={classes.newPostButton}
                >
                  <FormattedMessage
                    id='tabs_bar.publish'
                    defaultMessage='New Post'
                  />
                </Button>
              </li>
            )}
            {followRequestsCount > 0 && (
              <NavigationLink
                to='/follow_requests'
                icon={UserPlusIcon}
                badgeCount={followRequestsCount}
              >
                <FormattedMessage
                  id='navigation_bar.follow_requests'
                  defaultMessage='Follow Requests'
                />
              </NavigationLink>
            )}

            <ListSection
              id='custom-feeds'
              title={
                <FormattedMessage
                  id='tabs_bar.custom_feeds'
                  defaultMessage='Custom Feeds'
                />
              }
            >
              <NavigationLink key='new' to='/lists/new' icon={PlusIcon}>
                <FormattedMessage
                  id='tabs_bar.create_custom_feed'
                  defaultMessage='Create Feed'
                />
              </NavigationLink>
              {customFeeds.map((feed) => (
                <NavigationLink
                  key={feed.id}
                  to={`/lists/${feed.id}`}
                  icon={StackIcon}
                >
                  {feed.title}
                </NavigationLink>
              ))}
            </ListSection>

            {followedHashtags.length > 0 && (
              <ListSection
                id='followed-hashtags'
                title={
                  <FormattedMessage
                    id='tabs_bar.followed_hashtags'
                    defaultMessage='Followed Hashtags'
                  />
                }
              >
                {followedHashtags.slice(0, MAX_HASHTAG_COUNT).map((tag) => (
                  <NavigationLink key={tag.name} to={`/tags/${tag.name}`}>
                    #{tag.name}
                  </NavigationLink>
                ))}
                {followedHashtags.length > MAX_HASHTAG_COUNT && (
                  <NavigationLink key='view-all' to='/followed_tags'>
                    <FormattedMessage
                      id='tabs_bar.followed_tags_view_all'
                      defaultMessage='View all'
                    />
                  </NavigationLink>
                )}
              </ListSection>
            )}

            {isManager && (
              <NavigationLink
                withDivider
                as='a'
                href='/admin/reports'
                icon={ShieldStarIcon}
              >
                <FormattedMessage
                  id='navigation_bar.moderation'
                  defaultMessage='Moderation'
                />
              </NavigationLink>
            )}

            {isAdmin && (
              <NavigationLink
                withDivider={!isManager}
                as='a'
                href='/admin/dashboard'
                icon={GavelIcon}
              >
                <FormattedMessage
                  id='navigation_bar.administration'
                  defaultMessage='Administration'
                />
              </NavigationLink>
            )}
          </ul>

          <footer className={classes.footer}>
            {birdUi && !multiColumn && mode === 'static' && (
              <NavigationAccountCardAndMenu />
            )}
            <FooterLinks multiColumn={multiColumn} />
          </footer>
        </>
      )}
      {!signedIn && (
        <>
          <ul className={classes.list}>
            <NavigationLink to='/about' icon={InfoIcon}>
              <FormattedMessage
                id='footer.about_this_server'
                defaultMessage='About'
              />
            </NavigationLink>
            {explore ?? (
              <NavigationLink
                to={{
                  pathname: '/search',
                  state: { focusTarget: FOCUS_TARGET.SEARCH },
                }}
                icon={MagnifyingGlassIcon}
                onClick={handleSearchLinkClick}
              >
                <FormattedMessage
                  id='tabs_bar.search'
                  defaultMessage='Search'
                />
              </NavigationLink>
            )}
            {publicFeeds}
          </ul>
          <div className={classes.loggedOutContent}>
            {disabledAccountId ? <DisabledAccountBanner /> : <LoggedOutInfo />}
          </div>
          <footer className={classes.footer}>
            <FooterLinks multiColumn={multiColumn} />
          </footer>
        </>
      )}
      <div
        className={classes.bottomScrollFade}
        data-stuck={!isScrolledToBottom}
      />
      {bottomSensor}
    </nav>
  );
};

const MultiColumnLinks: React.FC = () => {
  const { accountId } = useIdentity();
  const account = useAccount(accountId);
  const dispatch = useAppDispatch();
  const openScheduledPosts = useCallback(() => {
    dispatch(openModal({ modalType: 'SCHEDULED_STATUSES', modalProps: {} }));
  }, [dispatch]);

  return (
    <>
      <NavigationLink to='/lists' icon={StackIcon} withDivider>
        <FormattedMessage
          id='tabs_bar.custom_feeds'
          defaultMessage='Custom Feeds'
        />
      </NavigationLink>
      <NavigationLink to='/followed_tags' icon={HashIcon}>
        <FormattedMessage
          id='tabs_bar.followed_hashtags'
          defaultMessage='Followed Hashtags'
        />
      </NavigationLink>
      <NavigationLink to='/favourites' icon={HeartIcon}>
        <FormattedMessage
          id='navigation_bar.liked_posts'
          defaultMessage='Liked Posts'
        />
      </NavigationLink>
      <NavigationLink to='/bookmarks' icon={BookmarkSimpleIcon}>
        <FormattedMessage
          id='navigation_bar.bookmarks'
          defaultMessage='Bookmarks'
        />
      </NavigationLink>
      {account && (
        <NavigationLink
          to={`/@${account.acct}/collections`}
          icon={CirclesFourIcon}
        >
          <FormattedMessage
            id='navigation_bar.collections'
            defaultMessage='Collections'
          />
        </NavigationLink>
      )}
      <NavigationLink
        as='button'
        icon={CalendarIcon}
        onClick={openScheduledPosts}
      >
        <FormattedMessage
          id='scheduled_statuses.open'
          defaultMessage='Scheduled posts'
        />
      </NavigationLink>
      <NavigationLink to='/conversations' icon={AtIcon}>
        <FormattedMessage
          id='navigation_bar.direct'
          defaultMessage='Private mentions'
        />
      </NavigationLink>
    </>
  );
};

const TransientSingleColumnCallout: React.FC = () => (
  <Callout className={classes.callout}>
    <FormattedMessage
      id='navigation_bar.opened_in_single_column_layout'
      defaultMessage='Posts, profiles, and other pages are opened in the single-column layout by default.'
    />
    <br />
    <a href={`/deck${location.pathname}`}>
      <FormattedMessage
        id='navigation_bar.advanced_interface'
        defaultMessage='Open in advanced web interface'
      />
    </a>
  </Callout>
);

export function handleSearchLinkClick() {
  const mainSearchInput = document.querySelector<HTMLInputElement>(
    '[data-column-root] input[data-main-search]',
  );

  // Focus the main search input if we're already on the search page
  if (mainSearchInput) {
    mainSearchInput.focus();
    return;
  }

  // Otherwise, the search element is not on screen yet and
  // the page needs to be rendered first. In this case, we use
  // `invokeVirtualIosKeyboard` to work around an iOS quirk that
  // prevents the virtual keyboard from opening when an element wasn't
  // focused synchronously.
  invokeVirtualIosKeyboard();
}

const renderAccountSwitchLink = ({
  openManage,
}: {
  openManage: () => void;
}) => (
  <NavigationLink
    as='button'
    icon={ArrowsLeftRightIcon}
    onClick={openManage}
    aria-haspopup='dialog'
  >
    <FormattedMessage
      id='navigation_panel.account_switch'
      defaultMessage='Switch accounts'
    />
  </NavigationLink>
);

const NotificationsLink: React.FC = () => {
  const count = useNotificationsCount();
  return (
    <NavigationLink to='/notifications' icon={BellIcon} badgeCount={count}>
      <FormattedMessage
        id='tabs_bar.notifications'
        defaultMessage='Notifications'
      />
    </NavigationLink>
  );
};

const ChatLink: React.FC = () => {
  const count = useDmUnreadCount();
  return (
    <NavigationLink
      to='/direct_message'
      icon={ChatCircleDotsIcon}
      badgeCount={count}
    >
      <FormattedMessage id='bird_ui.navigation.chat' defaultMessage='Chat' />
    </NavigationLink>
  );
};
