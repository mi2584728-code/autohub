-- 219: a service interval per model. An empty table means every model takes the
-- workshop's default, which is what the app did before this existed.
CREATE TABLE ModelSchedule (
  ModelScheduleID INTEGER PRIMARY KEY AUTOINCREMENT,
  Brand           TEXT    NOT NULL,
  Model           TEXT    NOT NULL,
  IntervalKm      INTEGER NOT NULL,
  IntervalMonths  INTEGER NOT NULL,
  UNIQUE (Brand, Model)
);
