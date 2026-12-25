import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Mirastros · Личное пространство',
    short_name: 'Mirastros',
    lang: 'ru',
    start_url: '/',
    display: 'standalone',
    background_color: '#090a18',
    theme_color: '#171229',
    icons: [{ src: '/mirastros.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
