'use strict';
const pageDefaults = {
  home: {
    title: 'spaceprince', mobileTitle: 'Ренат\nЕгоров', image: 'hero-hd.jpg'
  },
  about: {
    first: 'Ренат', last: 'Егоров', image: 'portrait-about.jpg',
    services: 'разработка креативов\nпродюсирование\nи проведение',
    formats: 'имиджевых каталожных\nперсональных и контент', ending: '— съёмок',
    experience: 'За 5+ лет опыта поработал\nс такими проектами, как:',
    clients: 'MIXIT, Буквоед, Улыбка радуги, Пассворк, РЖД, Шоколадница, VOSQ, Доска треска, Alena Malygina, Правда севера, почтовая контора, roomi'
  }
};
function readPages(content) {
  return Object.fromEntries(Object.entries(pageDefaults).map(([key, defaults]) =>
    [key, {...defaults, ...content.pages?.[key]}]));
}

const defaultServicePhotos = {
  personal: ['kristina-2-hd.jpg', 'personal-2-hd.jpg', 'kristina-3-hd.jpg', 'kristina-cover-hd.jpg'],
  catalog: ['catalog-1-hd.jpg', 'catalog-2-hd.jpg', 'catalog-3-hd.jpg', 'catalog-4-hd.jpg'],
  editorial: ['editorial-1-hd.jpg', 'editorial-2-hd.jpg', 'editorial-3-hd.jpg', 'editorial-4-hd.jpg'],
  food: ['food-1-hd.jpg', 'food-2-hd.jpg', 'food-3-hd.jpg', 'food-4-hd.jpg'],
};
function servicePhotos(services,id) {
  return services[id]?.photos ?? defaultServicePhotos[id] ?? [];
}
