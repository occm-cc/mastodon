# frozen_string_literal: true

class Api::V1::MultiAccountsController < Api::BaseController
  skip_before_action :require_authenticated_user!, only: [:consume]
  skip_before_action :require_not_suspended!, only: [:consume]

  def consume
    payload_params = params.require(:payload).permit(:state, :nonce, :authorization_code, :code_verifier)

    # Verify and consume state from Redis
    MultiAccounts::StateStore.consume!(
      payload_params[:state],
      payload_params[:nonce]
    )

    # Exchange authorization code for access token
    config = Rails.configuration.x.multi_account
    application = Doorkeeper::Application.find_by(uid: config[:client_id])

    unless application
      render json: { error: 'Multi-account OAuth application not found' }, status: 500
      return
    end

    client = Doorkeeper::OAuth::Client.new(application)
    grant = Doorkeeper.config.access_grant_model.by_token(payload_params[:authorization_code])

    unless grant
      render json: { error: 'Authorization code not found or already used' }, status: 401
      return
    end

    unless grant.application_id == application.id
      render json: { error: 'Authorization code does not match OAuth application' }, status: 401
      return
    end

    authorization_request = Doorkeeper::OAuth::AuthorizationCodeRequest.new(
      Doorkeeper.config,
      grant,
      client,
      {
        redirect_uri: config[:redirect_uri],
        code_verifier: payload_params[:code_verifier],
      }.compact
    )

    token_response = authorization_request.authorize

    if token_response.is_a?(Doorkeeper::OAuth::ErrorResponse)
      error_body = token_response.body
      error_message = error_body[:error_description] || error_body[:error] || I18n.t('multi_accounts.errors.token_exchange_failed')
      Rails.logger.warn("Multi-account token exchange failed: #{error_message}")
      render json: { error: error_message }, status: token_response.status == :unauthorized ? :unauthorized : :bad_request
      return
    end

    access_token = token_response.token
    begin
      updates = {}
      updates[:multi_account] = true if access_token.respond_to?(:multi_account=)
      updates[:purpose] = 'multi_account_refresh' if access_token.respond_to?(:purpose=)
      updates[:long_lived] = true if access_token.respond_to?(:long_lived=)
      access_token.update!(updates) if updates.present?
    rescue => e
      Rails.logger.error("[MultiAccount] Failed to mark token #{access_token&.id} with multi-account flags: #{e.message}")
    end

    resource_owner =
      if Doorkeeper.config.polymorphic_resource_owner?
        access_token.resource_owner
      else
        User.find_by(id: access_token.resource_owner_id)
      end

    unless resource_owner
      render json: { error: 'Account not found' }, status: 404
      return
    end

    account =
      if resource_owner.respond_to?(:account) && resource_owner.account
        resource_owner.account
      elsif resource_owner.is_a?(Account)
        resource_owner
      else
        Account.find_by(id: access_token.resource_owner_id)
      end

    unless account
      render json: { error: 'Account not found' }, status: 404
      return
    end

    render json: {
      token: access_token.token,
      account: {
        id: account.id.to_s,
        acct: account.acct,
        username: account.username,
        display_name: account.display_name,
        avatar: account.avatar_original_url,
        avatar_static: account.avatar_static_url,
      },
      scope: access_token.scopes.to_s,
      expires_at: access_token.expires_at&.iso8601,
      state: payload_params[:state],
      nonce: payload_params[:nonce],
    }
  rescue MultiAccounts::StateStore::InvalidStateError => e
    Rails.logger.warn("Multi-account invalid state error: #{e.message}")
    render json: { error: e.message }, status: 401
  rescue ActionController::ParameterMissing => e
    render json: { error: "Missing required parameter: #{e.param}" }, status: 400
  rescue ActiveRecord::RecordNotFound => e
    Rails.logger.error("Multi-account consume error: #{e.message}")
    render json: { error: 'Account not found' }, status: 404
  rescue => e
    Rails.logger.error("Multi-account consume error: #{e.message}")
    Rails.logger.error(e.backtrace.join("\n"))
    render json: { error: I18n.t('multi_accounts.errors.add_failed') }, status: 500
  end

  def refresh_token
    config = Rails.configuration.x.multi_account
    application = Doorkeeper::Application.find_by(uid: config[:client_id])

    unless application
      Rails.logger.error('Multi-account application not found for refresh_token')
      render json: { error: 'Multi-account application not found' }, status: 404
      return
    end

    token = Doorkeeper::AccessToken.create!(
      application: application,
      resource_owner_id: current_user.id,
      scopes: 'read write follow',
      expires_in: 10.years.to_i
    )

    begin
      updates = {}
      updates[:multi_account] = true if token.respond_to?(:multi_account=)
      updates[:purpose] = 'multi_account_refresh' if token.respond_to?(:purpose=)
      updates[:long_lived] = true if token.respond_to?(:long_lived=)
      token.update!(updates) if updates.present?
    rescue => e
      Rails.logger.warn("Failed to mark multi-account refresh token #{token&.id}: #{e.message}")
    end

    account = current_user.account

    render json: {
      token: token.token,
      account: {
        id: account.id.to_s,
        acct: account.acct,
        username: account.username,
        display_name: account.display_name,
        avatar: account.avatar_original_url,
        avatar_static: account.avatar_static_url,
      },
      scope: token.scopes.to_s,
      expires_at: token.expires_in ? (Time.current + token.expires_in).iso8601 : nil,
    }
  rescue => e
    Rails.logger.error("Multi-account token refresh failed: #{e.message}")
    Rails.logger.error(e.backtrace.join("\n"))
    render json: { error: I18n.t('multi_accounts.errors.refresh_failed') }, status: 500
  end
end
