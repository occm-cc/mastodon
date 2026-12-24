import { useCallback } from 'react';

import { FormattedMessage, useIntl } from 'react-intl';

import {
  GearIcon,
  GlobeIcon,
  ListIcon,
  SignOutIcon,
  UsersIcon,
} from '@phosphor-icons/react';

import elephantUIPlane from '@/images/elephant_ui_plane.svg';
import { openModal } from '@/mastodon/actions/modal';
import { Search } from '@/mastodon/components/search';
import { BirdUiComposer } from '@/mastodon/features/compose/components/bird_ui_composer';
import { NavigationAccountCardAndMenu } from '@/mastodon/features/navigation_panel/account_menu_items';
import {
  MiniHomeLink,
  MiniNotificationsLink,
} from '@/mastodon/features/navigation_panel/mini_nav';
import { MiniNavigationLink } from '@/mastodon/features/navigation_panel/navigation_link';
import { useIdentity } from '@/mastodon/identity_context';
import {
  localLiveFeedAccess,
  mascot,
  remoteLiveFeedAccess,
} from '@/mastodon/initial_state';
import { canViewFeed } from '@/mastodon/permissions';
import { useAppDispatch } from '@/mastodon/store';

import { getColumnSkipLinkId, getNavigationSkipLinkId } from '../skip_links';

import classes from './styles_multi_column.module.scss';

function focusMenu() {
  document.getElementById(getNavigationSkipLinkId())?.focus();
}

export const ComposeDrawer: React.FC<{ pinnedIds: ReadonlySet<string> }> = ({
  pinnedIds,
}) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const { signedIn, permissions } = useIdentity();
  const signOut = useCallback(() => {
    dispatch(openModal({ modalType: 'CONFIRM_LOG_OUT', modalProps: {} }));
  }, [dispatch]);

  return (
    <div className={classes.drawer} data-column-root>
      <nav
        className={classes.shortcuts}
        aria-label={intl.formatMessage({
          id: 'tabs_bar.menu',
          defaultMessage: 'Menu',
        })}
      >
        <MiniNavigationLink
          id={getColumnSkipLinkId(0)}
          to='/getting-started'
          icon={ListIcon}
          onClick={focusMenu}
        >
          <FormattedMessage id='tabs_bar.menu' defaultMessage='Menu' />
        </MiniNavigationLink>
        {signedIn && !pinnedIds.has('HOME') && <MiniHomeLink />}
        {signedIn && !pinnedIds.has('NOTIFICATIONS') && (
          <MiniNotificationsLink />
        )}
        {!pinnedIds.has('COMMUNITY') &&
          canViewFeed(signedIn, permissions, localLiveFeedAccess) && (
            <MiniNavigationLink to='/public/local' icon={UsersIcon}>
              <FormattedMessage
                id='column.community'
                defaultMessage='Local timeline'
              />
            </MiniNavigationLink>
          )}
        {!pinnedIds.has('PUBLIC') &&
          canViewFeed(signedIn, permissions, remoteLiveFeedAccess) && (
            <MiniNavigationLink to='/public' icon={GlobeIcon}>
              <FormattedMessage
                id='column.public'
                defaultMessage='Federated timeline'
              />
            </MiniNavigationLink>
          )}
        {signedIn && (
          <>
            <MiniNavigationLink
              as='a'
              href='/settings/preferences'
              icon={GearIcon}
            >
              <FormattedMessage
                id='tabs_bar.settings'
                defaultMessage='Settings'
              />
            </MiniNavigationLink>
            <MiniNavigationLink
              as='button'
              onClick={signOut}
              icon={SignOutIcon}
            >
              <FormattedMessage
                id='navigation_bar.sign_out'
                defaultMessage='Sign Out'
              />
            </MiniNavigationLink>
          </>
        )}
      </nav>
      <Search singleColumn={false} context='sidebar' />
      {signedIn && (
        <div className={classes.drawerBody}>
          <NavigationAccountCardAndMenu />
          <BirdUiComposer placement='sidebar' />
          <div className='drawer__inner__mastodon'>
            <img alt='' draggable='false' src={mascot ?? elephantUIPlane} />
          </div>
        </div>
      )}
    </div>
  );
};
