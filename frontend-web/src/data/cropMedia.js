import cottonImg from '../assets/crop-cotton.jpg';
import maizeImg from '../assets/crop-maize.jpg';
import riceImg from '../assets/crop-rice.jpg';
import heroLeafImg from '../assets/hero-leaf.jpg';

export const CROP_MEDIA = {
  Cotton: {
    image: cottonImg,
    cardClass: 'fm-crop-card-cotton',
    isDark: false,
    tag: 'Cash Crop • 160d',
  },
  Maize: {
    image: maizeImg,
    cardClass: 'fm-crop-card-maize',
    isDark: true,
    tag: 'Cereal • 105d',
  },
  Rice: {
    image: riceImg,
    cardClass: 'fm-crop-card-rice',
    isDark: false,
    tag: 'Paddy • 125d',
  },
};

export function getCropMedia(cropName) {
  return (
    CROP_MEDIA[cropName] || {
      image: heroLeafImg,
      cardClass: 'fm-crop-card-rice',
      isDark: false,
      tag: 'Crop Profile',
    }
  );
}

