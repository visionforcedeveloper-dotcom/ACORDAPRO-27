import { View, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import AppText from '../../src/components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../../src/theme';

export default function TermsScreen() {
  const navigation = useNavigation();
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <AppText style={styles.title}>Termos de Uso</AppText>
        <View style={{ width: 34 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <AppText style={styles.updated}>Última atualização: Julho de 2026</AppText>

        <AppText style={styles.section}>1. Aceitação dos termos</AppText>
        <AppText style={styles.body}>
          Ao usar o AcordaPro, você concorda com estes Termos de Uso. Se não concordar, por favor, desinstale o aplicativo.
        </AppText>

        <AppText style={styles.section}>2. Uso do aplicativo</AppText>
        <AppText style={styles.body}>
          O AcordaPro é um aplicativo de alarme pessoal. Você concorda em usar o app apenas para fins lícitos e pessoais, sem:{'\n'}
          • Tentar hackear ou comprometer a segurança do app{'\n'}
          • Usar o app de forma que prejudique outros usuários{'\n'}
          • Reproduzir ou redistribuir o conteúdo do app sem permissão
        </AppText>

        <AppText style={styles.section}>3. Conta de usuário</AppText>
        <AppText style={styles.body}>
          Você é responsável por manter a segurança da sua conta. O AcordaPro não é responsável por perdas causadas por acesso não autorizado.
        </AppText>

        <AppText style={styles.section}>4. Missões e funcionalidades</AppText>
        <AppText style={styles.body}>
          As missões do alarme (agachamento, foto, etc.) são ferramentas de bem-estar. Use com responsabilidade e respeite seus limites físicos. O AcordaPro não se responsabiliza por lesões decorrentes do uso das missões.
        </AppText>

        <AppText style={styles.section}>5. Disponibilidade do serviço</AppText>
        <AppText style={styles.body}>
          Nos esforçamos para manter o app disponível 24/7, mas não garantimos disponibilidade ininterrupta.
        </AppText>

        <AppText style={styles.section}>6. Propriedade intelectual</AppText>
        <AppText style={styles.body}>
          Todo o conteúdo do AcordaPro, incluindo design, ícones e código, é propriedade da equipe AcordaPro e protegido por leis de direitos autorais.
        </AppText>

        <AppText style={styles.section}>7. Limitação de responsabilidade</AppText>
        <AppText style={styles.body}>
          O AcordaPro não se responsabiliza por danos indiretos, incidentais ou consequentes decorrentes do uso ou incapacidade de usar o aplicativo.
        </AppText>

        <AppText style={styles.section}>8. Alterações nos termos</AppText>
        <AppText style={styles.body}>
          Podemos atualizar estes termos periodicamente. Notificaremos sobre mudanças significativas através do app.
        </AppText>

        <AppText style={styles.section}>9. Contato</AppText>
        <AppText style={styles.body}>suporte@acordapro.app</AppText>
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
