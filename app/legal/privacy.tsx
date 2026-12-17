import { View, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import AppText from '../../src/components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../../src/theme';

export default function PrivacyScreen() {
  const navigation = useNavigation();
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <AppText style={styles.title}>Política de Privacidade</AppText>
        <View style={{ width: 34 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <AppText style={styles.updated}>Última atualização: Julho de 2026</AppText>

        <AppText style={styles.section}>1. Informações que coletamos</AppText>
        <AppText style={styles.body}>
          O AcordaPro coleta apenas as informações necessárias para o funcionamento do aplicativo, incluindo dados de alarmes armazenados localmente no seu dispositivo.
        </AppText>

        <AppText style={styles.section}>2. Como usamos suas informações</AppText>
        <AppText style={styles.body}>
          Usamos suas informações para:{'\n'}
          • Sincronizar seus alarmes entre dispositivos{'\n'}
          • Personalizar sua experiência no app{'\n'}
          • Melhorar nossos serviços
        </AppText>

        <AppText style={styles.section}>3. Compartilhamento de dados</AppText>
        <AppText style={styles.body}>
          Não vendemos, alugamos ou compartilhamos suas informações pessoais com terceiros, exceto quando necessário para o funcionamento do serviço.
        </AppText>

        <AppText style={styles.section}>4. Câmera e sensores</AppText>
        <AppText style={styles.body}>
          O app solicita acesso à câmera e ao acelerômetro apenas para as missões de alarme. As fotos tiradas durante as missões não são armazenadas em servidores externos.
        </AppText>

        <AppText style={styles.section}>5. Armazenamento de dados</AppText>
        <AppText style={styles.body}>
          Seus alarmes são armazenados localmente no dispositivo e sincronizados de forma segura com o Supabase quando aplicável.
        </AppText>

        <AppText style={styles.section}>6. Seus direitos</AppText>
        <AppText style={styles.body}>
          Você pode a qualquer momento:{'\n'}
          • Apagar todos os seus dados nas Configurações{'\n'}
          • Solicitar a exclusão da conta enviando e-mail para: privacidade@acordapro.app
        </AppText>

        <AppText style={styles.section}>7. Contato</AppText>
        <AppText style={styles.body}>privacidade@acordapro.app</AppText>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderBottomWidth: 0.5, borderBottomColor: colors.separator,
  },
  backBtn: { padding: 4 },
  title: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 60 },
  updated: { fontSize: 12, color: colors.textMuted, marginBottom: spacing.sm },
  section: { fontSize: 16, fontWeight: '700', color: colors.textPrimary, marginTop: spacing.sm },
  body: { fontSize: 14, color: colors.textSecondary, lineHeight: 22 },
});
