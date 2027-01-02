import { ScrollView, Text, TouchableOpacity } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { Button, Card } from '../src/components';
import { useAuth } from '../src/contexts/AuthContext';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, isLoading, logout } = useAuth();
  if (isLoading) return null;
  if (!user) return <Redirect href="/auth/login" />;
  return (
    <ScrollView className="flex-1 bg-cosmic" contentContainerStyle={{padding: 24, paddingVertical: 64}}>
      <TouchableOpacity onPress={() => router.replace('/')} accessibilityRole="button">
        <Text className="text-gold py-4">← Главная</Text>
      </TouchableOpacity>
      <Text className="text-3xl text-gold mb-6">{user.full_name}</Text>
      <Card className="mb-6">
        <Text className="text-silver">{user.email}</Text>
        <Text className="text-silver mt-3">{user.timezone}</Text>
        {user.birth_date && <Text className="text-silver mt-3">{user.birth_date} {user.birth_time}</Text>}
        <Text className="text-gold mt-3">Тариф · {user.subscription_tier}</Text>
      </Card>
      <TouchableOpacity onPress={() => router.push('/biometric-settings')}>
        <Text className="text-gold py-4">Вход по биометрии ›</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => router.push('/notification-settings')}>
        <Text className="text-gold py-4 mb-6">Уведомления ›</Text>
      </TouchableOpacity>
      <Button onPress={logout}>Выйти из аккаунта</Button>
    </ScrollView>
  );
}
