-- 211: extra work on a job waits for the customer's yes.
--
-- An adjustment is a charge the workshop added after the work started, and the
-- customer is the one who agrees to it. Until they do, it is not part of the
-- total - a sheet that adds a charge nobody agreed to is a sheet to argue with.
-- Everything already recorded counts as agreed, so no total moves here.
ALTER TABLE JobAdjustment ADD COLUMN ApprovedAt TEXT NULL;

UPDATE JobAdjustment SET ApprovedAt = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE ApprovedAt IS NULL;
