-- 456: where a branch is, so the console can show them on a map.
--
-- Latitude and longitude rather than a street address alone: an address is for a
-- person reading it, a pair of numbers is for a drawing. They are nullable, so a
-- branch added before anyone knows its position simply has no pin yet.
ALTER TABLE Branch ADD COLUMN Latitude REAL;
ALTER TABLE Branch ADD COLUMN Longitude REAL;
