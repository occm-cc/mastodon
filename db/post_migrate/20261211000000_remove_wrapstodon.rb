# frozen_string_literal: true

class RemoveWrapstodon < ActiveRecord::Migration[8.1]
  def up
    safety_assured do
      execute <<~SQL.squish
        DELETE FROM notifications
        WHERE type = 'annual_report' OR activity_type = 'GeneratedAnnualReport'
      SQL
      execute "DELETE FROM settings WHERE var = 'wrapstodon'"
    end

    drop_table :generated_annual_reports
    drop_table :annual_report_statuses_per_account_counts
  end

  def down
    raise ActiveRecord::IrreversibleMigration
  end
end
