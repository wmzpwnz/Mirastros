import { Text } from 'react-native';
import { useNetworkStatus } from '../hooks/useNetworkStatus';

export default function OfflineIndicator() {
  const { isOffline } = useNetworkStatus();
  return isOffline ? <Text accessibilityRole="alert" className="text-center text-gold pt-12">
    Нет сети. После подключения отправьте запрос ещё раз.
  </Text> : null;
}
