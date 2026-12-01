-- Next of kin / M-Pesa statement answers (Yes or No). Back up, then run once, after applications.sql.
ALTER TABLE `device_applications`
  ADD COLUMN `next_of_kin_provided` varchar(3) NULL,
  ADD COLUMN `mpesa_statement_provided` varchar(3) NULL;

ALTER TABLE `devices_allocations`
  ADD COLUMN `next_of_kin_provided` varchar(3) NULL,
  ADD COLUMN `mpesa_statement_provided` varchar(3) NULL;
