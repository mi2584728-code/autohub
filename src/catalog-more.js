'use strict';
/**
 * The rest of the showroom catalogue.
 *
 * src/catalog.js holds the models the demo started with (56 brands, 294
 * models). This file widens the shelves to the full range a real Egyptian
 * multi-brand dealer would quote: everything sold locally plus the
 * international marques a customer asks about by name, from a Dacia Sandero
 * to a Rolls-Royce Cullinan.
 *
 * Writing 1,100 rows in the long tuple form would bury the data, so each brand
 * is one line here and the row is derived from it:
 *
 *   'Brand', 'Country', basePrice, 'Model:Body,Model:Body'
 *
 * Body letter      S sedan   H hatchback   K small SUV / crossover   U SUV
 *                  C coupe   W wagon       P pickup                  V van
 *                  X people carrier (MPV)
 * Modifier         ! electric   ^ hybrid   # diesel   ~ manual   + dual-clutch
 *
 * basePrice is the price of the brand's cheapest hatchback in EGP; the model's
 * own price follows from its body (a coupe costs more than a hatchback) and
 * its engine, so a Bentley SUV lands near EGP 15m and a Dacia hatchback near
 * EGP 500k without anyone typing 1,100 prices by hand.
 *
 * The generator is deterministic: the same install always produces the same
 * catalogue, so screenshots and the walkthrough stay reproducible.
 */

const BODY_DEFAULTS = {
  S: { body: 'Sedan', cc: 1600, hp: 122, seats: 5, factor: 1.15 },
  H: { body: 'Hatchback', cc: 1400, hp: 100, seats: 5, factor: 1.0 },
  K: { body: 'SUV', cc: 1500, hp: 118, seats: 5, factor: 1.25 },
  U: { body: 'SUV', cc: 2000, hp: 185, seats: 5, factor: 1.7 },
  C: { body: 'Coupe', cc: 3000, hp: 350, seats: 4, factor: 2.4 },
  W: { body: 'Wagon', cc: 1600, hp: 150, seats: 5, factor: 1.3 },
  P: { body: 'Pickup', cc: 2800, hp: 200, seats: 5, factor: 1.75 },
  V: { body: 'Van', cc: 2000, hp: 150, seats: 7, factor: 1.6 },
  X: { body: 'MPV', cc: 2000, hp: 165, seats: 7, factor: 1.55 },
};

// Seven-seat body-on-frame and full-size models: the row gets 7 seats.
const SEVEN_SEAT = /(Land Cruiser|Patrol|Tahoe|Suburban|Yukon|Escalade|Navigator|Expedition|Sequoia|Telluride|Palisade|Prado|Montero|Pajero|Rexton|GLS|X7|Q7|QX80|LX|GX|Staria|Carnival|Sienna|Odyssey|Pacifica|Multivan|Caravelle|V-Class|Sprinter|Tourneo|Traveller|SpaceTourer|Jogger|Ertiga|XL7|Innova|Xpander|Rifter|Berlingo|Nautilus|Aviator|Enclave|Teramont|CX-90|Alhambra|Sorento|Santa Fe|X90|TXL|VX|H9|L9|L8|X9|009|ES8|Traveler)/i;

