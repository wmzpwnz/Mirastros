'use client';

import styles from './oracle.module.css';
import React from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { journeyModules } from '../../components/journey/catalog';
import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import type { User } from '../../types';

export default function ServicesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const accent = journeyModules.find((item) => item.href === pathname)?.accent;
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const loadUser = async () => {
      try {
        const userData = await api.getCurrentUser();
        if (isMounted) {
          setUser(userData);
          setLoading(false);
        }
      } catch (error: any) {
        console.error('Failed to load user:', error);
        if (isMounted) {
          setLoading(false);
          router.push('/auth/login');
        }
      }
    };

    loadUser();

    return () => {
      isMounted = false;
    };
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-mirastros-gold mx-auto mb-4"></div>
          <p className="text-gray-400">Загрузка...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const oracle = ['/services/runes', '/services/lenormand', '/services/iching'].includes(pathname);
  const fullBleedModule = /\/services\/(solar-return|horary|chakra|mandala|karmic)$/.test(pathname) || oracle || pathname === '/services/lunar' || pathname === '/services/tarot' || pathname.startsWith('/services/natal');

  return (
    <div
      className={`mira-module-page min-h-screen ${oracle ? styles.oracle : ''} ${fullBleedModule ? '' : 'py-12 px-4'}`}
      style={
        {
          '--oracle-image': oracle ? `url(/images/portals/${pathname.split('/').pop()}.webp)` : undefined,
          '--mira-module-accent': accent || '#9d78d4',
          padding: fullBleedModule ? 0 : undefined,
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
}
