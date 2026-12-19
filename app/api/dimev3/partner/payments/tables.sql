-- Tables behind the M-Pesa C2B payment links. Safe to run more than once.

-- Which business owns each M-Pesa paybill / till. One short code belongs to one business only.
CREATE TABLE IF NOT EXISTS payment_settings (
  primkey int AUTO_INCREMENT PRIMARY KEY,
  record_id varchar(100) NOT NULL,
  mpesa_short_code varchar(20) NOT NULL,
  settings_name varchar(200) NOT NULL DEFAULT '',
  hive_site_id varchar(100) NOT NULL,
  hive_site_name varchar(200) NOT NULL DEFAULT '',
  created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_mpesa_short_code (mpesa_short_code)
) DEFAULT CHARSET=utf8mb4;

-- Every payment received (same columns as octanev4). The unique key stops one M-Pesa receipt being saved twice.
CREATE TABLE IF NOT EXISTS transactions (
  primkey int AUTO_INCREMENT PRIMARY KEY,
  record_id varchar(500) NOT NULL,
  trx_id varchar(500) NOT NULL,
  trx_date varchar(500) NOT NULL,
  trx_month_year varchar(500) NOT NULL,
  trx_remark text NOT NULL,
  amount varchar(500) NOT NULL,
  trx_type varchar(500) NOT NULL,
  business_id varchar(500) NOT NULL,
  client_id varchar(500) NOT NULL,
  admin_id varchar(500) NOT NULL,
  TransactionType varchar(500) NOT NULL,
  BusinessShortCode varchar(500) NOT NULL,
  BillRefNumber varchar(500) NOT NULL,
  InvoiceNumber varchar(500) NOT NULL,
  OrgAccountBalance float NOT NULL,
  ThirdPartyTransID varchar(500) NOT NULL,
  MSISDN varchar(500) NOT NULL,
  FirstName varchar(500) NOT NULL,
  MiddleName varchar(500) NOT NULL,
  LastName varchar(500) NOT NULL,
  trx_msg varchar(500) NOT NULL,
  account_id varchar(500) NOT NULL,
  used_status varchar(500) NOT NULL,
  filter_date date NOT NULL,
  flw_id varchar(500) NOT NULL,
  flag_state varchar(500) NOT NULL,
  reconciled varchar(500) NOT NULL,
  trx_timestamp datetime NOT NULL,
  hive_site_name varchar(500) NOT NULL,
  hive_site_id varchar(500) NOT NULL,
  payment_mode varchar(500) NOT NULL,
  processor varchar(500) NOT NULL,
  station_id varchar(500) NOT NULL,
  currency varchar(500) NOT NULL,
  shift_id varchar(100) NOT NULL DEFAULT 'n/a',
  UNIQUE KEY uq_processor_receipt (processor(20), trx_id(100))
) DEFAULT CHARSET=utf8mb4;