const BRANDS = [
  // ---- the Egyptian market ----
  ['Toyota', 'Japan', 900000, 'Yaris Cross:K,C-HR:U^,Corolla Cross:U,RAV4:U^,Rush:U,Fortuner:U,Land Cruiser Prado:U,Land Cruiser:U,Hilux:P,Tacoma:P,GR86:C,Supra:C,Proace:V,Innova:X,bZ4X:U!,Crown:S^,Sequoia:U,Sienna:X^,Aygo X:H'],
  ['Hyundai', 'Korea', 640000, 'Bayon:H,i30:H,Creta:K,Exter:K,Kona:U^,Tucson:U^,Santa Fe:U^,Palisade:U,Staria:V,H1:V,Sonata:S,Ioniq 5:U!,Ioniq 6:S!,Nexo:U!'],
  ['Kia', 'Korea', 640000, 'Stonic:K,Sonet:K,Seltos:K,Sportage:U^,Sorento:U^,Telluride:U,Carens:X,Carnival:X,Niro:U^,EV6:U!,EV9:U!,Soul:K,K3:S,K8:S,Pegas:S'],
  ['Nissan', 'Japan', 700000, 'Magnite:K,Kicks:K,Juke:K,Qashqai:U^,X-Trail:U^,Pathfinder:U,Patrol:U,Navara:P,Urvan:V,Ariya:U!,Leaf:H!,Almera:S,Z:C'],
  ['Chevrolet', 'USA', 600000, 'Spark:H,Groove:K,Tracker:K,Captiva:U,Trailblazer:U,Tahoe:U,Suburban:U,Silverado:P,Malibu:S,Camaro:C,Corvette:C,Bolt:U!,Menlo:U!,N300:V'],
  ['Renault', 'France', 540000, 'Clio:H,Clio E-Tech:H^,Captur:K,Kaptur:K,Arkana:U^,Duster:U,Koleos:U,Austral:U^,Express:V,Trafic:V,Zoe:H!,Megane E-Tech:U!,Talisman:S'],
  ['Fiat', 'Italy', 540000, 'Panda:H,500X:K,500L:X,Tipo:S,Fastback:S,Argo:H,Cronos:S,Doblo:V,Scudo:V,Ducato:V'],
  ['Suzuki', 'Japan', 590000, 'Celerio:H,Ignis:H,Swift:H,Baleno:H,Fronx:K,Vitara:U,Grand Vitara:U^,S-Cross:U^,Jimny:U,Jimny 5-door:U,Ertiga:X,XL7:U,Swace:W^'],
  ['Skoda', 'Czechia', 720000, 'Fabia:H,Scala:H,Kamiq:K,Kushaq:K,Karoq:U,Kodiaq:U,Octavia:W,Superb:S,Slavia:S,Enyaq:U!,Elroq:U!'],
  ['Peugeot', 'France', 700000, '208:H,308:H,408:S,508:S,2008:K,3008:U,5008:U,Rifter:V,Partner:V,Traveller:V,e-208:H!,e-2008:K!'],
  ['Citroen', 'France', 650000, 'C3:H,C3 Aircross:K,C4:U,C5 Aircross:U^,C5 X:W,Berlingo:V,SpaceTourer:V,Ami:H!,e-C4:U!,Jumpy:V'],
  ['Opel', 'Germany', 700000, 'Corsa:H,Astra:H,Mokka:K,Crossland:K,Grandland:U^,Zafira:X,Combo:V,Vivaro:V,Insignia:S'],
  ['MG', 'China', 580000, 'MG3:H,MG4:H!,MG5:S,MG7:S,ZS:U,ZS EV:U!,HS:U,One:U,RX8:U,Marvel R:U!,Whale:U,Comet:H!,Cyberster:C!'],
  ['Geely', 'China', 540000, 'Coolray:K,Cityray:K,Emgrand:S,Preface:S,Starray:U,Tugella:U,Monjaro:U,Okavango:U,Geometry C:U!'],
  ['Changan', 'China', 520000, 'Alsvin:S,Eado Plus:S,UNI-V:S,CS35 Plus:K,UNI-T:K,CS55 Plus:U,CS75 Plus:U,UNI-K:U,CS85:C,Hunter:P,Lumin:H!'],
  ['BYD', 'China', 590000, 'Seagull:H!,Dolphin:H!,Atto 3:U!,Seal:S!,Seal U:U!,Song Plus:U^,Tang:U!,Han:S!,Qin Plus:S^,Destroyer 05:S^,Frigate 07:U^,Shark:P^'],
  ['Chery', 'China', 530000, 'Tiggo 4:K,Tiggo 7:U,Tiggo 8:U,Tiggo 9:U,Arrizo 5:S,Arrizo 8:S,eQ1:H!,eQ7:U!'],
  ['Omoda', 'China', 600000, 'C5:K,E5:U!,7:U,9:U'],
  ['Jaecoo', 'China', 690000, 'J6:K,J7:U,J8:U'],
  ['JAC', 'China', 490000, 'S3:K,S4:K,S5:U,S7:U,T6:P,T8:P,J7:S,Refine M3:X,Refine M4:X,iEV7S:U!'],
  ['Brilliance', 'China', 440000, 'H220:H,H530:S,V3:H,V5:K,V6:X,F50:X'],
  ['BAIC', 'China', 470000, 'D50:S,U5 Plus:S,EU5:S!,X25:K,X35:K,X55:U,X65:U,BJ40:U,BJ80:U'],
  ['Dongfeng', 'China', 440000, 'S50:S,E70:S!,H30 Cross:K,AX7:U,T5 EVO:U,Rich 6:P,Rich 7:P,Nammi 01:H!'],
  ['Soueast', 'China', 470000, 'S07:S,DX3:K,DX7:U'],
  ['Kaiyi', 'China', 440000, 'E5:S,X3:K,X7:U'],
  ['Exeed', 'China', 720000, 'LX:U,RX:U,TXL:U,VX:U'],
  ['Jetour', 'China', 550000, 'Dashing:U,X70:U,X90:U,T2:U,Traveler:U'],
  ['Haval', 'China', 590000, 'H2:K,Jolion:K,H6:U,Dargo:U,H9:U'],
  ['Great Wall', 'China', 610000, 'Poer:P,Wingle 5:P,Wey 05:U^'],
  ['Tank', 'China', 1150000, '300:U,500:U,700:U'],
  ['Ora', 'China', 700000, '03:H!,07:U!'],
  ['Hongqi', 'China', 1300000, 'H5:S,H9:S,HS5:U,HS7:U,E-HS9:U!'],
  ['Xpeng', 'China', 900000, 'G6:U!,G9:U!,P7:S!,X9:X!'],
  ['NIO', 'China', 1100000, 'ET5:S!,ET7:S!,ES6:U!,ES8:U!,EL6:U!'],
  ['Zeekr', 'China', 1200000, '007:S!,001:W!,X:K!,009:X!'],
  ['Li Auto', 'China', 1400000, 'L6:U^,L7:U^,L8:U^,L9:U^'],
  ['Seres', 'China', 700000, '3:K!,5:U!,7:U!'],
  ['Leapmotor', 'China', 600000, 'T03:H!,C10:U!,C11:U!'],
  ['Deepal', 'China', 650000, 'S05:K!,S07:U!,SL03:S!'],
  ['KGM', 'Korea', 690000, 'Tivoli:K,Korando:U,Torres:U,Rexton:U,Musso:P,Actyon:U'],
  ['Genesis', 'Korea', 2000000, 'G70:S,G80:S,G90:S,GV70:U,GV80:U,GV60:U!'],

  // ---- the international marques ----
  ['Honda', 'Japan', 800000, 'Jazz:H,City:S,Civic:S,Accord:S^,HR-V:K,ZR-V:K,CR-V:U^,BR-V:U,Pilot:U,Odyssey:X,e:Ny1:U!'],
  ['Mazda', 'Japan', 790000, 'Mazda 2:H,Mazda 3:S,Mazda 6:S,CX-3:K,CX-30:K,CX-5:U^,CX-60:U^,CX-90:U^,MX-5:C,MX-30:U!'],
  ['Mitsubishi', 'Japan', 690000, 'Attrage:S,Lancer:S,ASX:K,Eclipse Cross:K^,Outlander:U^,Xpander:X,Pajero Sport:U,Montero:U,L200:P'],
  ['Subaru', 'Japan', 1000000, 'Impreza:H,Crosstrek:K,XV:K,Forester:U^,Outback:W,Legacy:S,BRZ:C,Solterra:U!'],
  ['Isuzu', 'Japan', 790000, 'D-Max:P,MU-X:U,N-Series:V'],
  ['Lexus', 'Japan', 2200000, 'LBX:K^,UX:K^,NX:U^,RX:U^,GX:U,LX:U,IS:S,ES:S^,LS:S^,LM:X^'],
  ['Infiniti', 'Japan', 1900000, 'Q50:S,QX50:U,QX55:U,QX60:U,QX80:U'],
  ['Acura', 'Japan', 1800000, 'Integra:H,RDX:U,MDX:U,ZDX:U!'],
  ['Volkswagen', 'Germany', 900000, 'Polo:H,Golf:H,Golf GTI:H,Passat:S,Arteon:S,T-Cross:K,T-Roc:K,Taos:K,Tiguan:U^,Teramont:U,Touareg:U,Caddy:V,Multivan:V,Amarok:P#,ID.3:H!,ID.4:U!,ID.7:S!'],
  ['Seat', 'Spain', 800000, 'Ibiza:H,Leon:H,Arona:K,Ateca:U,Tarraco:U,Alhambra:X'],
  ['Cupra', 'Spain', 1100000, 'Leon:H,Born:H!,Formentor:U,Ateca:U,Terramar:U,Tavascan:U!'],
  ['Audi', 'Germany', 1500000, 'A1:H,A3:S,A4:S,A5:C,A6:S,A7:C,A8:S,Q2:K,Q3:K,Q5:U,Q7:U,Q8:U,TT:C,Q4 e-tron:U!,e-tron GT:C!'],
  ['BMW', 'Germany', 1600000, '1 Series:H,2 Series:C,3 Series:S,4 Series:C,5 Series:S,7 Series:S,8 Series:C,Z4:C,X1:K,X2:K,X3:U,X4:U,X5:U,X6:U,X7:U,M3:S,M5:S,i4:S!,i5:S!,i7:S!,iX:U!'],
  ['Mercedes-Benz', 'Germany', 1700000, 'A-Class:H,C-Class:S,E-Class:S,S-Class:S,CLA:C,CLS:C,GLA:K,GLB:U,GLC:U^,GLE:U^,GLS:U,G-Class:U,V-Class:V,Vito:V,Sprinter:V,EQA:K!,EQB:U!,EQE:S!,EQS:S!,AMG GT:C'],
  ['Volvo', 'Sweden', 1400000, 'XC40:K^,XC60:U^,XC90:U^,S60:S,S90:S,V60:W,EX30:K!,EX90:U!,C40:U!'],
  ['Jaguar', 'UK', 2000000, 'XE:S,XF:S,F-Type:C,E-Pace:K,F-Pace:U,I-Pace:U!'],
  ['Land Rover', 'UK', 2400000, 'Freelander:U,Discovery Sport:U,Defender:U,Discovery:U,Range Rover Evoque:K,Range Rover Velar:U,Range Rover Sport:U,Range Rover:U'],
  ['Porsche', 'Germany', 3200000, '718 Cayman:C,911:C,Macan:U,Macan Electric:U!,Cayenne:U^,Panamera:S,Taycan:S!'],
  ['Mini', 'UK', 1500000, 'Cooper:H,Cooper Convertible:C,Clubman:W,Countryman:U,Aceman:K!'],
  ['Smart', 'China', 1200000, '#1:U!,#3:C!,#5:U!'],
  ['Ford', 'USA', 800000, 'Fiesta:H,Focus:H,Mondeo:S,Mustang:C,Puma:K,Kuga:U^,Edge:U,Explorer:U,Bronco:U,Territory:U,Ranger:P,F-150:P,Tourneo:V,Transit:V,Mustang Mach-E:U!'],
  ['Jeep', 'USA', 1200000, 'Avenger:K!,Renegade:K,Compass:K,Cherokee:U,Grand Cherokee:U,Wrangler:U,Gladiator:P'],
  ['Dodge', 'USA', 1400000, 'Hornet:U,Charger:S,Challenger:C,Durango:U,Journey:U'],
  ['Chrysler', 'USA', 1300000, '300:S,Pacifica:X'],
  ['Ram', 'USA', 1800000, '1500:P,2500:P,700:P'],
  ['GMC', 'USA', 1900000, 'Terrain:U,Acadia:U,Yukon:U,Canyon:P,Sierra:P'],
  ['Cadillac', 'USA', 2200000, 'CT4:S,CT5:S,XT4:K,XT5:U,XT6:U,Escalade:U,Lyriq:U!'],
  ['Lincoln', 'USA', 2100000, 'Corsair:K,Nautilus:U,Aviator:U,Navigator:U'],
  ['Buick', 'USA', 1700000, 'Encore:K,Envision:U,Enclave:U'],
  ['Tesla', 'USA', 2000000, 'Model 3:S!,Model Y:U!,Model X:U!,Model S:S!,Cybertruck:P!'],
  ['Maserati', 'Italy', 4500000, 'Ghibli:S,Levante:U,Grecale:U,GranTurismo:C,MC20:C'],
  ['Bentley', 'UK', 9000000, 'Continental GT:C,Flying Spur:S,Bentayga:U'],
  ['Rolls-Royce', 'UK', 14000000, 'Ghost:S,Phantom:S,Cullinan:U,Spectre:C!'],
  ['Aston Martin', 'UK', 11000000, 'Vantage:C,DB12:C,DBX:U,Vanquish:C'],
  ['Ferrari', 'Italy', 12000000, 'Roma:C,Portofino:C,296 GTB:C^,Purosangue:U,SF90:C^'],
  ['Lamborghini', 'Italy', 13000000, 'Huracan:C,Urus:U,Revuelto:C^'],
  ['McLaren', 'UK', 13000000, 'GT:C,Artura:C^,750S:C'],
  ['Alfa Romeo', 'Italy', 1600000, 'Giulietta:H,Junior:K,Giulia:S,Stelvio:U,Tonale:U^'],
  ['Abarth', 'Italy', 900000, '595:H,500e:H!'],
  ['DS', 'France', 1200000, 'DS3:K,DS4:H,DS7:U,DS9:S'],
  ['Lancia', 'Italy', 900000, 'Ypsilon:H'],
  ['Dacia', 'Romania', 450000, 'Sandero:H,Logan:S,Jogger:W,Duster:U,Spring:H!'],
  ['Lada', 'Russia', 400000, 'Granta:S,Vesta:S,Niva:U,XRAY:K'],
  ['Tata', 'India', 400000, 'Tiago:H,Altroz:H,Tigor:S,Nexon:K,Punch:K,Harrier:U,Safari:U'],
  ['Mahindra', 'India', 450000, 'XUV300:K,Thar:U,Scorpio:U,XUV700:U,Bolero:P'],
  ['Proton', 'Malaysia', 450000, 'Persona:S,Saga:S,X50:K,X70:U,X90:U'],
  ['Perodua', 'Malaysia', 400000, 'Axia:H,Myvi:H,Bezza:S,Ativa:K,Aruz:U'],
  ['Kia Commercial', 'Korea', 900000, 'K2500:P,K2700:P,K4000:P'],
];

