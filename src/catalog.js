'use strict';
/**
 * The showroom catalogue.
 *
 * A car site is only convincing if the shelves are full, so the demo seeds a
 * real spread of what is actually sold in Egypt plus the international brands
 * a customer would ask about: city cars, family sedans, SUVs, pickups, vans,
 * coupés, electric cars, and the premium German and British marques.
 *
 * Each entry is one model with its specification:
 *   [brand, model, body, fuel, transmission, seats, engine cc, power hp, origin, price EGP]
 *
 * seed.js turns every model into one or two physical cars in stock, with a
 * model year, a paint colour and a branch. The specification lives in the
 * CarSpec table (an extra table: the document's Car table keeps exactly the
 * attributes the diagram gives it).
 */

const CATALOG = [
  // ---- city and budget cars ----
  ['Toyota', 'Yaris', 'Hatchback', 'Petrol', 'Automatic', 5, 1500, 110, 'Japan', 950000],
  ['Toyota', 'Vitz', 'Hatchback', 'Petrol', 'Automatic', 5, 1300, 99, 'Japan', 780000],
  ['Hyundai', 'i10', 'Hatchback', 'Petrol', 'Automatic', 4, 1200, 87, 'India', 620000],
  ['Hyundai', 'Grand i10', 'Hatchback', 'Petrol', 'Automatic', 5, 1200, 87, 'India', 690000],
  ['Hyundai', 'i20', 'Hatchback', 'Petrol', 'CVT', 5, 1400, 100, 'India', 850000],
  ['Kia', 'Picanto', 'Hatchback', 'Petrol', 'Automatic', 4, 1200, 84, 'Korea', 610000],
  ['Kia', 'Rio', 'Hatchback', 'Petrol', 'Automatic', 5, 1400, 100, 'Korea', 880000],
  ['Nissan', 'Sunny', 'Sedan', 'Petrol', 'CVT', 5, 1600, 118, 'Egypt', 820000],
  ['Nissan', 'Sentra', 'Sedan', 'Petrol', 'CVT', 5, 1600, 126, 'Mexico', 1120000],
  ['Chevrolet', 'Aveo', 'Sedan', 'Petrol', 'Automatic', 5, 1500, 110, 'Korea', 760000],
  ['Chevrolet', 'Optra', 'Sedan', 'Petrol', 'Automatic', 5, 1500, 110, 'Egypt', 720000],
  ['Renault', 'Logan', 'Sedan', 'Petrol', 'Manual', 5, 1600, 105, 'Morocco', 690000],
  ['Renault', 'Sandero', 'Hatchback', 'Petrol', 'CVT', 5, 1600, 110, 'Morocco', 745000],
  ['Fiat', 'Tipo', 'Sedan', 'Petrol', 'Automatic', 5, 1600, 110, 'Turkey', 700000],
  ['Fiat', 'Panda', 'Hatchback', 'Petrol', 'Manual', 4, 1200, 69, 'Italy', 560000],
  ['Fiat', '500', 'Hatchback', 'Petrol', 'Automatic', 4, 1000, 70, 'Italy', 780000],
  ['Suzuki', 'Swift', 'Hatchback', 'Petrol', 'CVT', 5, 1200, 83, 'India', 720000],
  ['Suzuki', 'Dzire', 'Sedan', 'Petrol', 'Automatic', 5, 1200, 83, 'India', 760000],
  ['Suzuki', 'Baleno', 'Hatchback', 'Petrol', 'CVT', 5, 1200, 90, 'India', 790000],
  ['Suzuki', 'Ciaz', 'Sedan', 'Petrol', 'Automatic', 5, 1500, 105, 'India', 880000],
  ['Skoda', 'Fabia', 'Hatchback', 'Petrol', 'Automatic', 5, 1000, 95, 'Czechia', 830000],
  ['Skoda', 'Scala', 'Hatchback', 'Petrol', 'Automatic', 5, 1000, 115, 'Czechia', 980000],
  ['Peugeot', '301', 'Sedan', 'Petrol', 'Automatic', 5, 1600, 115, 'Spain', 830000],
  ['Citroen', 'C3', 'Hatchback', 'Petrol', 'Automatic', 5, 1200, 82, 'Spain', 760000],
  ['Citroen', 'C-Elysee', 'Sedan', 'Petrol', 'Automatic', 5, 1600, 115, 'Spain', 800000],
  ['Opel', 'Corsa', 'Hatchback', 'Petrol', 'Automatic', 5, 1200, 100, 'Germany', 990000],
  ['MG', '5', 'Sedan', 'Petrol', 'CVT', 5, 1500, 112, 'China', 890000],
  ['MG', '6', 'Sedan', 'Petrol', 'CVT', 5, 1500, 112, 'China', 940000],
  ['MG', 'GT', 'Sedan', 'Petrol', 'DCT', 5, 1500, 173, 'China', 1250000],
  ['Geely', 'Emgrand', 'Sedan', 'Petrol', 'CVT', 5, 1500, 102, 'China', 720000],
  ['Changan', 'Alsvin', 'Sedan', 'Petrol', 'DCT', 5, 1500, 107, 'China', 690000],
  ['Changan', 'Eado', 'Sedan', 'Petrol', 'Automatic', 5, 1600, 125, 'China', 880000],
  ['BYD', 'F3', 'Sedan', 'Petrol', 'Manual', 5, 1500, 107, 'China', 620000],
  ['BYD', 'Qin Plus', 'Sedan', 'Hybrid', 'CVT', 5, 1500, 110, 'China', 1150000],
  ['Chery', 'Arrizo 5', 'Sedan', 'Petrol', 'CVT', 5, 1500, 116, 'China', 780000],
  ['Chery', 'Arrizo 6', 'Sedan', 'Petrol', 'CVT', 5, 1500, 147, 'China', 960000],
  ['JAC', 'J4', 'Sedan', 'Petrol', 'CVT', 5, 1500, 113, 'China', 700000],
  ['Brilliance', 'V3', 'Hatchback', 'Petrol', 'Automatic', 5, 1500, 105, 'China', 590000],
  ['BAIC', 'U5 Plus', 'Sedan', 'Petrol', 'CVT', 5, 1500, 113, 'China', 720000],
  ['Dongfeng', 'H30 Cross', 'Hatchback', 'Petrol', 'Automatic', 5, 1600, 110, 'China', 640000],

  // ---- family sedans and mid-size ----
  ['Toyota', 'Corolla', 'Sedan', 'Petrol', 'CVT', 5, 1600, 122, 'Japan', 1350000],
  ['Toyota', 'Camry', 'Sedan', 'Hybrid', 'CVT', 5, 2500, 218, 'Japan', 2650000],
  ['Hyundai', 'Elantra', 'Sedan', 'Petrol', 'CVT', 5, 1600, 128, 'Korea', 1290000],
  ['Hyundai', 'Accent', 'Sedan', 'Petrol', 'CVT', 5, 1400, 100, 'India', 830000],
  ['Kia', 'Cerato', 'Sedan', 'Petrol', 'CVT', 5, 1600, 128, 'Korea', 1150000],
  ['Kia', 'K5', 'Sedan', 'Petrol', 'Automatic', 5, 2000, 152, 'Korea', 2350000],
  ['Honda', 'City', 'Sedan', 'Petrol', 'CVT', 5, 1500, 121, 'Thailand', 1180000],
  ['Honda', 'Civic', 'Sedan', 'Petrol', 'CVT', 5, 1500, 182, 'Japan', 1950000],
  ['Honda', 'Accord', 'Sedan', 'Hybrid', 'CVT', 5, 2000, 204, 'Japan', 3100000],
  ['Mazda', 'Mazda 2', 'Hatchback', 'Petrol', 'Automatic', 5, 1500, 110, 'Japan', 880000],
  ['Mazda', 'Mazda 3', 'Sedan', 'Petrol', 'Automatic', 5, 1600, 122, 'Japan', 1420000],
  ['Mitsubishi', 'Attrage', 'Sedan', 'Petrol', 'CVT', 5, 1200, 80, 'Thailand', 690000],
  ['Mitsubishi', 'Lancer', 'Sedan', 'Petrol', 'CVT', 5, 1600, 117, 'Japan', 980000],
  ['Nissan', 'Altima', 'Sedan', 'Petrol', 'CVT', 5, 2500, 188, 'USA', 2450000],
  ['Skoda', 'Octavia', 'Sedan', 'Petrol', 'DCT', 5, 1400, 150, 'Czechia', 1550000],
  ['Skoda', 'Superb', 'Sedan', 'Petrol', 'DCT', 5, 2000, 190, 'Czechia', 2450000],
  ['Volkswagen', 'Golf', 'Hatchback', 'Petrol', 'DCT', 5, 1400, 150, 'Germany', 1750000],
  ['Volkswagen', 'Passat', 'Sedan', 'Petrol', 'DCT', 5, 2000, 190, 'Germany', 2650000],
  ['Volkswagen', 'Polo', 'Hatchback', 'Petrol', 'Automatic', 5, 1600, 110, 'Germany', 1250000],
  ['Seat', 'Ibiza', 'Hatchback', 'Petrol', 'DCT', 5, 1000, 110, 'Spain', 1150000],
  ['Seat', 'Leon', 'Hatchback', 'Petrol', 'DCT', 5, 1400, 150, 'Spain', 1650000],
  ['Renault', 'Megane', 'Hatchback', 'Petrol', 'DCT', 5, 1300, 115, 'Turkey', 1190000],
  ['Peugeot', '208', 'Hatchback', 'Petrol', 'Automatic', 5, 1200, 100, 'France', 1150000],
  ['Peugeot', '408', 'Sedan', 'Petrol', 'Automatic', 5, 1600, 180, 'France', 1980000],
  ['Opel', 'Astra', 'Hatchback', 'Petrol', 'Automatic', 5, 1200, 130, 'Germany', 1580000],
  ['Subaru', 'Impreza', 'Sedan', 'Petrol', 'CVT', 5, 1600, 114, 'Japan', 1750000],
  ['Ford', 'Fiesta', 'Hatchback', 'Petrol', 'Automatic', 5, 1500, 120, 'Germany', 980000],
  ['Ford', 'Focus', 'Hatchback', 'Petrol', 'Automatic', 5, 1500, 150, 'Germany', 1420000],
  ['Ford', 'Taurus', 'Sedan', 'Petrol', 'Automatic', 5, 2000, 240, 'USA', 2250000],
  ['Chevrolet', 'Malibu', 'Sedan', 'Petrol', 'Automatic', 5, 2000, 250, 'USA', 2350000],
  ['Alfa Romeo', 'Giulia', 'Sedan', 'Petrol', 'Automatic', 5, 2000, 280, 'Italy', 4650000],

  // ---- SUVs and crossovers ----
  ['Toyota', 'RAV4', 'SUV', 'Hybrid', 'CVT', 5, 2500, 219, 'Japan', 2950000],
  ['Toyota', 'Fortuner', 'SUV', 'Diesel', 'Automatic', 7, 2800, 204, 'Thailand', 3350000],
  ['Toyota', 'Land Cruiser', 'SUV', 'Petrol', 'Automatic', 7, 4000, 271, 'Japan', 6900000],
  ['Toyota', 'C-HR', 'SUV', 'Hybrid', 'CVT', 5, 1800, 122, 'Japan', 2150000],
  ['Toyota', 'Rush', 'SUV', 'Petrol', 'Automatic', 7, 1500, 104, 'Indonesia', 1250000],
  ['Hyundai', 'Tucson', 'SUV', 'Petrol', 'Automatic', 5, 1600, 180, 'Korea', 1950000],
  ['Hyundai', 'Creta', 'SUV', 'Petrol', 'CVT', 5, 1500, 115, 'India', 1250000],
  ['Hyundai', 'Santa Fe', 'SUV', 'Petrol', 'Automatic', 7, 2500, 180, 'Korea', 3250000],
  ['Hyundai', 'Kona', 'SUV', 'Petrol', 'DCT', 5, 1600, 198, 'Korea', 1750000],
  ['Hyundai', 'Bayon', 'SUV', 'Petrol', 'DCT', 5, 1000, 100, 'Turkey', 1150000],
  ['Kia', 'Sportage', 'SUV', 'Petrol', 'Automatic', 5, 1600, 180, 'Korea', 2050000],
  ['Kia', 'Seltos', 'SUV', 'Petrol', 'CVT', 5, 1500, 115, 'India', 1450000],
  ['Kia', 'Sonet', 'SUV', 'Petrol', 'CVT', 5, 1500, 115, 'India', 1150000],
  ['Kia', 'Sorento', 'SUV', 'Petrol', 'Automatic', 7, 2500, 191, 'Korea', 3450000],
  ['Kia', 'Carens', 'MPV', 'Petrol', 'CVT', 7, 1500, 115, 'India', 1250000],
  ['Nissan', 'X-Trail', 'SUV', 'Petrol', 'CVT', 7, 2500, 181, 'Japan', 2350000],
  ['Nissan', 'Qashqai', 'SUV', 'Petrol', 'CVT', 5, 1300, 158, 'UK', 2150000],
  ['Nissan', 'Juke', 'SUV', 'Petrol', 'DCT', 5, 1000, 117, 'UK', 1250000],
  ['Nissan', 'Kicks', 'SUV', 'Petrol', 'CVT', 5, 1600, 122, 'Mexico', 1150000],
  ['Nissan', 'Patrol', 'SUV', 'Petrol', 'Automatic', 8, 4000, 275, 'Japan', 7450000],
  ['MG', 'ZS', 'SUV', 'Petrol', 'CVT', 5, 1500, 112, 'China', 1050000],
  ['MG', 'HS', 'SUV', 'Petrol', 'DCT', 5, 1500, 168, 'China', 1450000],
  ['MG', 'RX5', 'SUV', 'Petrol', 'DCT', 5, 1500, 169, 'China', 1350000],
  ['MG', 'ZS EV', 'SUV', 'Electric', 'Automatic', 5, 0, 177, 'China', 1650000],
  ['MG', 'Marvel R', 'SUV', 'Electric', 'Automatic', 5, 0, 288, 'China', 2350000],
  ['MG', 'One', 'SUV', 'Electric', 'Automatic', 5, 0, 245, 'China', 1950000],
  ['MG', 'Whale', 'SUV', 'Electric', 'Automatic', 5, 0, 204, 'China', 1750000],
  ['Chevrolet', 'Captiva', 'SUV', 'Petrol', 'CVT', 7, 1500, 145, 'China', 1290000],
  ['Chevrolet', 'Groove', 'SUV', 'Petrol', 'CVT', 5, 1500, 112, 'China', 985000],
  ['Chevrolet', 'Tracker', 'SUV', 'Petrol', 'Automatic', 5, 1200, 130, 'Brazil', 1350000],
  ['Chevrolet', 'Tahoe', 'SUV', 'Petrol', 'Automatic', 8, 5300, 355, 'USA', 6500000],
  ['Renault', 'Duster', 'SUV', 'Petrol', 'CVT', 5, 1600, 115, 'Romania', 1250000],
  ['Renault', 'Koleos', 'SUV', 'Petrol', 'CVT', 5, 2500, 170, 'Korea', 1980000],
  ['Renault', 'Arkana', 'SUV', 'Petrol', 'CVT', 5, 1300, 150, 'Korea', 1750000],
  ['Peugeot', '2008', 'SUV', 'Petrol', 'Automatic', 5, 1200, 130, 'France', 1650000],
  ['Peugeot', '3008', 'SUV', 'Petrol', 'Automatic', 5, 1600, 180, 'France', 2450000],
  ['Peugeot', '5008', 'SUV', 'Petrol', 'Automatic', 7, 1600, 180, 'France', 2750000],
  ['Citroen', 'C4', 'SUV', 'Petrol', 'Automatic', 5, 1200, 130, 'France', 1450000],
  ['Citroen', 'C5 Aircross', 'SUV', 'Petrol', 'Automatic', 5, 1600, 180, 'France', 2150000],
  ['Opel', 'Mokka', 'SUV', 'Petrol', 'Automatic', 5, 1200, 130, 'Germany', 1650000],
  ['Opel', 'Crossland', 'SUV', 'Petrol', 'Automatic', 5, 1200, 130, 'Germany', 1550000],
  ['Opel', 'Grandland', 'SUV', 'Petrol', 'Automatic', 5, 1600, 180, 'Germany', 2150000],
  ['Skoda', 'Kodiaq', 'SUV', 'Petrol', 'DCT', 7, 2000, 190, 'Czechia', 2850000],
  ['Skoda', 'Karoq', 'SUV', 'Petrol', 'DCT', 5, 1400, 150, 'Czechia', 2150000],
  ['Skoda', 'Kushaq', 'SUV', 'Petrol', 'DCT', 5, 1000, 115, 'India', 1450000],
  ['Volkswagen', 'Tiguan', 'SUV', 'Petrol', 'DCT', 5, 1400, 150, 'Germany', 2450000],
  ['Volkswagen', 'T-Roc', 'SUV', 'Petrol', 'DCT', 5, 1400, 150, 'Germany', 2150000],
  ['Volkswagen', 'Touareg', 'SUV', 'Petrol', 'Automatic', 5, 3000, 340, 'Germany', 5450000],
  ['Volkswagen', 'ID.4', 'SUV', 'Electric', 'Automatic', 5, 0, 204, 'Germany', 3250000],
  ['Seat', 'Arona', 'SUV', 'Petrol', 'DCT', 5, 1000, 110, 'Spain', 1450000],
  ['Seat', 'Ateca', 'SUV', 'Petrol', 'DCT', 5, 1400, 150, 'Spain', 1950000],
  ['Seat', 'Tarraco', 'SUV', 'Petrol', 'DCT', 7, 1400, 150, 'Spain', 2450000],
  ['Cupra', 'Formentor', 'SUV', 'Petrol', 'DCT', 5, 1500, 150, 'Spain', 2350000],
  ['Cupra', 'Born', 'Hatchback', 'Electric', 'Automatic', 5, 0, 231, 'Germany', 2450000],
  ['Suzuki', 'Vitara', 'SUV', 'Petrol', 'Automatic', 5, 1600, 117, 'Hungary', 1250000],
  ['Suzuki', 'Jimny', 'SUV', 'Petrol', 'Automatic', 4, 1500, 102, 'Japan', 1450000],
  ['Suzuki', 'Ertiga', 'MPV', 'Petrol', 'Automatic', 7, 1500, 105, 'India', 950000],
  ['Mitsubishi', 'Eclipse Cross', 'SUV', 'Petrol', 'CVT', 5, 1500, 152, 'Japan', 1750000],
  ['Mitsubishi', 'Outlander', 'SUV', 'Petrol', 'CVT', 7, 2400, 168, 'Japan', 2250000],
  ['Mitsubishi', 'Pajero', 'SUV', 'Diesel', 'Automatic', 7, 3200, 190, 'Japan', 3450000],
  ['Mitsubishi', 'Xpander', 'MPV', 'Petrol', 'CVT', 7, 1500, 105, 'Indonesia', 1150000],
  ['Honda', 'CR-V', 'SUV', 'Petrol', 'CVT', 5, 1500, 193, 'Japan', 2650000],
  ['Honda', 'HR-V', 'SUV', 'Petrol', 'CVT', 5, 1500, 121, 'Japan', 1950000],
  ['Mazda', 'CX-3', 'SUV', 'Petrol', 'Automatic', 5, 2000, 150, 'Japan', 1450000],
  ['Mazda', 'CX-5', 'SUV', 'Petrol', 'Automatic', 5, 2000, 165, 'Japan', 2250000],
  ['Mazda', 'CX-30', 'SUV', 'Petrol', 'Automatic', 5, 2000, 165, 'Japan', 1950000],
  ['Subaru', 'XV', 'SUV', 'Petrol', 'CVT', 5, 2000, 156, 'Japan', 1850000],
  ['Subaru', 'Forester', 'SUV', 'Petrol', 'CVT', 5, 2500, 182, 'Japan', 2250000],
  ['Subaru', 'Outback', 'Wagon', 'Petrol', 'CVT', 5, 2500, 169, 'Japan', 2350000],
  ['Ford', 'Kuga', 'SUV', 'Petrol', 'Automatic', 5, 1500, 150, 'Germany', 2150000],
  ['Ford', 'Edge', 'SUV', 'Petrol', 'Automatic', 5, 2000, 250, 'Canada', 2850000],
  ['Ford', 'Explorer', 'SUV', 'Petrol', 'Automatic', 7, 2300, 300, 'USA', 4250000],
  ['Jeep', 'Renegade', 'SUV', 'Petrol', 'DCT', 5, 1300, 150, 'Italy', 1750000],
  ['Jeep', 'Compass', 'SUV', 'Petrol', 'Automatic', 5, 1400, 130, 'India', 2150000],
  ['Jeep', 'Cherokee', 'SUV', 'Petrol', 'Automatic', 5, 2000, 270, 'USA', 3450000],
  ['Jeep', 'Grand Cherokee', 'SUV', 'Petrol', 'Automatic', 5, 3600, 293, 'USA', 5250000],
  ['Jeep', 'Wrangler', 'SUV', 'Petrol', 'Automatic', 5, 2000, 272, 'USA', 4650000],
  ['Dodge', 'Durango', 'SUV', 'Petrol', 'Automatic', 7, 3600, 295, 'USA', 4350000],
  ['Chery', 'Tiggo 3', 'SUV', 'Petrol', 'CVT', 5, 1500, 108, 'China', 850000],
  ['Chery', 'Tiggo 4', 'SUV', 'Petrol', 'CVT', 5, 1500, 116, 'China', 950000],
  ['Chery', 'Tiggo 7', 'SUV', 'Petrol', 'DCT', 5, 1500, 147, 'China', 1320000],
  ['Chery', 'Tiggo 8', 'SUV', 'Petrol', 'DCT', 7, 1600, 197, 'China', 1750000],
  ['Chery', 'Tiggo 8 Pro', 'SUV', 'Petrol', 'DCT', 7, 1600, 197, 'China', 1980000],
  ['BYD', 'Song Plus', 'SUV', 'Hybrid', 'CVT', 5, 1500, 235, 'China', 2250000],
  ['BYD', 'Tang', 'SUV', 'Electric', 'Automatic', 7, 0, 380, 'China', 3250000],
  ['BYD', 'Seal', 'Sedan', 'Electric', 'Automatic', 5, 0, 313, 'China', 2850000],
  ['BYD', 'Dolphin', 'Hatchback', 'Electric', 'Automatic', 5, 0, 95, 'China', 1150000],
  ['BYD', 'Atto 3', 'SUV', 'Electric', 'Automatic', 5, 0, 204, 'China', 1950000],
  ['BYD', 'Han', 'Sedan', 'Electric', 'Automatic', 5, 0, 245, 'China', 2950000],
  ['Geely', 'Coolray', 'SUV', 'Petrol', 'DCT', 5, 1500, 177, 'China', 1250000],
  ['Geely', 'Tugella', 'SUV', 'Petrol', 'Automatic', 5, 2000, 238, 'China', 1850000],
  ['Geely', 'Okavango', 'SUV', 'Petrol', 'DCT', 7, 1800, 184, 'China', 1650000],
  ['Geely', 'Starray', 'SUV', 'Petrol', 'DCT', 5, 1500, 181, 'China', 1450000],
  ['Geely', 'Geometry C', 'SUV', 'Electric', 'Automatic', 5, 0, 204, 'China', 1750000],
  ['Changan', 'CS35 Plus', 'SUV', 'Petrol', 'DCT', 5, 1400, 158, 'China', 1050000],
  ['Changan', 'CS55 Plus', 'SUV', 'Petrol', 'DCT', 5, 1500, 188, 'China', 1250000],
  ['Changan', 'CS75 Plus', 'SUV', 'Petrol', 'Automatic', 5, 1500, 178, 'China', 1450000],
  ['Changan', 'UNI-K', 'SUV', 'Petrol', 'Automatic', 5, 2000, 233, 'China', 1750000],
  ['Haval', 'Jolion', 'SUV', 'Petrol', 'DCT', 5, 1500, 143, 'China', 1150000],
  ['Haval', 'H6', 'SUV', 'Petrol', 'DCT', 5, 1500, 150, 'China', 1350000],
  ['Haval', 'Dargo', 'SUV', 'Petrol', 'DCT', 5, 2000, 211, 'China', 1650000],
  ['Haval', 'H9', 'SUV', 'Petrol', 'Automatic', 7, 2000, 245, 'China', 2350000],
  ['Jetour', 'X70', 'SUV', 'Petrol', 'DCT', 7, 1500, 147, 'China', 1250000],
  ['Jetour', 'X90', 'SUV', 'Petrol', 'DCT', 7, 1600, 197, 'China', 1550000],
  ['Jetour', 'Dashing', 'SUV', 'Petrol', 'DCT', 5, 1500, 156, 'China', 1350000],
  ['Exeed', 'TXL', 'SUV', 'Petrol', 'DCT', 5, 1600, 197, 'China', 1650000],
  ['Exeed', 'VX', 'SUV', 'Petrol', 'Automatic', 7, 2000, 261, 'China', 2350000],
  ['Exeed', 'RX', 'SUV', 'Petrol', 'DCT', 5, 1600, 197, 'China', 1550000],
  ['Soueast', 'DX3', 'SUV', 'Petrol', 'CVT', 5, 1500, 120, 'China', 850000],
  ['Soueast', 'DX5', 'SUV', 'Petrol', 'CVT', 5, 1500, 120, 'China', 950000],
  ['Soueast', 'DX7', 'SUV', 'Petrol', 'DCT', 5, 1500, 170, 'China', 1150000],
  ['Soueast', 'S07', 'SUV', 'Petrol', 'DCT', 5, 1500, 177, 'China', 1050000],
  ['BAIC', 'X35', 'SUV', 'Petrol', 'CVT', 5, 1500, 113, 'China', 850000],
  ['BAIC', 'X55', 'SUV', 'Petrol', 'CVT', 5, 1500, 150, 'China', 1050000],
  ['BAIC', 'BJ40', 'SUV', 'Petrol', 'Automatic', 5, 2000, 218, 'China', 2250000],
  ['Dongfeng', 'AX7', 'SUV', 'Petrol', 'Automatic', 5, 1600, 165, 'China', 1150000],
  ['JAC', 'S3', 'SUV', 'Petrol', 'CVT', 5, 1500, 113, 'China', 780000],
  ['JAC', 'S7', 'SUV', 'Petrol', 'DCT', 5, 1500, 174, 'China', 1150000],
  ['Omoda', 'C5', 'SUV', 'Petrol', 'CVT', 5, 1500, 147, 'China', 1250000],
  ['Omoda', 'C7', 'SUV', 'Petrol', 'DCT', 5, 1600, 197, 'China', 1650000],
  ['Jaecoo', 'J7', 'SUV', 'Petrol', 'DCT', 5, 1600, 197, 'China', 1750000],
  ['Jaecoo', 'J8', 'SUV', 'Petrol', 'DCT', 7, 2000, 249, 'China', 2250000],
  ['KGM', 'Tivoli', 'SUV', 'Petrol', 'Automatic', 5, 1600, 128, 'Korea', 1150000],
  ['KGM', 'Korando', 'SUV', 'Petrol', 'Automatic', 5, 1500, 163, 'Korea', 1350000],
  ['KGM', 'Rexton', 'SUV', 'Diesel', 'Automatic', 7, 2200, 202, 'Korea', 2250000],
  ['KGM', 'Torres', 'SUV', 'Petrol', 'Automatic', 5, 1500, 163, 'Korea', 1550000],
  ['Xpeng', 'G6', 'SUV', 'Electric', 'Automatic', 5, 0, 296, 'China', 2450000],
  ['Tesla', 'Model Y', 'SUV', 'Electric', 'Automatic', 5, 0, 299, 'USA', 3250000],
  ['Tesla', 'Model X', 'SUV', 'Electric', 'Automatic', 7, 0, 670, 'USA', 5450000],

  // ---- pickups and vans ----
  ['Toyota', 'Hilux', 'Pickup', 'Diesel', 'Automatic', 5, 2400, 150, 'Thailand', 2150000],
  ['Nissan', 'Navara', 'Pickup', 'Diesel', 'Automatic', 5, 2500, 190, 'Thailand', 1950000],
  ['Ford', 'Ranger', 'Pickup', 'Diesel', 'Automatic', 5, 2000, 210, 'Thailand', 2450000],
  ['Ford', 'F-150', 'Pickup', 'Petrol', 'Automatic', 5, 3500, 400, 'USA', 4850000],
  ['Chevrolet', 'Silverado', 'Pickup', 'Petrol', 'Automatic', 5, 5300, 355, 'USA', 4650000],
  ['Isuzu', 'D-Max', 'Pickup', 'Diesel', 'Automatic', 5, 1900, 150, 'Thailand', 1650000],
  ['Isuzu', 'MU-X', 'SUV', 'Diesel', 'Automatic', 7, 1900, 150, 'Thailand', 1950000],
  ['Great Wall', 'Poer', 'Pickup', 'Diesel', 'Automatic', 5, 2000, 163, 'China', 1450000],
  ['Great Wall', 'Wingle 7', 'Pickup', 'Diesel', 'Manual', 5, 2000, 143, 'China', 1150000],
  ['JAC', 'T6', 'Pickup', 'Diesel', 'Manual', 5, 2500, 150, 'China', 1050000],
  ['Peugeot', 'Landtrek', 'Pickup', 'Diesel', 'Automatic', 5, 1900, 150, 'China', 1550000],
  ['Dongfeng', 'Rich 6', 'Pickup', 'Diesel', 'Automatic', 5, 2500, 163, 'China', 1250000],
  ['Changan', 'Hunter', 'Pickup', 'Diesel', 'Automatic', 5, 1900, 150, 'China', 1150000],
  ['Fiat', 'Doblo', 'MPV', 'Diesel', 'Manual', 7, 1600, 120, 'Turkey', 950000],
  ['Citroen', 'Berlingo', 'MPV', 'Diesel', 'Manual', 7, 1500, 130, 'Spain', 1050000],
  ['Volkswagen', 'Caddy', 'MPV', 'Diesel', 'DCT', 7, 2000, 122, 'Germany', 1650000],
  ['Renault', 'Express', 'MPV', 'Diesel', 'Manual', 7, 1500, 95, 'Morocco', 850000],
  ['Toyota', 'HiAce', 'Van', 'Diesel', 'Manual', 12, 2500, 136, 'Japan', 2250000],

  // ---- coupés and performance ----
  ['Ford', 'Mustang', 'Coupe', 'Petrol', 'Automatic', 4, 5000, 450, 'USA', 5250000],
  ['Dodge', 'Challenger', 'Coupe', 'Petrol', 'Automatic', 4, 5700, 485, 'Canada', 4650000],
  ['Dodge', 'Charger', 'Sedan', 'Petrol', 'Automatic', 5, 3600, 292, 'Canada', 3950000],
  ['Mazda', 'MX-5', 'Coupe', 'Petrol', 'Automatic', 2, 2000, 181, 'Japan', 2450000],
  ['BMW', 'M4', 'Coupe', 'Petrol', 'Automatic', 4, 3000, 510, 'Germany', 7850000],
  ['Porsche', '911', 'Coupe', 'Petrol', 'DCT', 4, 3000, 385, 'Germany', 9850000],
  ['Porsche', 'Taycan', 'Sedan', 'Electric', 'Automatic', 4, 0, 402, 'Germany', 8450000],
  ['Porsche', 'Cayenne', 'SUV', 'Petrol', 'Automatic', 5, 3000, 340, 'Germany', 7450000],
  ['Porsche', 'Macan', 'SUV', 'Petrol', 'DCT', 5, 2000, 265, 'Germany', 5250000],
  ['Porsche', 'Panamera', 'Sedan', 'Petrol', 'DCT', 4, 2900, 330, 'Germany', 8950000],
  ['Audi', 'A3', 'Sedan', 'Petrol', 'DCT', 5, 1400, 150, 'Germany', 2850000],
  ['Audi', 'A4', 'Sedan', 'Petrol', 'DCT', 5, 2000, 204, 'Germany', 3850000],
  ['Audi', 'A6', 'Sedan', 'Petrol', 'DCT', 5, 2000, 245, 'Germany', 5250000],
  ['Audi', 'Q3', 'SUV', 'Petrol', 'DCT', 5, 1400, 150, 'Germany', 3250000],
  ['Audi', 'Q5', 'SUV', 'Petrol', 'DCT', 5, 2000, 204, 'Germany', 4450000],
  ['Audi', 'Q7', 'SUV', 'Petrol', 'Automatic', 7, 3000, 340, 'Germany', 6850000],
  ['Audi', 'Q8', 'SUV', 'Petrol', 'Automatic', 5, 3000, 340, 'Germany', 7450000],
  ['Audi', 'e-tron', 'SUV', 'Electric', 'Automatic', 5, 0, 408, 'Germany', 6250000],
  ['BMW', '320i', 'Sedan', 'Petrol', 'Automatic', 5, 2000, 184, 'Germany', 3450000],
  ['BMW', '520i', 'Sedan', 'Petrol', 'Automatic', 5, 2000, 208, 'Germany', 4450000],
  ['BMW', '730Li', 'Sedan', 'Petrol', 'Automatic', 5, 3000, 286, 'Germany', 7450000],
  ['BMW', 'X1', 'SUV', 'Petrol', 'DCT', 5, 1500, 136, 'Germany', 2950000],
  ['BMW', 'X3', 'SUV', 'Petrol', 'Automatic', 5, 2000, 245, 'Germany', 4650000],
  ['BMW', 'X5', 'SUV', 'Petrol', 'Automatic', 5, 3000, 340, 'Germany', 6250000],
  ['BMW', 'X7', 'SUV', 'Petrol', 'Automatic', 7, 3000, 340, 'Germany', 7450000],
  ['BMW', 'i4', 'Sedan', 'Electric', 'Automatic', 5, 0, 340, 'Germany', 4850000],
  ['Mercedes-Benz', 'A200', 'Hatchback', 'Petrol', 'DCT', 5, 1300, 163, 'Germany', 2950000],
  ['Mercedes-Benz', 'C180', 'Sedan', 'Petrol', 'Automatic', 5, 1500, 170, 'Germany', 3850000],
  ['Mercedes-Benz', 'C200', 'Sedan', 'Petrol', 'Automatic', 5, 2000, 204, 'Germany', 4250000],
  ['Mercedes-Benz', 'E200', 'Sedan', 'Petrol', 'Automatic', 5, 2000, 204, 'Germany', 5250000],
  ['Mercedes-Benz', 'S500', 'Sedan', 'Petrol', 'Automatic', 5, 3000, 435, 'Germany', 9450000],
  ['Mercedes-Benz', 'GLA 250', 'SUV', 'Petrol', 'DCT', 5, 2000, 224, 'Germany', 4250000],
  ['Mercedes-Benz', 'GLC 300', 'SUV', 'Petrol', 'Automatic', 5, 2000, 258, 'Germany', 5250000],
  ['Mercedes-Benz', 'GLE 450', 'SUV', 'Petrol', 'Automatic', 5, 3000, 381, 'Germany', 7250000],
  ['Mercedes-Benz', 'GLS 600', 'SUV', 'Petrol', 'Automatic', 7, 4000, 557, 'Germany', 9250000],
  ['Mercedes-Benz', 'EQE', 'Sedan', 'Electric', 'Automatic', 5, 0, 292, 'Germany', 6250000],
  ['Volvo', 'XC40', 'SUV', 'Petrol', 'DCT', 5, 2000, 197, 'Sweden', 3250000],
  ['Volvo', 'XC60', 'SUV', 'Petrol', 'Automatic', 5, 2000, 250, 'Sweden', 4250000],
  ['Volvo', 'XC90', 'SUV', 'Petrol', 'Automatic', 7, 2000, 300, 'Sweden', 6250000],
  ['Volvo', 'S60', 'Sedan', 'Petrol', 'Automatic', 5, 2000, 250, 'Sweden', 3850000],
  ['Volvo', 'S90', 'Sedan', 'Petrol', 'Automatic', 5, 2000, 250, 'Sweden', 4850000],
  ['Land Rover', 'Defender', 'SUV', 'Petrol', 'Automatic', 5, 3000, 400, 'UK', 7850000],
  ['Land Rover', 'Discovery', 'SUV', 'Petrol', 'Automatic', 7, 3000, 360, 'UK', 7250000],
  ['Land Rover', 'Range Rover Evoque', 'SUV', 'Petrol', 'Automatic', 5, 2000, 249, 'UK', 5250000],
  ['Land Rover', 'Range Rover Velar', 'SUV', 'Petrol', 'Automatic', 5, 2000, 300, 'UK', 6250000],
  ['Land Rover', 'Range Rover Sport', 'SUV', 'Petrol', 'Automatic', 5, 3000, 400, 'UK', 8450000],
  ['Land Rover', 'Range Rover', 'SUV', 'Petrol', 'Automatic', 5, 4400, 530, 'UK', 12450000],
  ['Jaguar', 'XE', 'Sedan', 'Petrol', 'Automatic', 5, 2000, 250, 'UK', 4250000],
  ['Jaguar', 'XF', 'Sedan', 'Petrol', 'Automatic', 5, 2000, 250, 'UK', 5250000],
  ['Jaguar', 'F-Pace', 'SUV', 'Petrol', 'Automatic', 5, 2000, 250, 'UK', 5850000],
  ['Jaguar', 'E-Pace', 'SUV', 'Petrol', 'Automatic', 5, 2000, 249, 'UK', 4650000],
  ['Jaguar', 'I-Pace', 'SUV', 'Electric', 'Automatic', 5, 0, 400, 'UK', 6250000],
  ['Lexus', 'IS', 'Sedan', 'Petrol', 'Automatic', 5, 2500, 204, 'Japan', 3850000],
  ['Lexus', 'ES', 'Sedan', 'Hybrid', 'CVT', 5, 2500, 218, 'Japan', 4250000],
  ['Lexus', 'RX', 'SUV', 'Hybrid', 'CVT', 5, 3500, 313, 'Japan', 6250000],
  ['Lexus', 'NX', 'SUV', 'Hybrid', 'CVT', 5, 2500, 243, 'Japan', 5250000],
  ['Lexus', 'LX', 'SUV', 'Petrol', 'Automatic', 7, 3500, 415, 'Japan', 11450000],
  ['Lexus', 'LS', 'Sedan', 'Hybrid', 'CVT', 5, 3500, 359, 'Japan', 9450000],
  ['Infiniti', 'Q50', 'Sedan', 'Petrol', 'Automatic', 5, 3000, 300, 'Japan', 4250000],
  ['Infiniti', 'QX50', 'SUV', 'Petrol', 'CVT', 5, 2000, 268, 'Japan', 4650000],
  ['Infiniti', 'QX60', 'SUV', 'Petrol', 'Automatic', 7, 3500, 295, 'Japan', 5450000],
  ['Mini', 'Cooper', 'Hatchback', 'Petrol', 'DCT', 4, 1500, 136, 'UK', 2250000],
  ['Mini', 'Countryman', 'SUV', 'Petrol', 'DCT', 5, 1500, 136, 'UK', 2850000],
  ['Mini', 'Clubman', 'Wagon', 'Petrol', 'DCT', 5, 2000, 192, 'UK', 2650000],
  ['Smart', '#1', 'SUV', 'Electric', 'Automatic', 5, 0, 272, 'China', 2250000],
  ['Smart', '#3', 'Coupe', 'Electric', 'Automatic', 5, 0, 272, 'China', 2450000],
  ['Maserati', 'Ghibli', 'Sedan', 'Petrol', 'Automatic', 5, 3000, 350, 'Italy', 8450000],
  ['Maserati', 'Levante', 'SUV', 'Petrol', 'Automatic', 5, 3000, 350, 'Italy', 9450000],
  ['Maserati', 'Grecale', 'SUV', 'Petrol', 'Automatic', 5, 2000, 300, 'Italy', 7450000],
  ['Bentley', 'Continental GT', 'Coupe', 'Petrol', 'DCT', 4, 4000, 550, 'UK', 14450000],
  ['Bentley', 'Bentayga', 'SUV', 'Petrol', 'Automatic', 5, 4000, 550, 'UK', 15450000],
  ['Bentley', 'Flying Spur', 'Sedan', 'Petrol', 'DCT', 5, 4000, 550, 'UK', 16450000],
  ['Tesla', 'Model 3', 'Sedan', 'Electric', 'Automatic', 5, 0, 283, 'USA', 2450000],
  ['Tesla', 'Model S', 'Sedan', 'Electric', 'Automatic', 5, 0, 670, 'USA', 4450000],
  ['Alfa Romeo', 'Stelvio', 'SUV', 'Petrol', 'Automatic', 5, 2000, 280, 'Italy', 4850000],
  ['Alfa Romeo', 'Tonale', 'SUV', 'Hybrid', 'Automatic', 5, 1500, 160, 'Italy', 3850000],
];

