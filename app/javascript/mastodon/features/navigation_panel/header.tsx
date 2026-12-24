import { useEffect, useRef } from 'react';

import { FormattedMessage } from 'react-intl';

import classNames from 'classnames';
import { Link } from 'react-router-dom';

import {
  CaretLineLeftIcon,
  CaretLineRightIcon,
  PenNibIcon,
} from '@phosphor-icons/react';

import { Button, IconButton } from '@/mastodon/components/button';
import { IconLogo } from '@/mastodon/components/logo';
import { useIdentity } from '@/mastodon/identity_context';
import { customAppIcon, domain, title } from '@/mastodon/initial_state';

import { getNavigationSkipLinkId } from '../ui/components/skip_links';

import { NavigationLogo } from './components/navigation_logo';
import classes from './header.module.scss';
import { MiniNav } from './mini_nav';

export const NavigationHeader: React.FC<{
  siteName?: string;
  multiColumn?: boolean;
  isStuck: boolean;
  mode: 'slide-out' | 'static';
  onToggleCollapsed?: () => void;
  birdUi: boolean;
  onCompose: () => void;
  shouldFocusToggleButtonRef?: React.RefObject<boolean>;
}> = ({
  siteName,
  multiColumn,
  isStuck,
  mode,
  onToggleCollapsed,
  birdUi,
  onCompose,
  shouldFocusToggleButtonRef,
}) => {
  const { signedIn } = useIdentity();

  const toggleButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (shouldFocusToggleButtonRef?.current) {
      toggleButtonRef.current?.focus();
      shouldFocusToggleButtonRef.current = false;
    }
  }, [shouldFocusToggleButtonRef]);

  return (
    <header className={classes.root} data-stuck={isStuck}>
      <div className={classes.logoLockupWrapper}>
        <LogoLockup siteName={siteName} />
        {signedIn && mode === 'static' && onToggleCollapsed && (
          <IconButton
            icon={multiColumn ? CaretLineLeftIcon : CaretLineRightIcon}
            size='sm'
            tooltipPlacement='bottom'
            onClick={onToggleCollapsed}
            className='rtl-flip'
            ref={toggleButtonRef}
          >
            <FormattedMessage
              id='navigation_bar.minimize'
              defaultMessage='Minimize Menu'
            />
          </IconButton>
        )}
      </div>

      {signedIn && !birdUi && !multiColumn && (
        <>
          {mode === 'static' && <MiniNav />}

          <Button
            leadingIcon={PenNibIcon}
            onClick={onCompose}
            variant='solid'
            color='accent'
            size='md'
            className={classes.newPostButton}
          >
            <FormattedMessage id='tabs_bar.publish' defaultMessage='New Post' />
          </Button>
        </>
      )}
    </header>
  );
};

export const LogoLockup: React.FC<{
  siteName?: string;
  className?: string;
}> = ({ siteName, className }) => {
  return (
    <Link
      to='/'
      className={classNames(classes.lockupLink, className)}
      id={getNavigationSkipLinkId()}
    >
      {customAppIcon && (
        <img src={customAppIcon} alt='' className={classes.lockupIcon} />
      )}
      <span className={classes.lockupContent}>
        <span className={classes.lockupName}>
          <NavigationLogo siteName={siteName ?? title ?? domain} />
        </span>
        <span className={classes.lockupPoweredBy}>
          <FormattedMessage
            id='navigation_bar.powered_by_mastodon'
            defaultMessage='powered by {logo}Mastodon'
            values={{
              logo: <IconLogo role='presentation' />,
            }}
          />
        </span>
      </span>
    </Link>
  );
};
