-- 472-474: what a buyer asks before the price - how safe the car is, what
-- warranty comes with it, and how long delivery takes from the branch it stands
-- in. Blank is a real answer for the first two: the page says the showroom has
-- no record rather than guessing a number.
ALTER TABLE CarSpec ADD COLUMN SafetyRating INTEGER;
ALTER TABLE CarSpec ADD COLUMN WarrantyMonths INTEGER;
ALTER TABLE Branch ADD COLUMN DeliveryDays INTEGER;
