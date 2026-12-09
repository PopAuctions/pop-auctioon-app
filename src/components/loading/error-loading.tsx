import { formatApiDisplayMessage } from '@/i18n/api-message';
import { View, Text, StyleSheet } from 'react-native';
import { useTranslation } from '@/hooks/i18n/useTranslation';

export default function ErrorLoading({ message }: { message?: string }) {
  const { t } = useTranslation();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('errorLoading.title')}</Text>
      <Text style={styles.subtitle}>
        {message
          ? formatApiDisplayMessage(message)
          : t('errorLoading.fontError')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#fff',
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#e53935',
    marginBottom: 12,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#333',
    textAlign: 'center',
  },
});
