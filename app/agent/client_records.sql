-- Figures for the Client Records report. Back up, then run once, after application_checks.sql.
ALTER TABLE `device_applications`
  ADD COLUMN `rate_per_month` decimal(6,2) NULL,
  ADD COLUMN `term_months` decimal(6,1) NULL,
  ADD COLUMN `processing_fee` decimal(12,2) NULL,
  ADD COLUMN `payday_note` varchar(255) NULL;

ALTER TABLE `devices_allocations`
  ADD COLUMN `rate_per_month` decimal(6,2) NULL,
  ADD COLUMN `term_months` decimal(6,1) NULL,
  ADD COLUMN `processing_fee` decimal(12,2) NULL,
  ADD COLUMN `payday_note` varchar(255) NULL;
