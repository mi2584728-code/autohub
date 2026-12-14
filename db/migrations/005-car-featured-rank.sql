-- 115: the order the featured cars are shown in.
--
-- A lower number comes first. A featured car with no number is still featured
-- but stands after the numbered ones, in the catalogue's own order, so a
-- manager can pin two or three cars and leave the rest to the sort the visitor
-- picked.
ALTER TABLE Car ADD COLUMN FeaturedRank INTEGER;
