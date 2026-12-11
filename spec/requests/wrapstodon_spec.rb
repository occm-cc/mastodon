# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Retired Wrapstodon routes' do
  [
    [:get, '/@alice/wrapstodon/2025/example'],
    [:get, '/api/v1/annual_reports'],
    [:get, '/api/v1/annual_reports/2025'],
    [:get, '/api/v1/annual_reports/2025/state'],
    [:post, '/api/v1/annual_reports/2025/generate'],
    [:post, '/api/v1/annual_reports/2025/read'],
  ].each do |method, path|
    it "returns not found for #{method.upcase} #{path}" do
      public_send(method, path)

      expect(response).to have_http_status(404)
    end
  end
end
