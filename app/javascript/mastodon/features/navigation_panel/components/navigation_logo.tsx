import { useAccount } from '@/mastodon/hooks/useAccount';
import { autoPlayGif, me } from '@/mastodon/initial_state';

export const NavigationLogo: React.FC<{ siteName?: string }> = ({
  siteName,
}) => {
  const account = useAccount(me);
  if (!account?.custom_logo_enabled || !account.custom_logo) {
    return siteName;
  }

  const src = autoPlayGif ? account.custom_logo : account.custom_logo_static;
  return src ? (
    <img
      src={src}
      alt={account.custom_logo_description || (siteName ?? 'Mastodon')}
      className='logo logo--custom'
    />
  ) : (
    siteName
  );
};
