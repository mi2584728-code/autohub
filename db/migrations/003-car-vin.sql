-- The vehicle identification number, recorded when the showroom knows it.
--
-- Optional on purpose: the demo stock predates the field, and a car without a
-- VIN is a car we cannot identify, not a car that is invalid. When it is given,
-- the form checks the format before this column ever sees it.
ALTER TABLE Car ADD COLUMN VIN TEXT;
