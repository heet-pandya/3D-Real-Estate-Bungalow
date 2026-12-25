// The collection. All sizes in feet. x: left to right seen from the road. y: front (road) to back.
// room: [id, name, type, x1, y1, x2, y2, exteriorCladding?]   door: [roomA, roomB, 's' | 'm' | 'e', 'door' | 'slide']
// out: [room, side] is a wide sliding opening to the garden.   mirror: facing drawn as a mirror image of another facing.
import { PLANS } from './plans.js';

const sea = {
  ground: {
    rooms: [
      ['utility', 'Utility & store', 'utility', 0, 0, 15, 6, 'stone'], ['kitchen', 'Kitchen', 'kitchen', 0, 6, 15, 16],
      ['foyer', 'Entrance gallery', 'foyer', 15, 0, 25, 28, 'wood'], ['study', 'Study', 'study', 25, 0, 42, 14],
      ['pooja', 'Pooja', 'pooja', 42, 0, 52, 14, 'stone'], ['stair', 'Stair hall', 'stair', 0, 16, 15, 28],
      ['dining', 'Dining', 'dining', 25, 14, 52, 28], ['pbath', "Parents' bath", 'bath', 0, 28, 9, 34], ['powder', 'Powder', 'powder', 9, 28, 20, 34],
      ['parents', "Parents' bedroom", 'bed', 0, 34, 20, 50], ['living', 'Sea-view living', 'living', 20, 28, 52, 43], ['sitout', 'Sea verandah', 'sitout', 20, 43, 52, 50],
    ],
    open: [['foyer', 'dining'], ['dining', 'living'], ['foyer', 'living'], ['stair', 'foyer']],
    doors: [['kitchen', 'foyer', 'm'], ['utility', 'kitchen', 'e'], ['foyer', 'study', 's'], ['pooja', 'dining', 'm'], ['foyer', 'powder', 'm'],
      ['parents', 'living', 's'], ['pbath', 'parents', 's'], ['living', 'sitout', 'm', 'slide']],
  },
  first: {
    rooms: [
      ['bed2', 'Bedroom 2', 'bed', 0, 0, 15, 16, 'wood'], ['bath2', 'Bath 2', 'bath', 15, 0, 24, 9, 'wood'], ['terrace', 'Morning terrace', 'terrace', 24, 0, 52, 9],
      ['lounge', 'Family lounge', 'lounge', 15, 9, 40, 28], ['gym', 'Yoga room', 'gym', 40, 9, 52, 18], ['bath3', 'Bath 3', 'bath', 40, 18, 52, 28],
      ['stair', 'Stair hall', 'stair', 0, 16, 15, 28], ['master', 'Sea-view master', 'bed', 0, 28, 20, 44], ['dresser', 'Dresser', 'dresser', 20, 28, 28, 34],
      ['mbath', 'Master bath', 'bath', 20, 34, 28, 44], ['library', 'Reading corner', 'library', 28, 28, 38, 44], ['bed3', 'Bedroom 3', 'bed', 38, 28, 52, 44],
      ['balcony', 'Sea balcony', 'balcony', 0, 44, 52, 50],
    ],
    open: [['stair', 'lounge'], ['lounge', 'library']],
    doors: [['bed2', 'lounge', 'm'], ['bed2', 'bath2', 's'], ['lounge', 'terrace', 'm', 'slide'], ['lounge', 'gym', 'm'], ['bed3', 'bath3', 'e'], ['lounge', 'master', 'm'],
      ['master', 'dresser', 'm'], ['master', 'mbath', 'e'], ['library', 'bed3', 's'], ['library', 'balcony', 'm', 'slide'], ['master', 'balcony', 'm', 'slide'], ['bed3', 'balcony', 'm', 'slide']],
  },
};
const celebrity = {
  ground: {
    rooms: [
      ['utility', 'Utility & store', 'utility', 0, 0, 16, 7, 'stone'], ['kitchen', 'Kitchen', 'kitchen', 0, 7, 16, 20], ['foyer', 'Grand entrance', 'foyer', 16, 0, 28, 20, 'stone'],
      ['living', 'Formal living', 'living', 28, 0, 50, 20], ['pooja', 'Pooja', 'pooja', 50, 0, 60, 11, 'stone'], ['sitout', 'Garden sit-out', 'sitout', 50, 11, 60, 20],
      ['stair', 'Stair hall', 'stair', 0, 20, 16, 33], ['dining', 'Dining', 'dining', 16, 20, 42, 33], ['family', 'Family living', 'lounge', 42, 20, 60, 38],
      ['parents', "Parents' suite", 'bed', 0, 33, 16, 56], ['lift', 'Lift', 'lift', 16, 33, 23, 40], ['powder', 'Powder', 'powder', 23, 33, 32, 40], ['gallery', 'Art gallery', 'passage', 32, 33, 42, 40],
      ['pdress', "Parents' dresser", 'dresser', 16, 40, 25, 47], ['pbath', "Parents' bath", 'bath', 16, 47, 25, 56], ['theatre', 'Home theatre', 'theatre', 25, 40, 42, 56], ['bar', 'Bar and games', 'bar', 42, 38, 60, 56],
    ],
    open: [['foyer', 'living'], ['foyer', 'dining'], ['living', 'dining'], ['living', 'family'], ['stair', 'dining'], ['dining', 'family'], ['dining', 'gallery'], ['gallery', 'family'], ['family', 'bar']],
    doors: [['utility', 'kitchen', 'e'], ['kitchen', 'foyer', 'm'], ['stair', 'parents', 'e'], ['dining', 'lift', 'm'], ['dining', 'powder', 'm'], ['gallery', 'theatre', 'm'],
      ['parents', 'pdress', 'm'], ['parents', 'pbath', 'm'], ['living', 'pooja', 'm'], ['living', 'sitout', 'm', 'slide']],
    out: [['bar', 'back']],
  },
  first: {
    rooms: [
      ['bed2', 'Bedroom 2', 'bed', 0, 0, 16, 20, 'wood'], ['bath2', 'Bath 2', 'bath', 16, 0, 25, 10, 'stone'], ['library', 'Reading corner', 'library', 16, 10, 25, 20],
      ['balcony', 'Front balcony', 'balcony', 25, 0, 60, 6], ['study', 'Private office', 'study', 25, 6, 44, 20, 'wood'], ['bed4', 'Bedroom 4', 'bed', 44, 6, 60, 20, 'wood'],
      ['stair', 'Stair hall', 'stair', 0, 20, 16, 33], ['lounge', 'Family lounge', 'lounge', 16, 20, 48, 33], ['bath4', 'Bath 4', 'bath', 48, 20, 60, 27], ['bath3', 'Bath 3', 'bath', 48, 27, 60, 33],
      ['master', 'Master suite', 'bed', 0, 33, 16, 56], ['lift', 'Lift', 'lift', 16, 33, 23, 40], ['dresser', 'Dresser', 'dresser', 16, 40, 23, 48], ['mbath', 'Master bath', 'bath', 16, 48, 23, 56],
      ['gallery', 'Gallery', 'passage', 23, 33, 44, 42], ['gym', 'Private gym', 'gym', 23, 42, 44, 56], ['bed3', 'Bedroom 3', 'bed', 44, 33, 60, 56],
    ],
    open: [['library', 'lounge'], ['stair', 'lounge'], ['lounge', 'gallery']],
    doors: [['bed2', 'stair', 'e'], ['bed2', 'bath2', 's'], ['study', 'lounge', 'm'], ['study', 'balcony', 'm', 'slide'], ['bed4', 'balcony', 'm', 'slide'], ['bed4', 'lounge', 's'], ['bed4', 'bath4', 'e'],
      ['bed3', 'bath3', 'e'], ['bed3', 'gallery', 'm'], ['lift', 'lounge', 'm'], ['gym', 'gallery', 'm'], ['stair', 'master', 'e'], ['master', 'dresser', 'm'], ['master', 'mbath', 'm']],
  },
  second: {
    rooms: [
      ['study', 'Music room', 'study', 0, 0, 16, 20, 'wood'], ['library', 'Reading corner', 'library', 16, 0, 28, 20], ['terrace', 'Sky terrace', 'terrace', 28, 0, 60, 20],
      ['stair', 'Stair hall', 'stair', 0, 20, 16, 33], ['lounge', 'Sky lounge', 'lounge', 16, 20, 44, 33], ['terrace2', 'Sunset terrace', 'terrace', 44, 20, 60, 56],
      ['bed5', 'Guest suite', 'bed', 0, 33, 16, 56], ['lift', 'Lift', 'lift', 16, 33, 23, 40], ['bath5', 'Guest bath', 'bath', 16, 40, 23, 50], ['dress5', 'Guest dresser', 'dresser', 16, 50, 23, 56], ['skybar', 'Sky bar', 'bar', 23, 33, 44, 56],
    ],
    open: [['library', 'lounge'], ['stair', 'lounge'], ['lounge', 'skybar'], ['terrace', 'terrace2']],
    doors: [['study', 'library', 'm'], ['lift', 'lounge', 'm'], ['stair', 'bed5', 'e'], ['bed5', 'bath5', 'm'], ['bed5', 'dress5', 'm'], ['lounge', 'terrace', 'm', 'slide'], ['lounge', 'terrace2', 'm', 'slide'], ['skybar', 'terrace2', 'm', 'slide']],
  },
};
const farm = {
  ground: {
    rooms: [
      ['utility', 'Store & utility', 'utility', 0, 0, 18, 7], ['kitchen', 'Farm kitchen', 'kitchen', 0, 7, 18, 25], ['verandah', 'Front verandah', 'verandah', 18, 0, 60, 9], ['pooja', 'Pooja', 'pooja', 60, 0, 72, 9],
      ['study', 'Study', 'study', 18, 9, 30, 18], ['foyer', 'Entrance', 'foyer', 30, 9, 42, 18], ['powder', 'Powder & wash', 'powder', 42, 9, 54, 18], ['living', 'Living', 'living', 54, 9, 72, 29],
      ['passN', 'North gallery', 'passage', 18, 18, 54, 23], ['passL', 'Court gallery', 'passage', 18, 23, 24, 40], ['court', 'Open courtyard', 'court', 24, 23, 48, 40], ['passR', 'Garden gallery', 'passage', 48, 23, 54, 40],
      ['mbath', 'Master bath', 'bath', 0, 25, 18, 34], ['master', 'Master bedroom', 'bed', 0, 34, 18, 54], ['bath3', 'Bath 3', 'bath', 54, 29, 72, 35], ['bed3', 'Bedroom 3', 'bed', 54, 35, 72, 54],
      ['dining', 'Dining', 'dining', 18, 40, 34, 54], ['bath2', 'Bath 2', 'bath', 34, 40, 41, 54], ['bed2', 'Bedroom 2', 'bed', 41, 40, 54, 54],
    ],
    open: [['foyer', 'passN'], ['passN', 'passL'], ['passN', 'passR'], ['passN', 'living'], ['living', 'passR'], ['passL', 'dining'], ['passN', 'court'], ['passL', 'court'], ['passR', 'court']],
    doors: [['utility', 'kitchen', 'e'], ['kitchen', 'passN', 'm'], ['study', 'foyer', 'm'], ['powder', 'foyer', 'm'], ['pooja', 'living', 'm'], ['master', 'passL', 'm'], ['mbath', 'master', 'e'],
      ['dining', 'court', 'm', 'slide'], ['bath2', 'bed2', 'm'], ['bed2', 'passR', 'm'], ['bed3', 'passR', 'm'], ['bath3', 'bed3', 'm'], ['living', 'verandah', 'm', 'slide']],
    out: [['dining', 'back']],
  },
};
const europe = {
  ground: {
    rooms: [
      ['garage', 'Two-car garage', 'garage', 0, 0, 22, 22], ['porch', 'Porch', 'verandah', 22, 0, 34, 6], ['foyer', 'Entrance hall', 'foyer', 22, 6, 34, 22], ['living', 'Living', 'living', 34, 0, 54, 22, 'stone'],
      ['pooja', 'Pooja', 'pooja', 54, 0, 64, 10], ['study', 'Study', 'study', 54, 10, 64, 22], ['stair', 'Stair hall', 'stair', 0, 22, 16, 34], ['dining', 'Dining', 'dining', 16, 22, 44, 34],
      ['utility', 'Utility & store', 'utility', 44, 22, 64, 28], ['parents', "Parents' bedroom", 'bed', 0, 34, 18, 50], ['powder', 'Powder', 'powder', 18, 34, 26, 40], ['pbath', "Parents' bath", 'bath', 18, 40, 26, 50],
      ['family', 'Garden room', 'lounge', 26, 34, 44, 50], ['kitchen', 'Family kitchen', 'kitchen', 44, 28, 64, 50],
    ],
    open: [['foyer', 'living'], ['foyer', 'dining'], ['living', 'dining'], ['stair', 'dining'], ['dining', 'family'], ['family', 'kitchen']],
    doors: [['garage', 'foyer', 'e'], ['pooja', 'living', 'm'], ['study', 'living', 'm'], ['utility', 'kitchen', 'e'], ['dining', 'powder', 'm'], ['stair', 'parents', 'e'], ['parents', 'pbath', 'm']],
    out: [['family', 'back']],
  },
  first: {
    rooms: [
      ['bed2', 'Bedroom 2', 'bed', 0, 0, 14, 22], ['bath2', 'Bath 2', 'bath', 14, 0, 22, 12], ['dress2', 'Dresser', 'dresser', 14, 12, 22, 22], ['library', 'Reading gallery', 'library', 22, 0, 34, 22],
      ['bed4', 'Bedroom 4', 'bed', 34, 0, 50, 22], ['bath4', 'Bath 4', 'bath', 50, 0, 64, 9], ['study', 'Hobby room', 'study', 50, 9, 64, 22], ['stair', 'Stair hall', 'stair', 0, 22, 16, 34],
      ['lounge', 'Family lounge', 'lounge', 16, 22, 44, 34], ['bath3', 'Bath 3', 'bath', 44, 22, 64, 28], ['master', 'Master bedroom', 'bed', 0, 34, 20, 50], ['dresser', 'Master dresser', 'dresser', 20, 34, 30, 42],
      ['mbath', 'Master bath', 'bath', 20, 42, 30, 50], ['play', "Children's study", 'study', 30, 34, 44, 50], ['bed3', 'Bedroom 3', 'bed', 44, 28, 64, 50],
    ],
    open: [['library', 'lounge'], ['stair', 'lounge']],
    doors: [['bed2', 'stair', 'e'], ['bed2', 'bath2', 'm'], ['bed2', 'dress2', 'm'], ['bed4', 'lounge', 'm'], ['bed4', 'bath4', 'm'], ['bed4', 'study', 'm'], ['stair', 'master', 'e'], ['master', 'dresser', 'm'],
      ['master', 'mbath', 'm'], ['lounge', 'play', 'm'], ['lounge', 'bed3', 'm'], ['bath3', 'bed3', 'e']],
  },
};

