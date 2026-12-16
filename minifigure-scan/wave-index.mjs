// Set numbers are factual identifiers. F1 car assortments are not figure waves.
// Official Series 30 figure names: https://www.lego.com/en-us/product/series-30-71054
// Historical index cross-check: https://bricksearch.app/series/ and https://brickthrift.com/minifigures/series
const numbered = [8683,8684,8803,8804,8805,8827,8831,8833,71000,71001,71002,71007,71008,71010,71011,71013,71018,71021,71025,71027,71029,71032,71034,71037,71045,71046,71048,71051,71052,71054];
const themed = [
 [71053,'Shrek'],[71050,'Spider-Man: Across the Spider-Verse'],[71047,'Dungeons & Dragons'],
 [71039,'Marvel Studios Series 2'],[71038,'Disney 100'],[71033,'The Muppets'],
 [71031,'Marvel Studios Series 1'],[71030,'Looney Tunes'],[71028,'Harry Potter Series 2'],
 [71026,'DC Super Heroes'],[71024,'Disney Series 2'],[71023,'The LEGO Movie 2'],
 [71022,'Harry Potter and Fantastic Beasts'],[71020,'The LEGO Batman Movie Series 2'],
 [71019,'The LEGO Ninjago Movie'],[71017,'The LEGO Batman Movie Series 1'],[71014,'DFB Football'],
 [71012,'Disney Series 1'],[71009,'The Simpsons Series 2'],[71005,'The Simpsons Series 1'],
 [71004,'The LEGO Movie'],[8909,'Team GB']
];
export const waves=[
 ...numbered.map((id,i)=>({id:String(id),name:'Series '+(i+1),group:'Numbered series'})).reverse(),
 ...themed.map(([id,name])=>({id:String(id),name,group:'Themed series'}))
];
export const series30=[
 'Cyber Samurai','Spring Elf','Champion Knight','Neo Drifter','Gondola Fan','Teddy Bear Fan',
 'Kaiju Crab Monster','Florist','Gameshow Host','Spa Customer','Treehouse Defender','Dog Agility Trainer'
];
