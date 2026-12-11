# frozen_string_literal: true

class DisallowedHashtagsValidator < ActiveModel::Validator
  def validate(status)
    return unless status.local? && !status.reblog?

    hashtags = Extractor.extract_hashtags(status.text, content_type: status.content_type)
    disallowed_hashtags = Tag.matching_name(hashtags).reject(&:usable?)
    status.errors.add(:text, I18n.t('statuses.disallowed_hashtags', tags: disallowed_hashtags.map(&:name).join(', '), count: disallowed_hashtags.size)) unless disallowed_hashtags.empty?
  end
end
