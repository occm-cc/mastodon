# frozen_string_literal: true

# Multi-account switcher configuration
raw_settings =
  if Rails.application.respond_to?(:config_for)
    Rails.application.config_for(:settings)
  else
    {}
  end

default_settings = { 'retain_tokens' => true, 'refresh_flow' => true }

multi_account_settings =
  case raw_settings
  when Hash
    ma_config = raw_settings.fetch('multi_account', nil) ||
      raw_settings.fetch(:multi_account, nil) ||
      {}
    ma_config = ma_config.to_h if ma_config.respond_to?(:to_h) && !ma_config.is_a?(Hash)
    default_settings.merge(ma_config.transform_keys(&:to_s))
  else
    default_settings.dup
  end

config_from_env = {
  'client_id' => ENV.fetch('MA_MULTI_ACCOUNT_CLIENT_ID', nil),
  'client_secret' => ENV.fetch('MA_MULTI_ACCOUNT_CLIENT_SECRET', nil),
  'redirect_uri' => ENV.fetch('MA_MULTI_ACCOUNT_REDIRECT_URI', nil),
  'retain_tokens' => ENV.fetch('MA_MULTI_ACCOUNT_RETAIN_TOKENS', nil),
  'refresh_flow' => ENV.fetch('MA_MULTI_ACCOUNT_REFRESH_FLOW', nil),
}.reject { |_k, v| v.nil? || v.to_s.strip.empty? }

merged_config = multi_account_settings.merge(config_from_env)

Rails.configuration.x.multi_account =
  ActiveSupport::HashWithIndifferentAccess.new(merged_config)

boolean_cast = ActiveModel::Type::Boolean.new
%i(retain_tokens refresh_flow).each do |key|
  value = Rails.configuration.x.multi_account[key]
  value = value.presence if value.is_a?(String)
  Rails.configuration.x.multi_account[key] = boolean_cast.cast(value) != false
end
