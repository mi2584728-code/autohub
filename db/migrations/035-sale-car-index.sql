-- 251: the sale by car. Every page that asks "has this car sold?" walks this
-- path - the stock ageing list, the catalogue, the API - and with 20,000 sales
-- on the books each unanswered question was reading the whole table: the stock
-- ageing page took 1.6 seconds on a database that size. The index turns it into
-- a lookup.
CREATE INDEX idx_sale_car ON Sale (CarID);
