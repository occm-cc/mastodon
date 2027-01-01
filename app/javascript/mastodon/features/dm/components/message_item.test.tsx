import { Provider } from 'react-redux';

import ModalContainer from '@/mastodon/features/ui/containers/modal_container';
import type { DmMessage } from '@/mastodon/reducers/dm';
import { store } from '@/mastodon/store';
import { imageAttachmentFactoryAPI } from '@/testing/factories';
import { cleanup, fireEvent, render, screen } from '@/testing/rendering';

import { MessageItem } from './message_item';

import '@testing-library/jest-dom';

function renderMessage(attachments: DmMessage['attachments'], isOwn = false) {
  const message: DmMessage = {
    id: '1',
    dm_chat_room_uuid: 'room',
    account_id: 'alice',
    content: '',
    content_plain: '',
    in_reply_to_id: null,
    attachments,
    emojis: [],
    created_at: '2026-11-03T00:00:00Z',
    language: 'ko',
  };

  return render(
    <Provider store={store}>
      <MessageItem
        message={message}
        isOwn={isOwn}
        showAvatar={false}
        showName={false}
        showTimestamp={false}
      />
      <ModalContainer />
    </Provider>,
  );
}

describe('DM image attachments', () => {
  afterEach(cleanup);

  it('opens the selected original from its preview and supports zoom and dismissal', async () => {
    const first = imageAttachmentFactoryAPI({ blurhash: '' });
    const second = imageAttachmentFactoryAPI({
      id: '2',
      description: 'Map',
      preview_url: 'https://example.com/small/map.png',
      url: 'https://example.com/original/map.png',
      blurhash: '',
      meta: { original: { width: 1172, height: 1100 } },
    });
    const { container } = renderMessage([first, second]);

    const preview = screen.getByAltText('Map');
    expect(preview).toHaveAttribute('src', second.preview_url);
    fireEvent.click(preview);
    fireEvent.click(await screen.findByTitle('Zoom to actual size'));

    const zoomed = container.querySelector('.zoomable-image--zoomed-in img');
    expect(zoomed).toHaveAttribute('src', second.url);
    expect(zoomed).toHaveAttribute('width', '1172');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(container.querySelector('.media-modal')).not.toBeInTheDocument();
  });

  it('skips unavailable originals and lets the sender open an image without a preview', async () => {
    const pending = imageAttachmentFactoryAPI({ url: '' });
    const ready = imageAttachmentFactoryAPI({
      id: '2',
      preview_url: '',
      blurhash: '',
    });
    const { container } = renderMessage([pending, ready], true);

    const button = screen.getByRole('button', {
      name: 'Open full-size image 1',
    });
    expect(button.querySelector('img')).toHaveAttribute('src', ready.url);
    fireEvent.click(button);
    const close = await screen.findByTitle('Close');
    expect(container.querySelectorAll('.media-modal img')).toHaveLength(1);
    expect(container.querySelector('.media-modal img')).toHaveAttribute(
      'src',
      ready.url,
    );
    fireEvent.click(close);
  });
});
