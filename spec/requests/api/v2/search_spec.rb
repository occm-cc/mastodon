# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Search API' do
  context 'with token' do
    include_context 'with API authentication', oauth_scopes: 'read:search'

    describe 'GET /api/v2/search' do
      let!(:bob)   { Fabricate(:account, username: 'bob_test') }
      let!(:ana)   { Fabricate(:account, username: 'ana_test') }
      let!(:tom)   { Fabricate(:account, username: 'tom_test') }
      let(:params) { { q: 'test' } }

      it 'returns http success' do
        get '/api/v2/search', headers: headers, params: params

        expect(response).to have_http_status(200)
        expect(response.content_type)
          .to start_with('application/json')
      end

      context 'when searching posts by local mutuals', :search do
        let(:author) { Fabricate(:account, indexable: false) }
        let!(:post) { Fabricate(:status, account: author, text: '커뮤니티 활동 기록', visibility: :unlisted) }

        def search_post_ids(query = '커뮤니티')
          get '/api/v2/search', headers: headers, params: { q: query, type: 'statuses' }
          expect(response).to have_http_status(200)
          response.parsed_body[:statuses].pluck(:id)
        end

        it 'searches existing unlisted and followers-only posts only while both local accounts follow each other' do
          followers_post = Fabricate(:status, account: author, text: post.text, visibility: :private)
          Fabricate(:status, account: author, text: post.text, visibility: :direct)
          Fabricate(:status, account: author, text: post.text, visibility: :limited)
          user.account.follow!(author)
          expect(search_post_ids).to be_empty

          author.follow!(user.account)
          expect(search_post_ids).to contain_exactly(post.id.to_s, followers_post.id.to_s)
          expect(search_post_ids("from:@#{author.username} 커뮤니티")).to contain_exactly(post.id.to_s, followers_post.id.to_s)
          expect(search_post_ids('in:public 커뮤니티')).to be_empty
          expect(search_post_ids('in:library 커뮤니티')).to be_empty

          author.unfollow!(user.account)
          expect(search_post_ids).to be_empty

          author.follow!(user.account)
          user.account.unfollow!(author)
          expect(search_post_ids).to be_empty
        end

        it 'keeps public search available to signed-in strangers and respects mutes between mutuals' do
          public_author = Fabricate(:account, indexable: true)
          public_post = Fabricate(:status, account: public_author, text: post.text, visibility: :public)
          user.account.follow!(author)
          author.follow!(user.account)
          user.account.mute!(author)

          expect(search_post_ids).to contain_exactly(public_post.id.to_s)
          expect(search_post_ids('in:public 커뮤니티')).to contain_exactly(public_post.id.to_s)
        end

        it 'preserves library search and excludes remote mutuals' do
          remote = Fabricate(:account, domain: 'example.org')
          remote.follow!(user.account)
          user.account.follow!(remote)
          remote_post = Fabricate(:status, account: remote, text: post.text, visibility: :unlisted, uri: 'https://example.org/statuses/1')
          remote_followers_post = Fabricate(:status, account: remote, text: post.text, visibility: :private, uri: 'https://example.org/statuses/2')
          Fabricate(:bookmark, status: post, account: user.account)
          # Include the remote post in the personal index for a different local user.
          Fabricate(:bookmark, status: remote_post, account: author)
          Fabricate(:bookmark, status: remote_followers_post, account: author)

          expect(search_post_ids).to contain_exactly(post.id.to_s)
          expect(search_post_ids('in:library 커뮤니티')).to contain_exactly(post.id.to_s)
        end

        it 'checks the current post visibility when the index is stale' do
          user.account.follow!(author)
          author.follow!(user.account)
          expect(search_post_ids).to contain_exactly(post.id.to_s)

          post.update_column(:visibility, :direct)
          expect(search_post_ids).to be_empty
        end

        it 'keeps posts searchable by local mutuals across account protection changes' do
          user.account.follow!(author)
          author.follow!(user.account)
          author.update!(protected_account: true)
          AccountProtectionWorker.new.perform(author.id)
          expect(post.reload).to be_private_visibility
          expect(search_post_ids).to contain_exactly(post.id.to_s)

          author.update!(protected_account: false)
          AccountProtectionWorker.new.perform(author.id)
          expect(search_post_ids).to contain_exactly(post.id.to_s)
        end
      end

      context 'when searching accounts' do
        let(:params) { { q: 'test', type: 'accounts' } }

        it 'returns all matching accounts' do
          get '/api/v2/search', headers: headers, params: params

          expect(response.parsed_body[:accounts].pluck(:id)).to contain_exactly(bob.id.to_s, ana.id.to_s, tom.id.to_s)
        end

        context 'with truthy `resolve`' do
          let(:params) { { q: 'test1', resolve: '1' } }

          it 'returns http unauthorized' do
            get '/api/v2/search', headers: headers, params: params

            expect(response).to have_http_status(200)
            expect(response.content_type)
              .to start_with('application/json')
          end
        end

        context 'with valid `offset` value' do
          let(:params) { { q: 'test1', offset: 1 } }

          it 'returns http unauthorized' do
            get '/api/v2/search', headers: headers, params: params

            expect(response).to have_http_status(200)
            expect(response.content_type)
              .to start_with('application/json')
          end
        end

        context 'with negative `offset` value' do
          let(:params) { { q: 'test1', offset: '-100', type: 'accounts' } }

          it 'returns http bad_request' do
            get '/api/v2/search', headers: headers, params: params

            expect(response).to have_http_status(400)
            expect(response.content_type)
              .to start_with('application/json')
          end
        end

        context 'with negative `limit` value' do
          let(:params) { { q: 'test1', limit: '-100', type: 'accounts' } }

          it 'returns http bad_request' do
            get '/api/v2/search', headers: headers, params: params

            expect(response).to have_http_status(400)
            expect(response.content_type)
              .to start_with('application/json')
          end
        end

        context 'with following=true' do
          let(:params) { { q: 'test', type: 'accounts', following: 'true' } }

          before do
            user.account.follow!(ana)
          end

          it 'returns only the followed accounts' do
            get '/api/v2/search', headers: headers, params: params

            expect(response.parsed_body[:accounts].pluck(:id)).to contain_exactly(ana.id.to_s)
          end
        end
      end

      context 'when search raises syntax error' do
        before { allow(Search).to receive(:new).and_raise(SearchQueryTransformer::QueryError) }

        it 'returns http bad request' do
          get '/api/v2/search', headers: headers, params: params

          expect(response).to have_http_status(400)
          expect(response.content_type)
            .to start_with('application/json')
        end
      end

      context 'when search raises not found error' do
        before { allow(Search).to receive(:new).and_raise(ActiveRecord::RecordNotFound) }

        it 'returns http not_found' do
          get '/api/v2/search', headers: headers, params: params

          expect(response).to have_http_status(404)
          expect(response.content_type)
            .to start_with('application/json')
        end
      end

      context 'when `account_search` FASP is enabled', feature: :fasp do
        it 'enqueues a retrieval job and adds a header to inform the client' do
          get '/api/v2/search', headers: headers, params: params

          expect(Fasp::AccountSearchWorker).to have_enqueued_sidekiq_job
          expect(response.headers['Mastodon-Async-Refresh']).to be_present
        end
      end
    end
  end

  context 'without token' do
    describe 'GET /api/v2/search' do
      let(:search_params) { nil }

      before do
        get '/api/v2/search', params: search_params
      end

      context 'without a `q` param' do
        it 'returns http bad_request' do
          expect(response).to have_http_status(400)
          expect(response.content_type)
            .to start_with('application/json')
        end
      end

      context 'with a `q` shorter than 5 characters' do
        let(:search_params) { { q: 'test' } }

        it 'returns http success' do
          expect(response).to have_http_status(200)
          expect(response.content_type)
            .to start_with('application/json')
        end
      end

      context 'with a `q` equal to or longer than 5 characters' do
        let(:search_params) { { q: 'test1' } }

        it 'returns http success' do
          expect(response).to have_http_status(200)
          expect(response.content_type)
            .to start_with('application/json')
        end

        context 'with truthy `resolve`' do
          let(:search_params) { { q: 'test1', resolve: '1' } }

          it 'returns http unauthorized' do
            expect(response).to have_http_status(401)
            expect(response.content_type)
              .to start_with('application/json')
            expect(response.body).to match('resolve remote resources')
          end
        end

        context 'with `offset`' do
          let(:search_params) { { q: 'test1', offset: 1 } }

          it 'returns http unauthorized' do
            expect(response).to have_http_status(401)
            expect(response.content_type)
              .to start_with('application/json')
            expect(response.body).to match('pagination is not supported')
          end
        end
      end
    end
  end
end
