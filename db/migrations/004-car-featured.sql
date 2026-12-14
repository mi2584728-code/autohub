-- 114: a car the showroom wants to put first.
--
-- The flag is showroom-wide on purpose: a customer browsing the catalogue does
-- not think in branches, so a featured car sits at the top of the whole
-- showroom and of any filtered view it belongs to. Who may set it is the part
-- that follows the branch: an employee only on their own branch's cars.
ALTER TABLE Car ADD COLUMN Featured INTEGER NOT NULL DEFAULT 0;
