'use strict';
// All makes and models are fictional originals. Add a row to add a car.
// [name, category, body, hp, Nm, kg, drive, topKmh, grip, downforce, price, colour, cylinders, turbo]
const CAR_ROWS = [
 ['Isar Sprint','Isar','coupe',453,550,1700,'RWD',285,1.08,0.35,0,'#1e6fd9',6,1],
 ['Isar Tourer Sport','Isar','sedan',503,650,1730,'RWD',290,1.12,0.40,42000,'#2fbf71',6,1],
 ['Isar Coupe Sport','Isar','coupe',510,650,1725,'RWD',290,1.13,0.42,48000,'#f2c200',6,1],
 ['Isar Autobahn','Isar','sedan',617,750,1940,'AWD',305,1.10,0.35,65000,'#26364d',8,1],
 ['Isar Grand','Isar','coupe',617,750,1960,'AWD',305,1.10,0.40,80000,'#6a1b2d',8,1],
 ['Isar Leichtbau','Isar','coupe',550,650,1625,'RWD',307,1.20,0.60,95000,'#d9dde2',6,1],
 ['Isar Werks GT','Isar','gt',480,500,1350,'RWD',295,1.30,1.20,120000,'#b9c4d0',8,0],
 ['Kestrel Talon','Supercar','super',710,770,1420,'RWD',341,1.25,0.90,160000,'#ff7a00',8,1],
 ['Kestrel Talon Longtail','Supercar','super',755,800,1340,'RWD',330,1.32,1.20,200000,'#ff3d2e',8,1],
 ['Kestrel Harrier','Supercar','super',740,800,1390,'RWD',332,1.28,1.05,185000,'#00b3a4',8,1],
 ['Kestrel Apex One','Supercar','hyper',903,980,1550,'RWD',350,1.38,1.60,420000,'#ffb000',8,1],
 ['Kestrel Merlin','Supercar','super',671,720,1500,'RWD',330,1.24,0.80,140000,'#8bd100',6,1],
 ['Scarlatti Corsa','Supercar','super',661,760,1475,'RWD',330,1.24,0.85,150000,'#d60a17',8,1],
 ['Scarlatti Fiamma','Supercar','super',710,770,1435,'RWD',340,1.27,0.95,175000,'#c3001a',8,1],
 ['Scarlatti Elettra','Supercar','super',986,800,1600,'AWD',340,1.32,1.10,330000,'#e11',8,1],
 ['Tauro Fulmine','Supercar','super',631,600,1420,'AWD',325,1.25,0.80,145000,'#7ad000',10,0],
 ['Tauro Colosso','Supercar','hyper',760,720,1575,'AWD',350,1.27,0.90,240000,'#f7d000',12,0],
 ['Tauro Rivolta','Supercar','hyper',1001,1060,1770,'AWD',350,1.32,1.10,390000,'#ff6200',12,0],
 ['Tauro Saetta','Supercar','hyper',807,760,1600,'AWD',355,1.30,1.00,360000,'#5a7d2a',12,0],
 ['Aurelion Imperator','Hypercar','hyper',1479,1600,1995,'AWD',420,1.28,0.90,900000,'#1540a8',16,1],
 ['Aurelion Bolt','Hypercar','gt',1578,1600,1450,'AWD',400,1.55,2.60,1200000,'#0a7cff',16,1],
 ['Nordvik Jester','Hypercar','hyper',1578,1500,1420,'RWD',440,1.38,1.60,1100000,'#e8e8e8',8,1],
 ['Nordvik Regent','Hypercar','hyper',1479,2000,1590,'RWD',410,1.32,1.20,850000,'#9a9ea6',8,1],
 ['Vento Aria','Hypercar','hyper',720,1000,1350,'RWD',370,1.34,1.30,620000,'#6d5b4b',12,1],
 ['Stahl Spire','Hypercar','hyper',875,1280,1675,'AWD',345,1.36,1.20,560000,'#c9ced6',8,0],
 ['Stahl Heckler RS','Stahl','rear',518,465,1450,'RWD',296,1.38,1.70,130000,'#35c44d',6,0],
 ['Stahl Heckler Turbo','Stahl','rear',640,800,1640,'AWD',330,1.26,0.60,135000,'#2b2f36',6,1],
 ['Stahl Heckler Fury','Stahl','rear',690,750,1470,'RWD',340,1.33,1.40,210000,'#f4f4f4',6,1],
 ['Stahl Volt S','Stahl','sedan',751,1050,2295,'AWD',260,1.18,0.40,110000,'#7fd4ff',0,0],
 ['Apex Junior','Formula','formula',180,250,570,'RWD',240,1.55,2.00,60000,'#e6007e',4,1],
 ['Apex Challenger','Formula','formula',620,570,720,'RWD',335,1.75,3.00,250000,'#00c2ff',6,1],
 ['Apex Vanguard','Formula','formula',1000,800,798,'RWD',350,1.95,4.20,750000,'#ff1e00',6,1],
 ['Kaze Raijin','Street','coupe',565,633,1750,'AWD',315,1.20,0.60,90000,'#8a8f99',6,1],
 ['Kaze Sakura','Street','coupe',247,275,1240,'RWD',250,1.02,0.20,9000,'#6b2fbf',4,1],
 ['Kaze Hayate','Street','coupe',382,500,1520,'RWD',263,1.10,0.30,35000,'#ffdd00',6,1],
 ['Kaze Kogane','Street','coupe',228,250,1270,'RWD',226,1.06,0.20,0,'#e53935',4,0],
 ['Kaze Tsubame Rotary','Street','coupe',276,314,1280,'RWD',255,1.08,0.30,18000,'#d32f2f',4,1],
 ['Bronco Stallion GT','Street','muscle',450,529,1750,'RWD',250,1.00,0.20,30000,'#0d47a1',8,0],
 ['Liberty Stingline','Street','super',495,637,1530,'RWD',312,1.18,0.55,70000,'#c62828',8,0],
 ['Ringwerk Zehn','Street','super',602,560,1595,'AWD',330,1.22,0.70,115000,'#455a64',10,0],
 ['Silberwind GT','Street','gt',577,700,1615,'RWD',318,1.18,0.70,105000,'#b0bec5',8,1],
 ['Brawler Hellion','Street','muscle',717,889,2015,'RWD',328,1.00,0.20,62000,'#4a148c',8,1],
 ['Highland Ranger 110','SUV','suv',395,550,2320,'AWD',210,1.02,0.15,55000,'#4a5d3a',6,1],
 ['Sovereign Vogue','SUV','suv',523,750,2500,'AWD',250,1.04,0.20,130000,'#14332b',8,1],
 ['Titan G63','SUV','suv',577,850,2560,'AWD',240,1.02,0.15,160000,'#2b2e33',8,1],
 ['Veloce Urus-S','SUV','suv',657,850,2200,'AWD',305,1.18,0.55,220000,'#d8b400',8,1],
 ['Nomad Trailhawk','SUV','suv',285,400,2100,'AWD',190,1.00,0.10,28000,'#c4621d',6,0],
 ['Regalia Ultra','SUV','suv',563,850,2660,'AWD',250,1.03,0.15,300000,'#4b1420',12,1],
];
const CARS = CAR_ROWS.map((r,i)=>({id:i,name:r[0],cat:r[1],body:r[2],hp:r[3],tq:r[4],mass:r[5],drive:r[6],top:r[7],grip:r[8],df:r[9],price:r[10],color:r[11],cyl:r[12],turbo:!!r[13]}));
// lookalikes are retired: ids stay the same so old saves still load
const KEEP=['Isar Sprint','Isar Tourer Sport','Isar Werks GT','Kestrel Talon','Kestrel Apex One','Scarlatti Fiamma','Tauro Fulmine','Tauro Rivolta','Aurelion Imperator','Aurelion Bolt','Nordvik Jester','Stahl Spire','Stahl Heckler RS','Stahl Volt S','Apex Junior','Apex Vanguard','Kaze Raijin','Kaze Kogane','Bronco Stallion GT'];
CARS.forEach(c=>c.gone=c.cat!=='SUV'&&!KEEP.includes(c.name));
const STARTERS = [0,35];
const byName = n => CARS.findIndex(c=>c.name===n);

