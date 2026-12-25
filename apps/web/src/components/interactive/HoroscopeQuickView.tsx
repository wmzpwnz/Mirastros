'use client';

import { useState } from 'react';
import { api } from '../../services/api';
import { motion } from 'framer-motion';

const ZODIAC_SIGNS = [
    { id: 'aries', name: 'Овен', icon: '♈' },
    { id: 'taurus', name: 'Телец', icon: '♉' },
    { id: 'gemini', name: 'Близнецы', icon: '♊' },
    { id: 'cancer', name: 'Рак', icon: '♋' },
    { id: 'leo', name: 'Лев', icon: '♌' },
    { id: 'virgo', name: 'Дева', icon: '♍' },
    { id: 'libra', name: 'Весы', icon: '♎' },
    { id: 'scorpio', name: 'Скорпион', icon: '♏' },
    { id: 'sagittarius', name: 'Стрелец', icon: '♐' },
    { id: 'capricorn', name: 'Козерог', icon: '♑' },
    { id: 'aquarius', name: 'Водолей', icon: '♒' },
    { id: 'pisces', name: 'Рыбы', icon: '♓' },
];

interface HoroscopeQuickViewProps {
    showRegisterPrompt?: boolean;
    defaultSign?: string;
}

export const HoroscopeQuickView = ({
    showRegisterPrompt = false,
    defaultSign
}: HoroscopeQuickViewProps) => {
    const [selectedSign, setSelectedSign] = useState<string | null>(defaultSign || null);
    const [horoscope, setHoroscope] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const handleSignClick = async (signId: string) => {
        setSelectedSign(signId);
        setLoading(true);

        try {
            const now = new Date();
            const day = new Date(now.getTime() - now.getTimezoneOffset()*60000).toISOString().slice(0,10);
            const data = await api.request<{plain_text?:string; prediction:string; date:string}>(
                `/horoscope/daily/${signId}?target_date=${day}`
            );
            if (data.date?.slice(0,10) !== day || !(data.plain_text || data.prediction)?.trim()) {
                throw new Error('Missing forecast');
            }
            setHoroscope(data.plain_text || data.prediction);
            setLoading(false);
        } catch (error) {
            setHoroscope('Гороскоп пока недоступен. Попробуйте ещё раз.');
            setLoading(false);
        }
    };

    return (
        <div className="horoscope-quick">
            <div className="zodiac-grid">
                {ZODIAC_SIGNS.map((sign) => (
                    <motion.button
                        key={sign.id}
                        className={`zodiac-button ${selectedSign === sign.id ? 'active' : ''}`}
                        onClick={() => handleSignClick(sign.id)}
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        disabled={loading}
                    >
                        <span className="zodiac-icon">{sign.icon}</span>
                        <span className="zodiac-name">{sign.name}</span>
                    </motion.button>
                ))}
            </div>

            {loading && (
                <div className="loading-spinner">
                    <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    >
                        ⏳
                    </motion.div>
                    <p>Загрузка...</p>
                </div>
            )}

            {horoscope && !loading && (
                <motion.div
                    className="horoscope-result"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                >
                    <h4>Гороскоп на сегодня</h4>
                    <p className="horoscope-text">{horoscope}</p>

                    {showRegisterPrompt ? (
                        <div className="register-prompt">
                            <p>Хотите недельный и месячный прогноз?</p>
                            <button
                                className="btn-primary"
                                onClick={() => window.location.href = '/auth/register'}
                            >
                                Зарегистрироваться бесплатно
                            </button>
                        </div>
                    ) : (
                        <button
                            className="btn-secondary"
                            onClick={() => window.location.href = '/services/horoscope'}
                        >
                            Подробный прогноз →
                        </button>
                    )}
                </motion.div>
            )}
        </div>
    );
};
