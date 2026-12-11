# frozen_string_literal: true

require 'rails_helper'

RSpec.describe PostStatusService do
  subject { described_class.new }

  it 'creates a new status' do
    account = Fabricate(:account)
    text = 'test status update'

    status = subject.call(account, text: text)

    expect(status).to be_persisted
    expect(status.text).to eq text
  end

  it 'creates a new response status' do
    in_reply_to_status = Fabricate(:status)
    account = Fabricate(:account)
    text = 'test status update'

    status = subject.call(account, text: text, thread: in_reply_to_status)

    expect(status).to be_persisted
    expect(status.text).to eq text
    expect(status.thread).to eq in_reply_to_status
  end

  context 'when scheduling a status' do
    let!(:account)         { Fabricate(:account) }
    let!(:future)          { Time.now.utc + 2.hours }
    let!(:previous_status) { Fabricate(:status, account: account) }

    it 'schedules a status for future creation and does not create one immediately' do
      media = Fabricate(:media_attachment, account: account)
      status = subject.call(account, text: 'Hi future!', media_ids: [media.id.to_s], scheduled_at: future)

      expect(status)
        .to be_a(ScheduledStatus)
        .and have_attributes(
          scheduled_at: eq(future),
          params: include(
            'text' => eq('Hi future!'),
            'media_ids' => contain_exactly(media.id.to_s)
          )
        )
      expect(media.reload.status).to be_nil
      expect(Status.where(text: 'Hi future!')).to_not exist
    end

    it 'does not change statuses_count of account or replies_count of thread previous status' do
      expect { subject.call(account, text: 'Hi future!', scheduled_at: future, thread: previous_status) }
        .to not_change { account.statuses_count }
        .and(not_change { previous_status.replies_count })
    end

    it 'returns existing status when used twice with idempotency key' do
      account = Fabricate(:account)
      status1 = described_class.new.call(account, text: 'test', idempotency: 'meepmeep', scheduled_at: future)
      status2 = described_class.new.call(account, text: 'test', idempotency: 'meepmeep', scheduled_at: future)
      expect(status2.id).to eq status1.id
    end

    context 'when scheduled_at is less than min offset' do
      let(:invalid_scheduled_time) { 4.minutes.from_now }

      it 'raises invalid record error' do
        expect do
          subject.call(account, text: 'Hi future!', scheduled_at: invalid_scheduled_time)
        end.to raise_error(
          ActiveRecord::RecordInvalid,
          'Validation failed: Scheduled at date must be in the future'
        )
      end
    end
  end

  it 'creates response to the original status of boost' do
    boosted_status = Fabricate(:status)
    in_reply_to_status = Fabricate(:status, reblog: boosted_status)
    account = Fabricate(:account)
    text = 'test status update'

    status = subject.call(account, text: text, thread: in_reply_to_status)

    expect(status).to be_persisted
    expect(status.text).to eq text
    expect(status.thread).to eq boosted_status
  end

  it 'creates a sensitive status' do
    status = create_status_with_options(sensitive: true)

    expect(status).to be_persisted
    expect(status).to be_sensitive
  end

  it 'creates a sensitive status when there is a CW and sensitive is not given' do
    status = create_status_with_options(spoiler_text: 'foo')

    expect(status).to be_sensitive
  end

  it 'creates a non-sensitive status with a CW when sensitive is explicitly false' do
    status = create_status_with_options(spoiler_text: 'foo', sensitive: false)

    expect(status).to have_attributes(spoiler_text: 'foo', sensitive: false)
  end

  it 'treats a string false sensitive value as explicitly false' do
    status = create_status_with_options(spoiler_text: 'foo', sensitive: 'false')

    expect(status).to have_attributes(spoiler_text: 'foo', sensitive: false)
  end

  it 'creates a status with spoiler text' do
    spoiler_text = 'spoiler text'

    status = create_status_with_options(spoiler_text: spoiler_text)

    expect(status).to be_persisted
    expect(status.spoiler_text).to eq spoiler_text
  end

  it 'creates a sensitive status when there is a CW but no text' do
    status = subject.call(Fabricate(:account), text: '', spoiler_text: 'foo')

    expect(status).to be_persisted
    expect(status).to be_sensitive
  end

  it 'creates a status with empty default spoiler text' do
    status = create_status_with_options(spoiler_text: nil)

    expect(status).to be_persisted
    expect(status.spoiler_text).to eq ''
  end

  it 'creates a status with the given visibility' do
    status = create_status_with_options(visibility: :private)

    expect(status).to be_persisted
    expect(status.visibility).to eq 'private'
  end

  context 'when publishing a public post' do
    let(:account) { Fabricate(:account) }

    context 'when the author is the local notice account' do
      let(:account) { Fabricate(:account, username: 'Notice') }

      it 'keeps untagged posts at the requested visibility' do
        %w(public unlisted private direct).each do |visibility|
          status = subject.call(account, text: '서버 점검 안내', visibility: visibility)

          expect(status.reload.visibility).to eq(visibility)
        end
      end

      it 'still limits public posts when the account is silenced' do
        account.update!(silenced_at: Time.current)

        expect(subject.call(account, text: '서버 점검 안내', visibility: :public)).to be_unlisted_visibility
      end
    end

    it 'keeps either promotion hashtag public' do
      %w(커뮤홍보 홍보).each do |tag|
        status = subject.call(account, text: "모집합니다! ##{tag}", visibility: 'public')

        expect(status.reload).to be_public_visibility
      end
    end

    it 'unlists a post with a similar hashtag or the word inside a URL' do
      status = subject.call(account, text: '#홍보글 https://example.com/#커뮤홍보', visibility: 'public')

      expect(status.reload).to be_unlisted_visibility
    end

    it 'also unlists an untagged post when public is the account default' do
      account.user.settings['default_privacy'] = 'public'
      account.user.save!

      expect(subject.call(account, text: '안녕하세요')).to be_unlisted_visibility
    end

    it 'recognizes a visible hashtag inside HTML markup' do
      status = subject.call(account, text: '<p><strong>#홍보</strong></p>', content_type: 'text/html', visibility: :public)

      expect(status).to be_public_visibility
      expect(status.tags.pluck(:name)).to contain_exactly('홍보')
    end

    it 'ignores tags inside code blocks in Markdown' do
      status = subject.call(account, text: "```\n#홍보\n```", content_type: 'text/markdown', visibility: :public)

      expect(status).to be_unlisted_visibility
      expect(status.tags).to be_empty
    end

    it 'respects narrower audiences even when the post has a promotion hashtag' do
      %w(unlisted private direct).each do |visibility|
        expect(subject.call(account, text: '#홍보', visibility: visibility).visibility).to eq(visibility)
      end
    end
  end

  it 'forces public and unlisted statuses from protected accounts to followers-only' do
    account = Fabricate(:user).account
    account.update!(protected_account: true)

    public_status = subject.call(account, text: '#홍보', visibility: :public)
    untagged_status = subject.call(account, text: 'public', visibility: :public)
    unlisted_status = subject.call(account, text: 'unlisted', visibility: :unlisted)

    expect(public_status.visibility).to eq 'private'
    expect(public_status.visibility_before_protection).to eq Status.visibilities.fetch('public')
    expect(untagged_status.visibility).to eq 'private'
    expect(untagged_status.visibility_before_protection).to eq Status.visibilities.fetch('unlisted')
    expect(unlisted_status.visibility).to eq 'private'
    expect(unlisted_status.visibility_before_protection).to eq Status.visibilities.fetch('unlisted')
  end

  it 'raises on an invalid visibility' do
    expect do
      create_status_with_options(visibility: :xxx)
    end.to raise_error(
      ActiveRecord::RecordInvalid,
      'Validation failed: Visibility is not included in the list'
    )
  end

  it 'creates a status with limited visibility for silenced users' do
    status = subject.call(Fabricate(:account, silenced: true), text: '#홍보', visibility: :public)

    expect(status).to be_persisted
    expect(status.visibility).to eq 'unlisted'
  end

  it 'creates a status for the given application' do
    application = Fabricate(:application)

    status = create_status_with_options(application: application)

    expect(status).to be_persisted
    expect(status.application).to eq application
  end

  it 'creates a status with a language set' do
    account = Fabricate(:account)
    text = 'This is an English text.'

    status = subject.call(account, text: text)

    expect(status.language).to eq 'en'
  end

  it 'creates a status with the quote approval policy set' do
    status = create_status_with_options(quote_approval_policy: InteractionPolicy::POLICY_FLAGS[:followers] << 16)

    expect(status.quote_approval_policy).to eq(InteractionPolicy::POLICY_FLAGS[:followers] << 16)
  end

  it 'processes mentions' do
    mention_service = instance_double(ProcessMentionsService)
    allow(mention_service).to receive(:call)
    allow(ProcessMentionsService).to receive(:new).and_return(mention_service)
    account = Fabricate(:account)

    status = subject.call(account, text: 'test status update')

    expect(ProcessMentionsService).to have_received(:new)
    expect(mention_service).to have_received(:call).with(status)
  end

  it 'safeguards mentions' do
    account = Fabricate(:account)
    mentioned_account = Fabricate(:account, username: 'alice')
    unexpected_mentioned_account = Fabricate(:account, username: 'bob')

    expect do
      subject.call(account, text: '@alice hm, @bob is really annoying lately', allowed_mentions: [mentioned_account.id])
    end.to raise_error(an_instance_of(described_class::UnexpectedMentionsError).and(having_attributes(accounts: [unexpected_mentioned_account])))
  end

  it 'processes duplicate mentions correctly' do
    account = Fabricate(:account)
    Fabricate(:account, username: 'alice')

    expect do
      subject.call(account, text: '@alice @alice @alice hey @alice')
    end.to_not raise_error
  end

  it 'processes hashtags' do
    hashtags_service = instance_double(ProcessHashtagsService)
    allow(hashtags_service).to receive(:call)
    allow(ProcessHashtagsService).to receive(:new).and_return(hashtags_service)
    account = Fabricate(:account)

    status = subject.call(account, text: 'test status update')

    expect(ProcessHashtagsService).to have_received(:new)
    expect(hashtags_service).to have_received(:call).with(status)
  end

  it 'processes tagged objects' do
    account = Fabricate(:account)
    collection = Fabricate(:collection)

    status = subject.call(account, text: "test #{ActivityPub::TagManager.instance.uri_for(collection)} #{ActivityPub::TagManager.instance.uri_for(collection)}")

    expect(status.tagged_objects.map(&:object))
      .to contain_exactly(collection)
  end

  it 'gets distributed' do
    allow(DistributionWorker).to receive(:perform_async)
    allow(ActivityPub::DistributionWorker).to receive(:perform_async)

    account = Fabricate(:account)

    status = subject.call(account, text: 'test status update')

    expect(DistributionWorker).to have_received(:perform_async).with(status.id)
    expect(ActivityPub::DistributionWorker).to have_received(:perform_async).with(status.id)
  end

  it 'crawls links' do
    allow(LinkCrawlWorker).to receive(:perform_async)
    account = Fabricate(:account)

    status = subject.call(account, text: 'test status update')

    expect(LinkCrawlWorker).to have_received(:perform_async).with(status.id)
  end

  it 'attaches the given media to the created status' do
    account = Fabricate(:account)
    media = Fabricate(:media_attachment, account: account)

    status = subject.call(
      account,
      text: 'test status update',
      media_ids: [media.id.to_s]
    )

    expect(media.reload.status).to eq status
  end

  it 'does not attach media from another account to the created status' do
    account = Fabricate(:account)
    media = Fabricate(:media_attachment, account: Fabricate(:account))

    expect do
      subject.call(
        account,
        text: 'test status update',
        media_ids: [media.id.to_s]
      )
    end.to raise_error(
      Mastodon::ValidationError,
      I18n.t('media_attachments.validations.not_found', ids: media.id)
    )
  end

  it 'does not allow attaching more files than configured limit' do
    stub_const('Status::MEDIA_ATTACHMENTS_LIMIT', 1)
    account = Fabricate(:account)

    expect do
      subject.call(
        account,
        text: 'test status update',
        media_ids: Array.new(2) { Fabricate(:media_attachment, account: account) }.map { |m| m.id.to_s }
      )
    end.to raise_error(
      Mastodon::ValidationError,
      I18n.t('media_attachments.validations.too_many')
    )
  end

  it 'does not allow attaching both videos and images' do
    account = Fabricate(:account)
    video   = Fabricate(:media_attachment, type: :video, account: account)
    image   = Fabricate(:media_attachment, type: :image, account: account)

    video.update(type: :video)

    expect do
      subject.call(
        account,
        text: 'test status update',
        media_ids: [
          video,
          image,
        ].map { |m| m.id.to_s }
      )
    end.to raise_error(
      Mastodon::ValidationError,
      I18n.t('media_attachments.validations.images_and_video')
    )
  end

  it 'correctly requests a quote for remote posts' do
    account = Fabricate(:account)
    quoted_status = Fabricate(:status, account: Fabricate(:account, domain: 'example.com'))

    expect { subject.call(account, text: 'test', quoted_status: quoted_status) }
      .to enqueue_sidekiq_job(ActivityPub::QuoteRequestWorker)
  end

  it 'allows quotes with spoilers and no text' do
    account = Fabricate(:account)
    quoted_status = Fabricate(:status, account: Fabricate(:account, domain: 'example.com'))

    expect { subject.call(account, spoiler_text: 'test', quoted_status: quoted_status) }
      .to enqueue_sidekiq_job(ActivityPub::QuoteRequestWorker)
  end

  it 'correctly downgrades visibility for private self-quotes' do
    account = Fabricate(:account)
    quoted_status = Fabricate(:status, account: account, visibility: :private)

    status = subject.call(account, text: 'test', quoted_status: quoted_status)
    expect(status).to be_private_visibility
  end

  it 'correctly preserves visibility for private mentions self-quoting private posts' do
    account = Fabricate(:account)
    quoted_status = Fabricate(:status, account: account, visibility: :private)

    status = subject.call(account, text: 'test', quoted_status: quoted_status, visibility: 'direct')
    expect(status).to be_direct_visibility
  end

  it 'returns existing status when used twice with idempotency key' do
    account = Fabricate(:account)
    status1 = described_class.new.call(account, text: 'test', idempotency: 'meepmeep')
    status2 = described_class.new.call(account, text: 'test', idempotency: 'meepmeep')
    expect(status2.id).to eq status1.id
  end

  def create_status_with_options(**options)
    subject.call(Fabricate(:account), options.merge(text: 'test'))
  end
end