const UPGRADES = {engine:'Engine',turbo:'Turbo',transmission:'Transmission',suspension:'Suspension',brakes:'Brakes',tyres:'Tyre compound',aero:'Aerodynamics'};
const upgradeCost = (car,lvl) => Math.round((2000+Math.max(car.price,15000)*0.025)*(lvl+1));

const COSMETICS = {
 finish:['Gloss','Metallic','Matte','Pearl'], livery:['None','Twin stripes','Racing','Side flash','Geometric','Gradient','Camo','Two-tone','Carbon hood','Race number'],
 accent:['Auto','White','Black','Red','Orange','Yellow','Lime','Cyan'],
 decal:['None','Velocity X','Flames','Lightning','Chequers','Sponsor pack','Race 27','Slash'], wheels:['Five spoke','Multi spoke','Turbofan','Split six','Deep dish','Mesh','Aero blade'],
 rimColor:['Silver','Black','Gold','Bronze','Red'], tyreType:['Street','Sport','Slick','Off-road'],
 spoiler:['Stock','None','Lip','Wing','GT wing'], kit:['Stock','Sport','Widebody'], splitter:['No','Yes'], diffuser:['No','Yes'],
 exhaust:['Stock','Stack','Sport','Race','Side pipes'], height:['Low','Standard','Raised'], tint:['Clear','Smoke','Limo'], interior:['Black','Tan','Red','White','Blue'],
 neon:['Off','On'], neonColor:['Red','Blue','Green','Purple','Pink','Cyan','White','Orange','Yellow'], neonBright:['Low','Medium','High'], neonSpread:['Tight','Normal','Wide']
};
const COSMETIC_NAMES = {neon:'Underglow',neonColor:'Neon colour',neonBright:'Brightness',neonSpread:'Glow spread',finish:'Finish',livery:'Livery',accent:'Livery colour',decal:'Decals',wheels:'Wheels',rimColor:'Wheel colour',tyreType:'Tyre type',spoiler:'Spoiler',kit:'Body kit',splitter:'Front splitter',diffuser:'Rear diffuser',exhaust:'Exhaust',height:'Suspension height',tint:'Window tint',interior:'Interior'};
const PAINTS = ['#d60a17','#ff7a00','#ffd200','#2fbf71','#00b3a4','#1e6fd9','#26364d','#6b2fbf','#e6007e','#f4f4f4','#8a8f99','#111317'];

const CAREER = [
 {name:'Rookie Sprint',track:'city',laps:2,ai:3,diff:0,prize:8000,cls:[0,450]},
 {name:'Dune Dash',track:'dunes',laps:2,ai:3,diff:0,prize:10000,cls:[0,500]},
 {name:'Club Circuit Cup',track:'apex',laps:3,ai:5,diff:0,prize:14000,cls:[0,550]},
 {name:'Serpent Pass Duel',track:'pass',laps:2,ai:3,diff:1,prize:22000,cls:[0,650]},
 {name:'Neon Midnight',track:'city',laps:3,ai:5,diff:1,prize:30000,cls:[0,750]},
 {name:'Azure Coast Run',track:'coast',laps:1,ai:5,diff:1,prize:45000,cls:[0,850]},
 {name:'Supercar Series',track:'apex',laps:4,ai:7,diff:1,prize:70000,cls:[400,1100]},
 {name:'Grand Tour Masters',track:'tour',laps:1,ai:7,diff:2,prize:140000,cls:[500,1700]},
];
