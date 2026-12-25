/** Wall sample, 8 ft wide. Layers run from outside (front) to inside (back). */
export const LAYERS = [
  { name: 'Weather coat', note: 'Textured exterior paint', mat: 'ext', t: 0.05 },
  { name: 'Exterior plaster', note: '20 mm cement plaster, two coats', mat: 'concrete', t: 0.12 },
  { name: 'Brick masonry', note: '230 mm (9 in) brickwork in cement mortar', mat: 'brick', t: 0.75 },
  { name: 'Interior plaster', note: '12 mm cement plaster', mat: 'roofTop', t: 0.1 },
  { name: 'Putty and primer', note: 'Two coats, sanded smooth', mat: 'ceiling', t: 0.05 },
  { name: 'Interior finish', note: 'Paint, or the finish you choose', mat: 'accent', t: 0.05 },
];
