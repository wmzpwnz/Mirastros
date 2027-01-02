import { createSession } from '@mirastros-universal/shared-core/platform-session';
import { SecureStorageService } from './secureStorage';
import type { Horoscope, NatalChart, AIResponse } from '@mirastros-universal/shared-core';

const base = process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? 'http://localhost:8000' : '');
// Logout must run after any in-flight refresh has finished writing the pair.
let storageQueue = Promise.resolve();
function serializeStorage(operation: () => Promise<void>) {
  const update = storageQueue.then(operation);
  storageQueue = update.catch(() => undefined);
  return update;
}
export const session = createSession(base, tokens => serializeStorage(async () => {
  try {
    await SecureStorageService.setRefreshToken(tokens.refresh_token);
    await SecureStorageService.setAuthToken(tokens.access_token);
  } catch (error) {
    await SecureStorageService.clearAuthData();
    throw error;
  }
}));
export function clearCredentials() {
  session.clear();
  return serializeStorage(() => SecureStorageService.clearAuthData());
}

export interface ApiResponse<T = any> {
  fromCache?: boolean;
  success: boolean;
  data?: T;
  error?: string;
}

export class ApiClient {
  static async request<T = any>(endpoint: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
    try {
      const response = await session.request(endpoint, options);
      if (!response.ok) return {success: false, error: 'Не удалось получить результат'};
      return {success: true, data: await response.json()};
    } catch {
      return {success: false, error: 'Проверьте подключение и вход в аккаунт'};
    }
  }

  static get<T = any>(endpoint: string) {
    return this.request<T>(endpoint);
  }

  static post<T = any>(endpoint: string, body: unknown) {
    return this.request<T>(endpoint, {method: 'POST', body: JSON.stringify(body)});
  }

  static async put<T = any>(
    endpoint: string,
    body: any
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  static async delete<T = any>(endpoint: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { method: 'DELETE' });
  }
}

// Service-specific API methods

export const HoroscopeAPI = {
  async getDaily(sign: string): Promise<ApiResponse<Horoscope>> {
    return ApiClient.get<Horoscope>(
      `/horoscope/daily/${sign}`
    );
  },

  async getWeekly(sign: string): Promise<ApiResponse<Horoscope>> {
    return ApiClient.get<Horoscope>(
      `/horoscope/weekly/${sign}`
    );
  },

  async getPersonalized(birthData: any): Promise<ApiResponse<Horoscope>> {
    return ApiClient.post<Horoscope>('/horoscope/personalized', birthData);
  },
};

export const NatalChartAPI = {
  async calculate(birthData: {
    birth_date: string;
    birth_time: string;
    birth_location: string;
    latitude: number;
    longitude: number;
  }): Promise<ApiResponse<NatalChart>> {
    return ApiClient.post<NatalChart>(
      '/natal/calculate',
      birthData
    );
  },

  async getUserChart(): Promise<ApiResponse<NatalChart>> {
    return ApiClient.get<NatalChart>(
      '/natal/me'
    );
  },
};

export const NumerologyAPI = {
  async calculate(data: {
    full_name: string;
    birth_date: string;
  }): Promise<ApiResponse> {
    return ApiClient.post(
      '/numerology/calculate',
      data
    );
  },
};

export const DreamAPI = {
  async interpret(dreamText: string): Promise<ApiResponse<AIResponse>> {
    return ApiClient.post<AIResponse>(
      '/dreams/interpret',
      { dream_description: dreamText }
    );
  },

  async getHistory(): Promise<ApiResponse> {
    return ApiClient.get('/dreams/history');
  },
};

export const RunesAPI = {
  async getReading(spreadType: string, question?: string): Promise<ApiResponse> {
    return ApiClient.post(
      '/runes/reading',
      { spread_type: spreadType, question }
    );
  },
};

export const IChingAPI = {
  async consult(question: string, method: 'coin' | 'yarrow' = 'coin'): Promise<ApiResponse> {
    return ApiClient.post(
      '/iching/consult',
      { question, method }
    );
  },
};