// ---------- south-facing plans. West is their mirror image. ----------
// From the road: the south-west is front left, the north-east is back right.
const seaS = {
  ground: {
    rooms: [
      ['parents', "Parents' bedroom", 'bed', 0, 0, 15, 11, 'stone'], ['pbath', "Parents' bath", 'bath', 0, 11, 9, 16], ['powder', 'Powder', 'powder', 9, 11, 15, 16],
      ['foyer', 'Entrance gallery', 'foyer', 15, 0, 25, 28, 'wood'], ['office', 'Home office', 'study', 25, 0, 37, 14], ['utility', 'Utility & store', 'utility', 37, 0, 52, 5, 'stone'],
      ['kitchen', 'Kitchen', 'kitchen', 37, 5, 52, 14], ['stair', 'Stair hall', 'stair', 0, 16, 15, 28], ['dining', 'Dining', 'dining', 25, 14, 52, 28],
      ['family', 'Family room', 'lounge', 0, 28, 14, 43], ['living', 'Sea-view living', 'living', 14, 28, 42, 43], ['library', 'Reading room', 'library', 42, 28, 52, 38],
      ['pooja', 'Pooja', 'pooja', 42, 38, 52, 50], ['sitout', 'Sea verandah', 'sitout', 0, 43, 42, 50],
    ],
    open: [['foyer', 'dining'], ['dining', 'living'], ['foyer', 'living'], ['stair', 'foyer']],
    doors: [['parents', 'foyer', 'm'], ['pbath', 'parents', 'm'], ['powder', 'foyer', 'm'], ['office', 'foyer', 's'], ['kitchen', 'dining', 'm'], ['utility', 'kitchen', 'e'],
      ['family', 'living', 'm'], ['library', 'dining', 'm'], ['pooja', 'living', 'm'], ['living', 'sitout', 'm', 'slide']],
  },
  first: {
    rooms: [
      ['master', 'Master bedroom', 'bed', 0, 0, 15, 16, 'wood'], ['mbath', 'Master bath', 'bath', 15, 0, 25, 9, 'wood'], ['gym', 'Yoga room', 'gym', 25, 0, 40, 9],
      ['study', 'Study', 'study', 40, 0, 52, 14, 'stone'], ['lounge', 'Family lounge', 'lounge', 15, 9, 40, 28], ['library', 'Reading corner', 'library', 40, 14, 52, 28],
      ['stair', 'Stair hall', 'stair', 0, 16, 15, 28], ['bed2', 'Sea-view bedroom 2', 'bed', 0, 28, 18, 44], ['bath2', 'Bath 2', 'bath', 18, 28, 26, 36],
      ['bath3', 'Bath 3', 'bath', 18, 36, 26, 44], ['bed3', 'Sea-view bedroom 3', 'bed', 26, 28, 40, 44], ['terrace', 'Sea terrace', 'terrace', 40, 28, 52, 50],
      ['balcony', 'Sea balcony', 'balcony', 0, 44, 40, 50],
    ],
    open: [['stair', 'lounge'], ['lounge', 'library']],
    doors: [['master', 'lounge', 'm'], ['master', 'mbath', 'm'], ['gym', 'lounge', 'm'], ['study', 'lounge', 'm'], ['bed2', 'stair', 'e'], ['bed2', 'bath2', 'm'], ['lounge', 'bed3', 'm'],
      ['bed3', 'bath3', 'm'], ['library', 'terrace', 'm', 'slide'], ['bed3', 'balcony', 'm', 'slide'], ['bed2', 'balcony', 'm', 'slide']],
  },
};
const celebrityS = {
  ground: {
    rooms: [
      ['pbath', "Parents' bath", 'bath', 0, 0, 8, 6, 'stone'], ['pdress', "Parents' dresser", 'dresser', 8, 0, 16, 6, 'stone'], ['parents', "Parents' suite", 'bed', 0, 6, 16, 20],
      ['foyer', 'Grand entrance', 'foyer', 16, 0, 28, 20, 'stone'], ['living', 'Formal living', 'living', 28, 0, 46, 20], ['utility', 'Utility & store', 'utility', 46, 0, 60, 6, 'stone'],
      ['kitchen', 'Kitchen', 'kitchen', 46, 6, 60, 20], ['stair', 'Stair hall', 'stair', 0, 20, 16, 33], ['dining', 'Dining', 'dining', 16, 20, 42, 33],
      ['family', 'Family living', 'lounge', 42, 20, 60, 44], ['theatre', 'Home theatre', 'theatre', 0, 33, 16, 56], ['lift', 'Lift', 'lift', 16, 33, 23, 40],
      ['powder', 'Powder', 'powder', 23, 33, 32, 40], ['gallery', 'Art gallery', 'passage', 32, 33, 42, 40], ['bar', 'Bar and games', 'bar', 16, 40, 42, 56],
      ['sitout', 'Garden sit-out', 'sitout', 42, 44, 50, 56], ['pooja', 'Pooja', 'pooja', 50, 44, 60, 56],
    ],
    open: [['foyer', 'living'], ['foyer', 'dining'], ['living', 'dining'], ['living', 'family'], ['stair', 'dining'], ['dining', 'family'], ['dining', 'gallery'], ['gallery', 'family'], ['gallery', 'bar']],
    doors: [['parents', 'foyer', 'm'], ['parents', 'pbath', 'm'], ['parents', 'pdress', 'm'], ['kitchen', 'family', 'm'], ['utility', 'kitchen', 'e'], ['stair', 'theatre', 'e'],
      ['dining', 'lift', 'm'], ['dining', 'powder', 'm'], ['family', 'pooja', 'm'], ['family', 'sitout', 'm', 'slide']],
    out: [['bar', 'back']],
  },
  first: {
    rooms: [
      ['master', 'Master suite', 'bed', 0, 0, 16, 20, 'wood'], ['mbath', 'Master bath', 'bath', 16, 0, 25, 10, 'stone'], ['dresser', 'Dresser', 'dresser', 16, 10, 25, 20],
      ['balcony', 'Front balcony', 'balcony', 25, 0, 60, 6], ['study', 'Private office', 'study', 25, 6, 44, 20, 'wood'], ['bed4', 'Bedroom 4', 'bed', 44, 6, 60, 20, 'wood'],
      ['stair', 'Stair hall', 'stair', 0, 20, 16, 33], ['lounge', 'Family lounge', 'lounge', 16, 20, 48, 33], ['bath4', 'Bath 4', 'bath', 48, 20, 60, 27], ['bath3', 'Bath 3', 'bath', 48, 27, 60, 33],
      ['bed2', 'Bedroom 2', 'bed', 0, 33, 16, 56], ['lift', 'Lift', 'lift', 16, 33, 23, 40], ['dress2', 'Dresser 2', 'dresser', 16, 40, 23, 48], ['bath2', 'Bath 2', 'bath', 16, 48, 23, 56],
      ['gallery', 'Gallery', 'passage', 23, 33, 44, 42], ['gym', 'Private gym', 'gym', 23, 42, 44, 56], ['bed3', 'Bedroom 3', 'bed', 44, 33, 60, 56],
    ],
    open: [['stair', 'lounge'], ['lounge', 'gallery']],
    doors: [['master', 'stair', 'e'], ['master', 'mbath', 's'], ['master', 'dresser', 'm'], ['study', 'lounge', 'm'], ['study', 'balcony', 'm', 'slide'], ['bed4', 'balcony', 'm', 'slide'], ['bed4', 'lounge', 's'],
      ['bed4', 'bath4', 'e'], ['bed3', 'bath3', 'e'], ['bed3', 'gallery', 'm'], ['lift', 'lounge', 'm'], ['gym', 'gallery', 'm'], ['stair', 'bed2', 'e'], ['bed2', 'dress2', 'm'], ['bed2', 'bath2', 'm']],
  },
  second: {
    rooms: [
      ['study', 'Music room', 'study', 0, 0, 16, 20, 'wood'], ['library', 'Reading corner', 'library', 16, 0, 28, 20], ['terrace2', 'South terrace', 'terrace', 28, 0, 60, 20],
      ['stair', 'Stair hall', 'stair', 0, 20, 16, 33], ['lounge', 'Sky lounge', 'lounge', 16, 20, 44, 33], ['terrace', 'Sky terrace', 'terrace', 44, 20, 60, 56],
      ['bed5', 'Guest suite', 'bed', 0, 33, 16, 56], ['lift', 'Lift', 'lift', 16, 33, 23, 40], ['bath5', 'Guest bath', 'bath', 16, 40, 23, 50], ['dress5', 'Guest dresser', 'dresser', 16, 50, 23, 56], ['skybar', 'Sky bar', 'bar', 23, 33, 44, 56],
    ],
    open: [['library', 'lounge'], ['stair', 'lounge'], ['lounge', 'skybar'], ['terrace', 'terrace2']],
    doors: [['study', 'library', 'm'], ['lift', 'lounge', 'm'], ['stair', 'bed5', 'e'], ['bed5', 'bath5', 'm'], ['bed5', 'dress5', 'm'], ['lounge', 'terrace2', 'm', 'slide'], ['lounge', 'terrace', 'm', 'slide'], ['skybar', 'terrace', 'm', 'slide']],
  },
};
const farmS = {
  ground: {
    rooms: [
      ['master', 'Master bedroom', 'bed', 0, 0, 18, 23], ['mbath', 'Master bath', 'bath', 0, 23, 18, 31], ['kitchen', 'Farm kitchen', 'kitchen', 0, 31, 18, 47], ['utility', 'Store & utility', 'utility', 0, 47, 18, 54],
      ['verandah', 'Front verandah', 'verandah', 18, 0, 60, 9], ['bath3', 'Bath 3', 'bath', 60, 0, 72, 9], ['study', 'Study', 'study', 18, 9, 30, 18], ['foyer', 'Entrance', 'foyer', 30, 9, 42, 18],
      ['powder', 'Powder & wash', 'powder', 42, 9, 54, 18], ['bed3', 'Bedroom 3', 'bed', 54, 9, 72, 24], ['passN', 'South gallery', 'passage', 18, 18, 54, 23], ['passL', 'Court gallery', 'passage', 18, 23, 24, 40],
      ['court', 'Open courtyard', 'court', 24, 23, 48, 40], ['passR', 'Garden gallery', 'passage', 48, 23, 54, 40], ['bath2', 'Bath 2', 'bath', 54, 24, 72, 30], ['bed2', 'Bedroom 2', 'bed', 54, 30, 72, 40],
      ['dining', 'Dining', 'dining', 18, 40, 34, 54], ['living', 'Living', 'living', 34, 40, 60, 54], ['pooja', 'Pooja', 'pooja', 60, 40, 72, 54],
    ],
    open: [['foyer', 'passN'], ['passN', 'passL'], ['passN', 'passR'], ['passL', 'dining'], ['passR', 'living'], ['passN', 'court'], ['passL', 'court'], ['passR', 'court']],
    doors: [['master', 'passN', 'm'], ['mbath', 'master', 'm'], ['kitchen', 'passL', 'm'], ['kitchen', 'dining', 'm'], ['utility', 'kitchen', 'e'], ['study', 'foyer', 'm'], ['powder', 'foyer', 'm'],
      ['bed3', 'passN', 'm'], ['bath3', 'bed3', 'm'], ['bed2', 'passR', 'm'], ['bath2', 'bed2', 'm'], ['pooja', 'living', 'm'], ['dining', 'court', 'm', 'slide']],
    out: [['living', 'back'], ['dining', 'back']],
  },
};
const europeS = {
  ground: {
    rooms: [
      ['garage', 'Two-car garage', 'garage', 0, 0, 22, 22], ['porch', 'Porch', 'verandah', 22, 0, 34, 6], ['foyer', 'Entrance hall', 'foyer', 22, 6, 34, 22], ['living', 'Living', 'living', 34, 0, 50, 22, 'stone'],
      ['kitchen', 'Family kitchen', 'kitchen', 50, 0, 64, 22], ['stair', 'Stair hall', 'stair', 0, 22, 16, 34], ['dining', 'Dining', 'dining', 16, 22, 44, 34], ['utility', 'Utility & store', 'utility', 44, 22, 54, 34],
      ['study', 'Study', 'study', 54, 22, 64, 38], ['parents', "Parents' bedroom", 'bed', 0, 34, 18, 50], ['powder', 'Powder', 'powder', 18, 34, 26, 40], ['pbath', "Parents' bath", 'bath', 18, 40, 26, 50],
      ['family', 'Garden room', 'lounge', 26, 34, 54, 50], ['pooja', 'Pooja', 'pooja', 54, 38, 64, 50],
    ],
    open: [['foyer', 'living'], ['foyer', 'dining'], ['living', 'dining'], ['stair', 'dining'], ['dining', 'family']],
    doors: [['garage', 'foyer', 'e'], ['kitchen', 'living', 'm'], ['utility', 'kitchen', 'm'], ['study', 'family', 'm'], ['pooja', 'family', 'm'], ['dining', 'powder', 'm'], ['stair', 'parents', 'e'], ['parents', 'pbath', 'm']],
    out: [['family', 'back']],
  },
  first: {
    rooms: [
      ['master', 'Master bedroom', 'bed', 0, 0, 14, 22], ['mbath', 'Master bath', 'bath', 14, 0, 22, 12], ['dresser', 'Master dresser', 'dresser', 14, 12, 22, 22], ['library', 'Reading gallery', 'library', 22, 0, 34, 22],
      ['bed4', 'Bedroom 4', 'bed', 34, 0, 50, 22], ['bath4', 'Bath 4', 'bath', 50, 0, 64, 9], ['study', 'Hobby room', 'study', 50, 9, 64, 22], ['stair', 'Stair hall', 'stair', 0, 22, 16, 34],
      ['lounge', 'Family lounge', 'lounge', 16, 22, 44, 34], ['bath3', 'Bath 3', 'bath', 44, 22, 64, 28], ['bed2', 'Bedroom 2', 'bed', 0, 34, 20, 50], ['dress2', 'Dresser', 'dresser', 20, 34, 30, 42],
      ['bath2', 'Bath 2', 'bath', 20, 42, 30, 50], ['play', "Children's study", 'study', 30, 34, 44, 50], ['bed3', 'Bedroom 3', 'bed', 44, 28, 64, 50],
    ],
    open: [['library', 'lounge'], ['stair', 'lounge']],
    doors: [['master', 'stair', 'e'], ['master', 'mbath', 'm'], ['master', 'dresser', 'm'], ['bed4', 'lounge', 'm'], ['bed4', 'bath4', 'm'], ['bed4', 'study', 'm'], ['stair', 'bed2', 'e'], ['bed2', 'dress2', 'm'],
      ['bed2', 'bath2', 'm'], ['lounge', 'play', 'm'], ['lounge', 'bed3', 'm'], ['bath3', 'bed3', 'e']],
  },
};

