-- 122: a saved search someone can pass on.
--
-- The token is random and belongs to the search, not to the customer: a link
-- that carried the SearchID would tell whoever opened it how many searches we
-- keep and invite them to try the neighbours. The link carries the filters and
-- nothing about who saved them.
ALTER TABLE SavedSearch ADD COLUMN ShareToken TEXT;
