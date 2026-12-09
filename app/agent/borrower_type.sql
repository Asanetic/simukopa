-- Borrower type sent to Dime on customer registration. Back up, then run once.
ALTER TABLE `clients` ADD COLUMN `borrower_type` varchar(20) NULL AFTER `gender`;