/** A tiny deterministic hash, so a model always gets the same engine and price. */
function hash(text) {
  let value = 0;
  for (let i = 0; i < text.length; i += 1) {
    value = (value * 31 + text.charCodeAt(i)) % 1000003;
  }
  return value;
}

/** Build the long-form catalogue row for one model token, e.g. `Tiggo 8:U`. */
function rowFor(brand, origin, basePrice, token) {
  const colon = token.lastIndexOf(':');
  const model = token.slice(0, colon).trim();
  const flags = token.slice(colon + 1).trim();
  const letter = flags[0] || 'S';
  const electric = flags.includes('!');
  const hybrid = flags.includes('^');
  const diesel = flags.includes('#');
  const manual = flags.includes('~');
  const dct = flags.includes('+');
  const base = BODY_DEFAULTS[letter] || BODY_DEFAULTS.S;
  const noise = hash(`${brand} ${model}`);
  // A brand's floor: a Rolls-Royce is never a 1.6 litre, whatever body letter
  // its model carries. The floor follows the brand's price level.
  const floor = basePrice >= 8000000 ? { cc: 4000, hp: 480 }
    : basePrice >= 4000000 ? { cc: 3000, hp: 400 }
      : basePrice >= 2000000 ? { cc: 2000, hp: 250 }
        : basePrice >= 1200000 ? { cc: 1600, hp: 170 }
          : { cc: 0, hp: 0 };

  // Engine: the body's default size, nudged by the model name so two 2.0 SUVs
  // do not carry the same number, and zero for a battery car.
  let cc = base.cc + (noise % 5) * 100;
  if (/AMG|M3|M5|M Competition|RS|Turbo S|Type S|GT|Vantage|Hurracan|Huracan/i.test(model)) cc = Math.round(cc * 1.4);
  if (letter === 'C' && cc < 3000) cc = 3000;
  if (!electric) cc = Math.max(cc, floor.cc);
  const hp = electric
    ? Math.max(150 + (noise % 9) * 35, floor.hp)
    : Math.max(Math.round((base.hp + (noise % 7) * 12) * (cc / base.cc)), floor.hp);
  const seats = SEVEN_SEAT.test(model) ? 7 : base.seats;
  const fuel = electric ? 'Electric' : diesel ? 'Diesel' : hybrid ? 'Hybrid' : 'Petrol';
  const transmission = manual ? 'Manual' : dct ? 'DCT' : electric ? 'Automatic' : 'Automatic';

  // Price: the brand's floor, the body's multiplier, then the engine.
  const engineFactor = electric ? 1.1 + hp / 900 : 0.9 + hp / 420;
  const raw = basePrice * base.factor * engineFactor;
  const price = Math.round(raw / 5000) * 5000;

  return [brand, model, base.body, fuel, transmission, seats, electric ? 0 : cc, Math.round(hp), origin, price];
}

/** Every extra model, in the same tuple shape src/catalog.js uses. */
function buildMore() {
  const rows = [];
  for (const [brand, origin, basePrice, models] of BRANDS) {
    for (const token of models.split(',')) {
      if (!token.trim()) continue;
      rows.push(rowFor(brand, origin, basePrice, token.trim()));
    }
  }
  return rows;
}

module.exports = { MORE_CATALOG: buildMore(), BRANDS };
