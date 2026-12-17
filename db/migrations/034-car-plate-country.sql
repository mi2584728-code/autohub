-- 223: which country's shape a car's plate is held to. Egypt by default, because
-- every car on the floor today carries an Egyptian plate; a Gulf-spec car added
-- later can say Saudi Arabia and be checked against that shape instead.
ALTER TABLE Car ADD COLUMN PlateCountry TEXT NOT NULL DEFAULT 'EG';
