-- Next of kin on the client record. Back up, then run once.
ALTER TABLE `clients`
  ADD COLUMN `next_of_kin_name` varchar(255) NULL,
  ADD COLUMN `next_of_kin_phone` varchar(30) NULL,
  ADD COLUMN `next_of_kin_relationship` varchar(50) NULL;