/** The paint colours a showroom stocks, in the order the generator cycles them. */
const PAINT = ['Pearl White', 'Silver', 'Grey', 'Black', 'Blue', 'Red', 'White', 'Bronze', 'Green', 'Beige'];

/**
 * The whole catalogue: the models listed above plus everything in
 * src/catalog-more.js, with duplicates removed (a model that appears in both
 * files is kept once, from the list above, which carries the hand-checked
 * price).
 */
const { MORE_CATALOG } = require('./catalog-more');
const { PREMIUM, PREMIUM_BY_KEY } = require('./premium');

const FULL_CATALOG = (() => {
  const seen = new Set(CATALOG.map((row) => `${row[0]}|${row[1]}`.toLowerCase()));
  const rows = CATALOG.slice();
  for (const row of MORE_CATALOG) {
    const key = `${row[0]}|${row[1]}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(row);
  }
  // The premium shelves go on the end, so every model above keeps its place and
  // an existing car keeps its year, colour, branch and stock number. A premium
  // row for a model already listed does not add a second one: it replaces that
  // model's generated specification in expandCatalog below.
  for (const row of PREMIUM) {
    const key = `${row[0]}|${row[1]}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(row);
  }
  return rows;
})();

/**
 * Turn the catalogue into physical cars in stock.
 *
 * Every model gets four cars in four different colours at four different
 * branches; every third model gets a fifth. That is what a multi-branch
 * showroom looks like on the system: thousands of units, the same model
 * available in more than one place, and a used-to-new spread of model years.
 *
 * The arithmetic is deterministic: the same install always produces the same
 * stock, so screenshots and the walkthrough stay reproducible.
 */
