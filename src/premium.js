'use strict';
/**
 * The premium and performance shelves.
 *
 * The catalogue in src/catalog.js and src/catalog-more.js was generated from a
 * brand base price and a body-type default, which is fine for the volume
 * models but wrong for the cars a customer looks up by name: a C-Class does not
 * have a 1.6 engine and a Revuelto does not have four seats. This file is the
 * hand-checked row for every premium model the showroom quotes, in the same
 * shape the catalogue uses:
 *
 *   [brand, model, body, fuel, transmission, seats, engine cc, power, origin, price EGP]
 *
 * Engine, power, transmission, seats and body are the figures the manufacturer
 * publishes for the model's standard version. Power is the figure the maker
 * quotes (PS for the European marques, hp elsewhere), which is the convention
 * the rest of the catalogue already follows. Price is the model's level in the
 * Egyptian retail market, import duty and VAT included, not a dealer quote.
 *
 * A row for a model the catalogue already carries replaces that model's
 * generated specification and price; a row for a model it does not carry is
 * appended to the catalogue, so nothing that already exists moves or changes
 * place. Prices are per model; seed.js still gives each unit its own model year,
 * colour, branch and a small price step, the way a real showroom does.
 */

const PREMIUM = [
  // ---- Porsche (Germany) ----
  ['Porsche', '718 Cayman', 'Coupe', 'Petrol', 'DCT', 2, 1988, 300, 'Germany', 6900000],
  ['Porsche', '911', 'Coupe', 'Petrol', 'DCT', 4, 2981, 385, 'Germany', 9850000],
  ['Porsche', 'Taycan', 'Sedan', 'Electric', 'Automatic', 4, 0, 402, 'Germany', 8450000],
  ['Porsche', 'Panamera', 'Sedan', 'Petrol', 'DCT', 4, 2894, 353, 'Germany', 8950000],
  ['Porsche', 'Macan', 'SUV', 'Petrol', 'DCT', 5, 1984, 265, 'Germany', 5250000],
  ['Porsche', 'Cayenne', 'SUV', 'Petrol', 'Automatic', 5, 2995, 353, 'Germany', 7450000],

  // ---- Mercedes-Benz (Germany) ----
  ['Mercedes-Benz', 'A-Class', 'Hatchback', 'Petrol', 'DCT', 5, 1332, 163, 'Germany', 2210000],
  ['Mercedes-Benz', 'C-Class', 'Sedan', 'Petrol', 'Automatic', 5, 1999, 204, 'Germany', 4250000],
  ['Mercedes-Benz', 'E-Class', 'Sedan', 'Petrol', 'Automatic', 5, 1999, 204, 'Germany', 5250000],
  ['Mercedes-Benz', 'S-Class', 'Sedan', 'Petrol', 'Automatic', 5, 2999, 435, 'Germany', 9450000],
  ['Mercedes-Benz', 'G-Class', 'SUV', 'Petrol', 'Automatic', 5, 3982, 422, 'Germany', 12500000],
  ['Mercedes-Benz', 'GLC', 'SUV', 'Petrol', 'Automatic', 5, 1999, 258, 'Germany', 5250000],
  ['Mercedes-Benz', 'GLE', 'SUV', 'Petrol', 'Automatic', 5, 2999, 381, 'Germany', 7250000],
  ['Mercedes-Benz', 'GLS', 'SUV', 'Petrol', 'Automatic', 7, 2999, 381, 'Germany', 9000000],
  ['Mercedes-Benz', 'AMG GT', 'Coupe', 'Petrol', 'Automatic', 4, 3982, 585, 'Germany', 9800000],
  ['Mercedes-Benz', 'EQE', 'Sedan', 'Electric', 'Automatic', 5, 0, 292, 'Germany', 6250000],

  // ---- Maybach (Germany) ----
  ['Maybach', 'S 580', 'Sedan', 'Petrol', 'Automatic', 5, 3982, 503, 'Germany', 18500000],
  ['Maybach', 'GLS 600', 'SUV', 'Petrol', 'Automatic', 5, 3982, 558, 'Germany', 22000000],
  ['Maybach', 'EQS SUV', 'SUV', 'Electric', 'Automatic', 5, 0, 658, 'Germany', 19500000],

  // ---- BMW (Germany) ----
  ['BMW', '3 Series', 'Sedan', 'Petrol', 'Automatic', 5, 1998, 258, 'Germany', 4200000],
  ['BMW', '5 Series', 'Sedan', 'Petrol', 'Automatic', 5, 1998, 258, 'Germany', 5600000],
  ['BMW', '7 Series', 'Sedan', 'Petrol', 'Automatic', 5, 2998, 381, 'Germany', 11500000],
  ['BMW', 'X5', 'SUV', 'Petrol', 'Automatic', 5, 2998, 381, 'Germany', 8200000],
  ['BMW', 'X7', 'SUV', 'Petrol', 'Automatic', 7, 2998, 381, 'Germany', 11000000],
  ['BMW', 'M3', 'Sedan', 'Petrol', 'Automatic', 5, 2993, 510, 'Germany', 9500000],
  ['BMW', 'i4', 'Sedan', 'Electric', 'Automatic', 5, 0, 340, 'Germany', 4850000],
  ['BMW', 'iX', 'SUV', 'Electric', 'Automatic', 5, 0, 516, 'Germany', 7900000],

  // ---- Rolls-Royce (UK) ----
  ['Rolls-Royce', 'Ghost', 'Sedan', 'Petrol', 'Automatic', 5, 6749, 571, 'UK', 32000000],
  ['Rolls-Royce', 'Phantom', 'Sedan', 'Petrol', 'Automatic', 5, 6749, 563, 'UK', 48000000],
  ['Rolls-Royce', 'Cullinan', 'SUV', 'Petrol', 'Automatic', 5, 6749, 571, 'UK', 42000000],
  ['Rolls-Royce', 'Spectre', 'Coupe', 'Electric', 'Automatic', 4, 0, 584, 'UK', 38000000],

  // ---- Bentley (UK) ----
  ['Bentley', 'Continental GT', 'Coupe', 'Petrol', 'DCT', 4, 3996, 550, 'UK', 22000000],
  ['Bentley', 'Flying Spur', 'Sedan', 'Petrol', 'DCT', 5, 3996, 550, 'UK', 26000000],
  ['Bentley', 'Bentayga', 'SUV', 'Petrol', 'Automatic', 5, 3996, 550, 'UK', 24000000],

  // ---- Ferrari (Italy) ----
  ['Ferrari', 'Roma', 'Coupe', 'Petrol', 'DCT', 4, 3855, 620, 'Italy', 57000000],
  ['Ferrari', 'Portofino', 'Coupe', 'Petrol', 'DCT', 4, 3855, 600, 'Italy', 60000000],
  ['Ferrari', '296 GTB', 'Coupe', 'Hybrid', 'DCT', 2, 2992, 830, 'Italy', 60000000],
  ['Ferrari', 'SF90', 'Coupe', 'Hybrid', 'DCT', 2, 3990, 1000, 'Italy', 59000000],
  ['Ferrari', 'Purosangue', 'SUV', 'Petrol', 'DCT', 4, 6496, 725, 'Italy', 42000000],

  // ---- Lamborghini (Italy) ----
  ['Lamborghini', 'Revuelto', 'Coupe', 'Hybrid', 'DCT', 2, 6498, 1015, 'Italy', 66000000],
  ['Lamborghini', 'Huracan', 'Coupe', 'Petrol', 'DCT', 2, 5204, 640, 'Italy', 68000000],
  ['Lamborghini', 'Urus', 'SUV', 'Petrol', 'Automatic', 5, 3996, 650, 'Italy', 45000000],

  // ---- McLaren (UK) ----
  ['McLaren', 'GT', 'Coupe', 'Petrol', 'DCT', 2, 3994, 620, 'UK', 31000000],
  ['McLaren', 'Artura', 'Coupe', 'Hybrid', 'DCT', 2, 2993, 700, 'UK', 34000000],
  ['McLaren', '750S', 'Coupe', 'Petrol', 'DCT', 2, 3994, 750, 'UK', 38000000],

  // ---- Aston Martin (UK) ----
  ['Aston Martin', 'Vantage', 'Coupe', 'Petrol', 'Automatic', 2, 3982, 665, 'UK', 18000000],
  ['Aston Martin', 'DB12', 'Coupe', 'Petrol', 'Automatic', 4, 3982, 680, 'UK', 22000000],
  ['Aston Martin', 'DBX', 'SUV', 'Petrol', 'Automatic', 5, 3982, 550, 'UK', 17000000],

  // ---- Bugatti (France) ----
  ['Bugatti', 'Veyron', 'Coupe', 'Petrol', 'DCT', 2, 7993, 1001, 'France', 95000000],
  ['Bugatti', 'Chiron', 'Coupe', 'Petrol', 'DCT', 2, 7993, 1500, 'France', 180000000],
  ['Bugatti', 'Tourbillon', 'Coupe', 'Hybrid', 'DCT', 2, 8300, 1800, 'France', 250000000],

  // ---- Pagani (Italy) ----
  ['Pagani', 'Zonda', 'Coupe', 'Petrol', 'Manual', 2, 7291, 760, 'Italy', 85000000],
  ['Pagani', 'Huayra', 'Coupe', 'Petrol', 'DCT', 2, 5980, 730, 'Italy', 120000000],
  ['Pagani', 'Utopia', 'Coupe', 'Petrol', 'Manual', 2, 5980, 864, 'Italy', 150000000],

  // ---- Maserati (Italy) ----
  ['Maserati', 'Ghibli', 'Sedan', 'Petrol', 'Automatic', 5, 2979, 350, 'Italy', 8500000],
  ['Maserati', 'Levante', 'SUV', 'Petrol', 'Automatic', 5, 2979, 350, 'Italy', 9500000],
  ['Maserati', 'Grecale', 'SUV', 'Petrol', 'Automatic', 5, 1995, 300, 'Italy', 7500000],
  ['Maserati', 'GranTurismo', 'Coupe', 'Petrol', 'Automatic', 4, 3000, 490, 'Italy', 12500000],
  ['Maserati', 'MC20', 'Coupe', 'Petrol', 'DCT', 2, 3000, 630, 'Italy', 22000000],

  // ---- Cadillac (USA) ----
  ['Cadillac', 'CT5', 'Sedan', 'Petrol', 'Automatic', 5, 1998, 237, 'USA', 3200000],
  ['Cadillac', 'XT5', 'SUV', 'Petrol', 'Automatic', 5, 1998, 235, 'USA', 3600000],
  ['Cadillac', 'Escalade', 'SUV', 'Petrol', 'Automatic', 8, 6162, 420, 'USA', 9500000],
  ['Cadillac', 'Lyriq', 'SUV', 'Electric', 'Automatic', 5, 0, 340, 'USA', 5500000],

  // ---- Fiat (Italy) ----
  ['Fiat', '500', 'Hatchback', 'Petrol', 'Manual', 4, 999, 70, 'Italy', 900000],
  ['Fiat', 'Panda', 'Hatchback', 'Petrol', 'Manual', 5, 999, 70, 'Italy', 750000],
  ['Fiat', 'Tipo', 'Sedan', 'Petrol', 'Automatic', 5, 1598, 110, 'Italy', 1050000],
  ['Fiat', '500X', 'SUV', 'Petrol', 'DCT', 5, 1469, 130, 'Italy', 1500000],

  // ---- Lexus (Japan) ----
  ['Lexus', 'IS', 'Sedan', 'Petrol', 'Automatic', 5, 1998, 241, 'Japan', 3900000],
  ['Lexus', 'ES', 'Sedan', 'Hybrid', 'CVT', 5, 2487, 218, 'Japan', 4300000],
  ['Lexus', 'NX', 'SUV', 'Hybrid', 'CVT', 5, 2487, 243, 'Japan', 5300000],
  ['Lexus', 'RX', 'SUV', 'Hybrid', 'CVT', 5, 2487, 250, 'Japan', 6300000],
  ['Lexus', 'LS', 'Sedan', 'Hybrid', 'CVT', 5, 3456, 354, 'Japan', 9500000],
  ['Lexus', 'LX', 'SUV', 'Petrol', 'Automatic', 7, 3444, 409, 'Japan', 12500000],

  // ---- Jaguar (UK) ----
  ['Jaguar', 'XE', 'Sedan', 'Petrol', 'Automatic', 5, 1997, 250, 'UK', 4300000],
  ['Jaguar', 'XF', 'Sedan', 'Petrol', 'Automatic', 5, 1997, 250, 'UK', 5300000],
  ['Jaguar', 'F-Pace', 'SUV', 'Petrol', 'Automatic', 5, 1997, 250, 'UK', 5900000],
  ['Jaguar', 'I-Pace', 'SUV', 'Electric', 'Automatic', 5, 0, 400, 'UK', 6300000],

  // ---- Land Rover (UK) ----
  ['Land Rover', 'Defender', 'SUV', 'Petrol', 'Automatic', 5, 2996, 400, 'UK', 8500000],
  ['Land Rover', 'Discovery', 'SUV', 'Petrol', 'Automatic', 7, 2996, 360, 'UK', 7300000],
  ['Land Rover', 'Range Rover Evoque', 'SUV', 'Petrol', 'Automatic', 5, 1997, 249, 'UK', 5300000],
  ['Land Rover', 'Range Rover Velar', 'SUV', 'Petrol', 'Automatic', 5, 1997, 300, 'UK', 6300000],
  ['Land Rover', 'Range Rover Sport', 'SUV', 'Petrol', 'Automatic', 5, 2996, 400, 'UK', 9500000],
  ['Land Rover', 'Range Rover', 'SUV', 'Petrol', 'Automatic', 5, 4395, 530, 'UK', 14500000],

  // ---- Alfa Romeo (Italy) ----
  ['Alfa Romeo', 'Giulietta', 'Hatchback', 'Petrol', 'Manual', 5, 1368, 120, 'Italy', 2400000],
  ['Alfa Romeo', 'Giulia', 'Sedan', 'Petrol', 'Automatic', 5, 1995, 280, 'Italy', 4700000],
  ['Alfa Romeo', 'Stelvio', 'SUV', 'Petrol', 'Automatic', 5, 1995, 280, 'Italy', 4900000],
  ['Alfa Romeo', 'Tonale', 'SUV', 'Hybrid', 'DCT', 5, 1469, 160, 'Italy', 3900000],

  // ---- Audi (Germany) ----
  ['Audi', 'A3', 'Sedan', 'Petrol', 'DCT', 5, 1498, 150, 'Germany', 2900000],
  ['Audi', 'A4', 'Sedan', 'Petrol', 'DCT', 5, 1984, 204, 'Germany', 3900000],
  ['Audi', 'A6', 'Sedan', 'Petrol', 'DCT', 5, 1984, 245, 'Germany', 5300000],
  ['Audi', 'Q5', 'SUV', 'Petrol', 'DCT', 5, 1984, 204, 'Germany', 4500000],
  ['Audi', 'Q7', 'SUV', 'Petrol', 'Automatic', 7, 2995, 340, 'Germany', 6900000],
  ['Audi', 'Q8', 'SUV', 'Petrol', 'Automatic', 5, 2995, 340, 'Germany', 7500000],
  ['Audi', 'e-tron GT', 'Sedan', 'Electric', 'Automatic', 4, 0, 476, 'Germany', 8900000],

  // ---- Genesis (Korea) ----
  ['Genesis', 'G70', 'Sedan', 'Petrol', 'Automatic', 5, 1998, 252, 'Korea', 2600000],
  ['Genesis', 'G80', 'Sedan', 'Petrol', 'Automatic', 5, 2497, 300, 'Korea', 3600000],
  ['Genesis', 'G90', 'Sedan', 'Petrol', 'Automatic', 5, 3470, 375, 'Korea', 6500000],
  ['Genesis', 'GV60', 'SUV', 'Electric', 'Automatic', 5, 0, 318, 'Korea', 3900000],
  ['Genesis', 'GV70', 'SUV', 'Petrol', 'Automatic', 5, 2497, 300, 'Korea', 3400000],
  ['Genesis', 'GV80', 'SUV', 'Petrol', 'Automatic', 7, 2497, 300, 'Korea', 4600000],
];

/** Keyed by "brand model", the same way the photo map is keyed. */
const PREMIUM_BY_KEY = new Map(PREMIUM.map((row) => [`${row[0]} ${row[1]}`, row]));

module.exports = { PREMIUM, PREMIUM_BY_KEY };
