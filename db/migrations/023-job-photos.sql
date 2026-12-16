-- 212: a photograph of the fault, taken by the workshop and attached to the job.
-- A picture of a worn pad answers the question a customer asks at the counter,
-- and it is the workshop's own evidence for the work it charged for.
CREATE TABLE JobPhoto (
  JobPhotoID    INTEGER PRIMARY KEY AUTOINCREMENT,
  MaintenanceID INTEGER NOT NULL REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  Url           TEXT    NOT NULL,
  FileName      TEXT    NULL,
  Caption       TEXT    NULL,
  UploadedAt    TEXT    NOT NULL
);

CREATE INDEX idx_jobphoto_job ON JobPhoto (MaintenanceID);