/**
 * The six cars that greet a visitor. The catalogue opens on the newest arrival,
 * and a showroom's newest arrivals are six different cars, not the same model
 * four times over: two German saloons, a German SUV, a Porsche, and the two
 * exotics that make the front page worth a second look. Prices are what these
 * cars actually cost in Egypt.
 */
const FEATURED = [
  ['Ferrari', 'Roma', 'Coupe', 'Petrol', 'DCT', 4, 3855, 620, 'Italy', 17800000, 'Rosso Corsa'],
  ['Lamborghini', 'Urus', 'SUV', 'Petrol', 'Automatic', 5, 3996, 650, 'Italy', 19500000, 'Nero Noctis'],
  ['Porsche', 'Macan', 'SUV', 'Petrol', 'DCT', 5, 1984, 265, 'Germany', 5900000, 'Carrara White'],
  ['Audi', 'Q5', 'SUV', 'Petrol', 'DCT', 5, 1984, 265, 'Germany', 4300000, 'Navarra Blue'],
  ['BMW', '520i', 'Sedan', 'Petrol', 'Automatic', 5, 1998, 208, 'Germany', 4650000, 'Alpine White'],
  ['Mercedes-Benz', 'GLC 300', 'SUV', 'Petrol', 'Automatic', 5, 1999, 258, 'Germany', 4850000, 'Obsidian Black'],
];

