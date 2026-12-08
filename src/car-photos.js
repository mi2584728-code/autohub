'use strict';
/**
 * Photographs for the catalogue.
 *
 * The showroom's own demo cars keep the pictures in public/photos. A generated
 * catalogue car gets a photograph instead of the drawn artwork only when we hold
 * a photograph of that exact model, and the files live in
 * public/photos/catalogue so the site never depends on another server.
 *
 * A photograph of a different brand, or of a different model of the same brand,
 * is worse than the drawing: a customer who sees a Toyota on a Perodua listing
 * stops trusting the listing. So there is no body-type or colour fallback here.
 *
 * Nothing here is required for the site to work: a car with no photograph keeps
 * the drawn artwork, and if a file is missing the page falls back to the drawing
 * through the onerror attribute in src/ui.js.
 *
 * Sources, authors and licences: docs/PHOTO-CREDITS.md.
 */

/** One photograph per model, keyed exactly as the catalogue names it. */
const MODEL_PHOTOS = {
  "Abarth 500e": "/assets/photos/catalogue/abarth-500e.jpg",
  "Abarth 595": "/assets/photos/catalogue/abarth-595.jpg",
  "Alfa Romeo Giulia": "/assets/photos/catalogue/alfa-romeo-giulia.jpg",
  "Alfa Romeo Giulietta": "/assets/photos/catalogue/alfa-romeo-giulietta.jpg",
  "Alfa Romeo Stelvio": "/assets/photos/catalogue/alfa-romeo-stelvio.jpg",
  "Alfa Romeo Tonale": "/assets/photos/catalogue/alfa-romeo-tonale.jpg",
  "Aston Martin DB12": "/assets/photos/catalogue/aston-martin-db12.jpg",
  "Aston Martin DBX": "/assets/photos/catalogue/aston-martin-dbx.jpg",
  "Aston Martin Vantage": "/assets/photos/catalogue/aston-martin-vantage.jpg",
  "Audi A3": "/assets/photos/catalogue/audi-a3.jpg",
  "Audi A4": "/assets/photos/catalogue/audi-a4.jpg",
  "Audi A6": "/assets/photos/catalogue/audi-a6.jpg",
  "Audi e-tron GT": "/assets/photos/catalogue/audi-e-tron-gt.jpg",
  "Audi Q5": "/assets/photos/catalogue/audi-q5.jpg",
  "Audi Q7": "/assets/photos/catalogue/audi-q7.jpg",
  "Audi Q8": "/assets/photos/catalogue/audi-q8.jpg",
  "Bentley Bentayga": "/assets/photos/catalogue/bentley-bentayga.jpg",
  "Bentley Continental GT": "/assets/photos/catalogue/bentley-continental-gt.jpg",
  "Bentley Flying Spur": "/assets/photos/catalogue/bentley-flying-spur.jpg",
  "BMW 3 Series": "/assets/photos/catalogue/bmw-3-series.jpg",
  "BMW 5 Series": "/assets/photos/catalogue/bmw-5-series.jpg",
  "BMW 7 Series": "/assets/photos/catalogue/bmw-7-series.jpg",
  "BMW i4": "/assets/photos/catalogue/bmw-i4.jpg",
  "BMW iX": "/assets/photos/catalogue/bmw-ix.jpg",
  "BMW M3": "/assets/photos/catalogue/bmw-m3.jpg",
  "BMW X5": "/assets/photos/catalogue/bmw-x5.jpg",
  "BMW X7": "/assets/photos/catalogue/bmw-x7.jpg",
  "Bugatti Chiron": "/assets/photos/catalogue/bugatti-chiron.jpg",
  "Bugatti Tourbillon": "/assets/photos/catalogue/bugatti-tourbillon.jpg",
  "Bugatti Veyron": "/assets/photos/catalogue/bugatti-veyron.jpg",
  "Buick Enclave": "/assets/photos/catalogue/buick-enclave.jpg",
  "Buick Encore": "/assets/photos/catalogue/buick-encore.jpg",
  "Buick Envision": "/assets/photos/catalogue/buick-envision.jpg",
  "Cadillac CT4": "/assets/photos/catalogue/cadillac-ct4.jpg",
  "Cadillac CT5": "/assets/photos/catalogue/cadillac-ct5.jpg",
  "Cadillac Escalade": "/assets/photos/catalogue/cadillac-escalade.jpg",
  "Cadillac Lyriq": "/assets/photos/catalogue/cadillac-lyriq.jpg",
  "Cadillac XT4": "/assets/photos/catalogue/cadillac-xt4.jpg",
  "Cadillac XT5": "/assets/photos/catalogue/cadillac-xt5.jpg",
  "Cadillac XT6": "/assets/photos/catalogue/cadillac-xt6.jpg",
  "Chrysler 300": "/assets/photos/catalogue/chrysler-300.jpg",
  "Dacia Duster": "/assets/photos/catalogue/dacia-duster.jpg",
  "Dacia Jogger": "/assets/photos/catalogue/dacia-jogger.jpg",
  "Dacia Logan": "/assets/photos/catalogue/dacia-logan.jpg",
  "Dacia Sandero": "/assets/photos/catalogue/dacia-sandero.jpg",
  "Dacia Spring": "/assets/photos/catalogue/dacia-spring.jpg",
  "DS DS3": "/assets/photos/catalogue/ds-ds3.jpg",
  "DS DS4": "/assets/photos/catalogue/ds-ds4.jpg",
  "DS DS7": "/assets/photos/catalogue/ds-ds7.jpg",
  "Ferrari 296 GTB": "/assets/photos/catalogue/ferrari-296-gtb.jpg",
  "Ferrari Portofino": "/assets/photos/catalogue/ferrari-portofino.jpg",
  "Ferrari Purosangue": "/assets/photos/catalogue/ferrari-purosangue.jpg",
  "Ferrari Roma": "/assets/photos/catalogue/ferrari-roma.jpg",
  "Ferrari SF90": "/assets/photos/catalogue/ferrari-sf90.jpg",
  "Fiat 500": "/assets/photos/catalogue/fiat-500.jpg",
  "Fiat 500X": "/assets/photos/catalogue/fiat-500x.jpg",
  "Fiat Panda": "/assets/photos/catalogue/fiat-panda.jpg",
  "Fiat Tipo": "/assets/photos/catalogue/fiat-tipo.jpg",
  "Genesis G70": "/assets/photos/catalogue/genesis-g70.jpg",
  "Genesis G80": "/assets/photos/catalogue/genesis-g80.jpg",
  "Genesis G90": "/assets/photos/catalogue/genesis-g90.jpg",
  "Genesis GV60": "/assets/photos/catalogue/genesis-gv60.jpg",
  "Genesis GV70": "/assets/photos/catalogue/genesis-gv70.jpg",
  "Genesis GV80": "/assets/photos/catalogue/genesis-gv80.jpg",
  "GMC Acadia": "/assets/photos/catalogue/gmc-acadia.jpg",
  "GMC Canyon": "/assets/photos/catalogue/gmc-canyon.jpg",
  "GMC Sierra": "/assets/photos/catalogue/gmc-sierra.jpg",
  "GMC Yukon": "/assets/photos/catalogue/gmc-yukon.jpg",
  "Honda HR-V": "/assets/photos/catalogue/honda-hr-v.jpg",
  "Jaguar F-Pace": "/assets/photos/catalogue/jaguar-f-pace.jpg",
  "Jaguar F-Type": "/assets/photos/catalogue/jaguar-f-type.jpg",
  "Jaguar I-Pace": "/assets/photos/catalogue/jaguar-i-pace.jpg",
  "Jaguar XE": "/assets/photos/catalogue/jaguar-xe.jpg",
  "Jaguar XF": "/assets/photos/catalogue/jaguar-xf.jpg",
  "Kia Commercial K2500": "/assets/photos/catalogue/kia-commercial-k2500.jpg",
  "Kia Commercial K2700": "/assets/photos/catalogue/kia-commercial-k2700.jpg",
  "Kia Commercial K4000": "/assets/photos/catalogue/kia-commercial-k4000.jpg",
  "Lada Granta": "/assets/photos/catalogue/lada-granta.jpg",
  "Lada Niva": "/assets/photos/catalogue/lada-niva.jpg",
  "Lada Vesta": "/assets/photos/catalogue/lada-vesta.jpg",
  "Lada XRAY": "/assets/photos/catalogue/lada-xray.jpg",
  "Lamborghini Huracan": "/assets/photos/catalogue/lamborghini-huracan.jpg",
  "Lamborghini Revuelto": "/assets/photos/catalogue/lamborghini-revuelto.jpg",
  "Lamborghini Urus": "/assets/photos/catalogue/lamborghini-urus.jpg",
  "Lancia Ypsilon": "/assets/photos/catalogue/lancia-ypsilon.jpg",
  "Land Rover Defender": "/assets/photos/catalogue/land-rover-defender.jpg",
  "Land Rover Discovery": "/assets/photos/catalogue/land-rover-discovery.jpg",
  "Land Rover Discovery Sport": "/assets/photos/catalogue/land-rover-discovery-sport.jpg",
  "Land Rover Range Rover": "/assets/photos/catalogue/land-rover-range-rover.jpg",
  "Land Rover Range Rover Evoque": "/assets/photos/catalogue/land-rover-range-rover-evoque.jpg",
  "Land Rover Range Rover Sport": "/assets/photos/catalogue/land-rover-range-rover-sport.jpg",
  "Land Rover Range Rover Velar": "/assets/photos/catalogue/land-rover-range-rover-velar.jpg",
  "Lexus ES": "/assets/photos/catalogue/lexus-es.jpg",
  "Lexus IS": "/assets/photos/catalogue/lexus-is.jpg",
  "Lexus LS": "/assets/photos/catalogue/lexus-ls.jpg",
  "Lexus LX": "/assets/photos/catalogue/lexus-lx.jpg",
  "Lexus NX": "/assets/photos/catalogue/lexus-nx.jpg",
  "Lexus RX": "/assets/photos/catalogue/lexus-rx.jpg",
  "Lincoln Aviator": "/assets/photos/catalogue/lincoln-aviator.jpg",
  "Lincoln Corsair": "/assets/photos/catalogue/lincoln-corsair.jpg",
  "Lincoln Nautilus": "/assets/photos/catalogue/lincoln-nautilus.jpg",
  "Lincoln Navigator": "/assets/photos/catalogue/lincoln-navigator.jpg",
  "Mahindra Bolero": "/assets/photos/catalogue/mahindra-bolero.jpg",
  "Mahindra Scorpio": "/assets/photos/catalogue/mahindra-scorpio.jpg",
  "Mahindra Thar": "/assets/photos/catalogue/mahindra-thar.jpg",
  "Mahindra XUV300": "/assets/photos/catalogue/mahindra-xuv300.jpg",
  "Mahindra XUV700": "/assets/photos/catalogue/mahindra-xuv700.jpg",
  "Maserati Ghibli": "/assets/photos/catalogue/maserati-ghibli.jpg",
  "Maserati GranTurismo": "/assets/photos/catalogue/maserati-granturismo.jpg",
  "Maserati Grecale": "/assets/photos/catalogue/maserati-grecale.jpg",
  "Maserati Levante": "/assets/photos/catalogue/maserati-levante.jpg",
  "Maserati MC20": "/assets/photos/catalogue/maserati-mc20.jpg",
  "Maybach EQS SUV": "/assets/photos/catalogue/maybach-eqs-suv.jpg",
  "Maybach GLS 600": "/assets/photos/catalogue/maybach-gls-600.jpg",
  "Maybach S 580": "/assets/photos/catalogue/maybach-s-580.jpg",
  "McLaren 750S": "/assets/photos/catalogue/mclaren-750s.jpg",
  "McLaren Artura": "/assets/photos/catalogue/mclaren-artura.jpg",
  "McLaren GT": "/assets/photos/catalogue/mclaren-gt.jpg",
  "Mercedes-Benz A-Class": "/assets/photos/catalogue/mercedes-benz-a-class.jpg",
  "Mercedes-Benz AMG GT": "/assets/photos/catalogue/mercedes-benz-amg-gt.jpg",
  "Mercedes-Benz C-Class": "/assets/photos/catalogue/mercedes-benz-c-class.jpg",
  "Mercedes-Benz E-Class": "/assets/photos/catalogue/mercedes-benz-e-class.jpg",
  "Mercedes-Benz EQE": "/assets/photos/catalogue/mercedes-benz-eqe.jpg",
  "Mercedes-Benz G-Class": "/assets/photos/catalogue/mercedes-benz-g-class.jpg",
  "Mercedes-Benz GLC": "/assets/photos/catalogue/mercedes-benz-glc.jpg",
  "Mercedes-Benz GLE": "/assets/photos/catalogue/mercedes-benz-gle.jpg",
  "Mercedes-Benz GLS": "/assets/photos/catalogue/mercedes-benz-gls.jpg",
  "Mercedes-Benz S-Class": "/assets/photos/catalogue/mercedes-benz-s-class.jpg",
  "Nissan Qashqai": "/assets/photos/catalogue/nissan-qashqai.jpg",
  "Opel Mokka": "/assets/photos/catalogue/opel-mokka.jpg",
  "Pagani Huayra": "/assets/photos/catalogue/pagani-huayra.jpg",
  "Pagani Utopia": "/assets/photos/catalogue/pagani-utopia.jpg",
  "Pagani Zonda": "/assets/photos/catalogue/pagani-zonda.jpg",
  "Perodua Aruz": "/assets/photos/catalogue/perodua-aruz.jpg",
  "Perodua Ativa": "/assets/photos/catalogue/perodua-ativa.jpg",
  "Perodua Axia": "/assets/photos/catalogue/perodua-axia.jpg",
  "Perodua Bezza": "/assets/photos/catalogue/perodua-bezza.jpg",
  "Perodua Myvi": "/assets/photos/catalogue/perodua-myvi.jpg",
  "Peugeot 408": "/assets/photos/catalogue/peugeot-408.jpg",
  "Porsche 718 Cayman": "/assets/photos/catalogue/porsche-718-cayman.jpg",
  "Porsche 911": "/assets/photos/catalogue/porsche-911.jpg",
  "Porsche Cayenne": "/assets/photos/catalogue/porsche-cayenne.jpg",
  "Porsche Macan": "/assets/photos/catalogue/porsche-macan.jpg",
  "Porsche Panamera": "/assets/photos/catalogue/porsche-panamera.jpg",
  "Porsche Taycan": "/assets/photos/catalogue/porsche-taycan.jpg",
  "Proton Persona": "/assets/photos/catalogue/proton-persona.jpg",
  "Proton Saga": "/assets/photos/catalogue/proton-saga.jpg",
  "Proton X50": "/assets/photos/catalogue/proton-x50.jpg",
  "Proton X70": "/assets/photos/catalogue/proton-x70.jpg",
  "Proton X90": "/assets/photos/catalogue/proton-x90.jpg",
  "Rolls-Royce Cullinan": "/assets/photos/catalogue/rolls-royce-cullinan.jpg",
  "Rolls-Royce Ghost": "/assets/photos/catalogue/rolls-royce-ghost.jpg",
  "Rolls-Royce Phantom": "/assets/photos/catalogue/rolls-royce-phantom.jpg",
  "Rolls-Royce Spectre": "/assets/photos/catalogue/rolls-royce-spectre.jpg",
  "Suzuki Dzire": "/assets/photos/catalogue/suzuki-dzire.jpg",
  "Tata Altroz": "/assets/photos/catalogue/tata-altroz.jpg",
  "Tata Harrier": "/assets/photos/catalogue/tata-harrier.jpg",
  "Tata Nexon": "/assets/photos/catalogue/tata-nexon.jpg",
  "Tata Punch": "/assets/photos/catalogue/tata-punch.jpg",
  "Tata Safari": "/assets/photos/catalogue/tata-safari.jpg",
  "Tata Tiago": "/assets/photos/catalogue/tata-tiago.jpg",
  "Tata Tigor": "/assets/photos/catalogue/tata-tigor.jpg",
  "Tesla Cybertruck": "/assets/photos/catalogue/tesla-cybertruck.jpg",
  "Toyota Corolla": "/assets/photos/catalogue/toyota-corolla.jpg",
  "Volvo C40": "/assets/photos/catalogue/volvo-c40.jpg",
  "Volvo EX90": "/assets/photos/catalogue/volvo-ex90.jpg",
};

/**
 * Photos already shown on the page being rendered. A model photograph is used
 * once per page, so a page of results never shows the same picture twice.
 */
const usedOnPage = new Set();

function resetUsed() {
  usedOnPage.clear();
}

/** The photograph for this car, or null when we hold no correct one. */

/**
 * Stand-ins: a model with no photograph of its own that shows a picture of the
 * nearest honest relative (the same car under another badge, the closest body
 * style of the same brand). Each entry names the model the picture actually
 * shows, and the car page prints "Representative photograph" under it so the
 * visitor is never told a different car is this one.
 */
const STAND_INS = {};

function standInFor(car) {
  const key = `${car.Brand} ${car.Model}`;
  return STAND_INS[key] || null;
}

function photoFor(car) {
  if (!car) return null;
  const key = `${car.Brand || ''} ${car.Model || ''}`.trim();
  const url = MODEL_PHOTOS[key];
  if (!url) return null;
  if (usedOnPage.has(url)) return null;
  usedOnPage.add(url);
  return url;
}

module.exports = { photoFor, resetUsed, MODEL_PHOTOS, STAND_INS, standInFor };
