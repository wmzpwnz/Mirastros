'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '../../services/api';
import type { User } from '../../types';


interface SubscriptionPlan {
  id: string;
  name: string;
  price: number;
  period: string;
  features: string[];
  popular?: boolean;
}

const plans: SubscriptionPlan[] = [
  {
    id: 'freemium',
    name: 'Freemium',
    price: 0,
    period: 'навсегда',
    features: [
      '1 гороскоп в день',
      '1 расклад Таро в неделю',
      '1 толкование сна в день',
      'Базовая нумерология',
      'Натальная карта',
      'История на 7 дней',
      'Реклама',
    ],
  },
  {
    id: 'premium',
    name: 'Premium',
    price: 999,
    period: 'в месяц',
    popular: true,
    features: [
      'Безлимитные гороскопы',
      'Безлимитные расклады Таро',
      'Транзиты планет',
      'Анализ совместимости',
      'Безлимитные толкования снов',
      'Лунный календарь',
      'Полная история',
      'Без рекламы',
      'AI-ассистент "Уточнить"',
      'Email поддержка (24ч)',
    ],
  },
  {
    id: 'platinum',
    name: 'Platinum',
    price: 2999,
    period: 'в месяц',
    features: [
      'Все функции Premium',
      'Персональный AI-астролог',
      'Приоритетная обработка',
      'Расширенные астрологические разборы',
      'Синастрия (совместимость партнеров)',
      'Соляр (годовой прогноз)',
      'Хорарная астрология',
      'Персональные медитации',
      'Эксклюзивный контент',
      'Уведомления о транзитах',
      '1 консультация с астрологом',
      'Приоритетная поддержка (2ч)',
      'Ранний доступ к новым функциям',
    ],
  },
];

export default function SubscriptionPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [sandbox,enable]=useState(false);
  const [notice,notify]=useState('');
  useEffect(() => {
    loadUser();
    api.request<{sandbox:boolean}>('/subscriptions/pricing').then(r=>enable(r.sandbox)).catch(()=>enable(false));
  }, []);

  const loadUser = async () => {
    try {
      const userData = await api.getCurrentUser();
      setUser(userData);
    } catch (error) {
      console.error('Failed to load user:', error);
      router.push('/auth/login');
    } finally {
      setLoading(false);
    }
  };

  const handleSubscribe = async (planId:string)=>{
    if(!sandbox||!user||processing||planId==='freemium')return;
    setProcessing(true)
    const upgrade=user.subscriptionTier==='premium'
    try {
      const result=await api.request<{payment_url:string}>(upgrade?'/subscriptions/upgrade':'/subscriptions/create',{
        method:'POST',body:JSON.stringify({billing_period:'monthly',...(upgrade?{new_tier:planId}:{tier:planId,payment_method:'yookassa'})})})
      window.location.assign(result.payment_url)
    }catch{notify('Не удалось начать тестовую оплату. Проверьте текущий тариф и статус предыдущего платежа.');setProcessing(false)}
  };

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

  return (
    <div className="min-h-screen py-12 px-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-12 text-center">
          <Link
            href="/dashboard"
            className="inline-block text-mirastros-gold hover:text-mirastros-gold/80 mb-4 transition"
          >
            ← Назад к панели
          </Link>
          <p role="status">{notice || (sandbox?'Тестовый режим ЮKassa · без реального списания':'Предварительные тарифы · оплата отключена')}</p>
          <h1 className="font-cinzel text-4xl font-bold text-white mb-4">
            Выберите подписку
          </h1>
          <p className="text-gray-400 max-w-2xl mx-auto">
            Получите полный доступ ко всем эзотерическим практикам и
            персонализированным прогнозам
          </p>
        </div>

        {/* Current Plan */}
        <div className="mb-12 bg-white/5 border border-white/10 rounded-lg p-6 text-center">
          <p className="text-gray-400 mb-2">Ваш текущий тариф</p>
          <p className="font-cinzel text-2xl font-bold text-mirastros-gold capitalize">
            {user.subscriptionTier}
          </p>
        </div>

        {/* Plans */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
          {plans.map((plan) => {
            const isCurrentPlan = user.subscriptionTier === plan.id;
            const canUpgrade =
              (user.subscriptionTier === 'freemium' && plan.id !== 'freemium') ||
              (user.subscriptionTier === 'premium' && plan.id === 'platinum');

            return (
              <div
                key={plan.id}
                className={`relative bg-white/5 border-2 rounded-lg p-8 ${
                  plan.popular
                    ? 'border-mirastros-gold'
                    : 'border-white/10'
                }`}
              >
                {/* Popular Badge */}
                {plan.popular && (
                  <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1 bg-mirastros-gold text-black text-sm font-semibold rounded-full">
                    Популярный
                  </div>
                )}

                {/* Current Plan Badge */}
                {isCurrentPlan && (
                  <div className="absolute -top-4 right-4 px-4 py-1 bg-green-500 text-white text-sm font-semibold rounded-full">
                    Текущий
                  </div>
                )}

                {/* Plan Header */}
                <div className="text-center mb-6">
                  <h3 className="font-cinzel text-2xl font-bold text-white mb-2">
                    {plan.name}
                  </h3>
                  <div className="mb-4">
                    <span className="text-4xl font-bold text-white">
                      {plan.price === 0 ? 'Бесплатно' : `₽${plan.price}`}
                    </span>
                    {plan.price > 0 && (
                      <span className="text-gray-400 text-sm ml-2">
                        {plan.period}
                      </span>
                    )}
                  </div>
                </div>

                {/* Features */}
                <ul className="space-y-3 mb-8">
                  {plan.features.map((feature, index) => (
                    <li key={index} className="flex items-start gap-2 text-sm">
                      <span className="text-mirastros-gold mt-1">✓</span>
                      <span className="text-gray-300">{feature}</span>
                    </li>
                  ))}
                </ul>

                {/* Action Button */}
                <button
                  onClick={() => handleSubscribe(plan.id)}
                  disabled={!sandbox || !canUpgrade || processing}
                  className={`w-full py-3 px-6 font-semibold rounded-lg transition ${
                    isCurrentPlan
                      ? 'bg-white/5 text-gray-500 cursor-not-allowed'
                      : canUpgrade
                      ? 'bg-mirastros-gold hover:bg-mirastros-gold/90 text-black'
                      : 'bg-white/5 hover:bg-white/10 border border-white/10 text-white'
                  }`}
                >
                  {isCurrentPlan
                    ? 'Текущий тариф'
                    : canUpgrade
                    ? sandbox ? 'Тест ЮKassa' : 'Продажи пока закрыты'
                    : plan.price === 0
                    ? 'Бесплатно'
                    : 'Выбрать'}
                </button>
              </div>
            );
          })}
        </div>

        <p>Подписка активируется после подтверждения провайдера. Автопродление выключено.</p>
      </div>
    </div>
  );
}