function expandCatalog({ branches = 5 } = {}) {
  // One entry per model, holding the physical units of that model. The units are
  // then dealt out model by model, so two identical cars never end up next to
  // each other in the grid.
  const groups = [];
  FULL_CATALOG.forEach((entry, index) => {
    // A premium model carries the specification and price the maker publishes;
    // every other model keeps the value the generator derived for it.
    const [, , body, fuel, transmission, seats, cc, hp, origin, price] =
      PREMIUM_BY_KEY.get(`${entry[0]} ${entry[1]}`) || entry;
    const [brand, model] = entry;
    const units = index % 3 === 0 ? 5 : 4;
    const group = [];
    for (let unit = 0; unit < units; unit += 1) {
      const k = index * 3 + unit;
      group.push({
        brand,
        model,
        year: 2026 - (k % 5),
        color: PAINT[k % PAINT.length],
        price: Math.round((price * (unit ? 0.94 + unit * 0.01 : 1)) / 5000) * 5000,
        branchId: (k % branches) + 1,
        body,
        fuel,
        transmission,
        seats,
        engineCc: cc,
        power: hp,
        origin,
      });
    }
    groups.push(group);
  });

  const cars = [];
  const widest = groups.reduce((most, group) => Math.max(most, group.length), 0);
  for (let round = 0; round < widest; round += 1) {
    for (const group of groups) {
      if (group[round]) cars.push(group[round]);
    }
  }

  // Pushed last, so they are the newest arrivals: the catalogue opens on them.
  FEATURED.forEach(([brand, model, body, fuel, transmission, seats, cc, hp, origin, price, color], i) => {
    cars.push({
      brand,
      model,
      year: 2026,
      color,
      price,
      branchId: (i % branches) + 1,
      body,
      fuel,
      transmission,
      seats,
      engineCc: cc,
      power: hp,
      origin,
    });
  });
  return cars;
}

module.exports = { CATALOG, FULL_CATALOG, PAINT, expandCatalog };