const two = { N: { mirror: 'E' }, W: { mirror: 'S' } };
export const ORDER = ['garden', 'sea', 'celebrity', 'farm', 'europe'];
export const HOMES = {
  garden: {
    name: 'Garden Bungalow', place: 'City gated community', bhk: '4 BHK', W: 40, D: 50, floors: ['ground', 'first'], facings: PLANS, k: 1,
    line: 'The home most families ask for first. Pooja in the north-east, parents on the ground floor, a terrace that catches the morning.',
    points: ['All four facings drawn', 'Pooja and terrace to the north-east', 'Lawn, pool and covered entrance'],
    plot: { side: 5, front: 18.7, back: 12 }, site: 'street', hero: { az: 0.46, el: 0.085, r: 122, ty: 10.5, tod: 2 },
    style: { ext: 0xf3efe7, stone: ['stone', [1.02, 1, 0.95]], wood: 0xffffff, frame: 0x23282b, over: 1.8, paint: 0x8e1f1a },
    story: { land: 'A fifty by eighty foot plot on a quiet internal road, with the park across from the gate and the city beyond the wall.', plan: 'Forty feet by fifty, on a fifty by eighty plot. Every wall, door and window in this drawing is the one you will see built.', up: 'Three bedrooms share one lounge. The open terrace takes the corner with the best morning light.', skin: 'Stone at the base, timber where you touch it, and deep roof edges that shade the glass.' },
  },
  sea: {
    name: 'Sea Villa', place: 'Sea-facing enclave', bhk: '4 BHK', W: 52, D: 50, floors: ['ground', 'first'], facings: { E: sea, S: seaS, ...two }, k: 1.12,
    line: 'You arrive from the road and walk straight through to the water. Living, master and a full-width balcony all face the sea.',
    points: ['Three rooms and a verandah on the sea', 'Pool deck above the beach', 'Yoga room to the north-east'],
    plot: { side: 6, front: 18, back: 34 }, site: 'sea', deck: 22, hero: { az: 1.86, el: 0.12, r: 128, ty: 7, tz: -30, tod: 1.93, sx: 0.02 }, front: { el: 0.08, r: 124, ty: 11 },
    style: { ext: 0xfbfaf6, stone: ['stone', [1.2, 1.17, 1.1]], wood: 0xf3e2cc, frame: 0x3a3f42, over: 2.8, glass: 1.3, paint: 0xe9ecee },
    story: { land: 'Sixty-four feet of beach. The road is behind you, and nothing stands between the plot and the water.', plan: 'The road is on one side and the sea is on the other. The plan opens a clear line between them.', up: 'The master and Bedroom 3 share a fifty-two foot balcony. The lounge looks through to the horizon.', skin: 'White lime plaster, pale timber and wide glass. Deep overhangs keep the afternoon sun off the floor.' },
  },
  celebrity: {
    name: 'Celebrity Residence', place: 'Private city address', bhk: '6 BHK', W: 60, D: 56, floors: ['ground', 'first', 'second'], facings: { E: celebrity, S: celebrityS, ...two }, k: 1.4,
    line: 'Three storeys built for hosting and for privacy. Theatre, bar and pool below, family rooms above, a sky lounge on top.',
    points: ['Lift to every floor', 'Home theatre, gym and two bars', 'Two roof terraces and a motor court'],
    plot: { side: 9, front: 34, back: 34 }, site: 'city', deck: 24, hero: { az: 0.42, el: 0.06, r: 150, ty: 15, tod: 2.1 },
    style: { ext: 0xd9d5cc, stone: ['slab', 0xffffff], wood: 0xc9a27e, clad: ['siding', 0xffe2c4], frame: 0x15181a, over: 2.6, glass: 1.25, paint: 0x0d0f12, fins: true },
    story: { land: 'A corner of the city behind high hedges, seventy-eight feet wide, with towers on the skyline and quiet inside the wall.', plan: 'Sixty feet by fifty-six. The public rooms run down one side and the family keeps the other.', up: 'Two more floors rise on the same grid. The lift and the staircase stay in line all the way up.', skin: 'Dark stone, bronze glass and slim fins. The road sees very little, the garden sees everything.' },
  },
  farm: {
    name: 'Courtyard Farmhouse', place: 'Weekend estate', bhk: '3 BHK', W: 72, D: 54, floors: ['ground'], facings: { E: farm, S: farmS, ...two }, k: 1.28,
    line: 'One floor around an open chowk. A forty-two foot verandah in front, orchards beyond, and tulsi at the centre.',
    points: ['Everything on one level', 'Open courtyard at the centre', 'Clay tile roof and jhoola verandah'],
    plot: { side: 22, front: 40, back: 34 }, site: 'farm', deck: 10, hero: { az: 0.5, el: 0.2, r: 142, ty: 5, tod: 0.12 },
    style: { ext: 0xf6ead6, stone: ['laterite', [1.25, 0.92, 0.74]], wood: 0xc08a60, frame: 0x4a3526, over: 3.4, roof: ['clay', 0xffffff], posts: 'timber', muntins: true, paint: 0x3f5a3a },
    roofs: [{ kind: 'ring', ov: 3.4, pitch: 0.52, court: 'court' }],
    story: { land: 'A wide plot at the edge of the city, with an orchard behind it and open fields across the road.', plan: 'Seventy-two feet by fifty-four, on one floor. Every room opens to the verandah, the courtyard or the garden.', up: '', skin: 'Clay tiles, laterite at the base and timber posts. The roof slopes in towards the courtyard as well as out.' },
  },
  europe: {
    name: 'European Manor', place: 'Hill and golf estate', bhk: '5 BHK', W: 64, D: 50, floors: ['ground', 'first'], facings: { E: europe, S: europeS, ...two }, k: 1.24,
    line: 'Gables, slate and a proper two-car garage. Inside it is still an Indian home, with a pooja room and a separate utility.',
    points: ['Two-car garage inside the house', 'Garden room and family kitchen', 'Clipped lawns and hedges'],
    plot: { side: 14, front: 34, back: 30 }, site: 'estate', deck: 12, hero: { az: 0.42, el: 0.09, r: 146, ty: 13, tod: 0.2 },
    style: { ext: 0xf4f2ec, stone: ['stone', [0.95, 0.97, 1]], wood: 0x8b7562, frame: 0x26313a, over: 1.6, roof: ['slate', 0xffffff], posts: 'round', muntins: true, paint: 0x27466b },
    roofs: [{ kind: 'gable', axis: 'x', rect: [0, 0, 64, 50], ov: 1.6, pitch: 0.46 }, { kind: 'gable', axis: 'y', rect: [0, 0, 22, 22], ov: 1.6, pitch: 0.95, only: 'front' }, { kind: 'gable', axis: 'y', rect: [34, 0, 54, 22], ov: 1.6, pitch: 0.95, only: 'front' }],
    story: { land: 'A ninety-two foot plot on a tree-lined estate road, with room for lawn on every side.', plan: 'Sixty-four feet by fifty. The garage opens straight into the entrance hall, so nobody runs through the rain.', up: 'Four bedrooms around a lounge and a reading gallery. The children get a study of their own.', skin: 'Steep front gables, slate roofs and white walls, with a round-columned porch.' },
  },
};
