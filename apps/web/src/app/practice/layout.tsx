import type { ReactNode } from 'react';

export const metadata = {
  title: 'Матрица судьбы · Мирастрос',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
