-- 120: how far a car has been driven.
--
-- Optional, because a new car has no reading to record and the demo stock
-- predates the field. NULL means "not recorded", not "zero": a filter on
-- mileage leaves those cars out rather than calling them unused.
ALTER TABLE Car ADD COLUMN Mileage INTEGER;
