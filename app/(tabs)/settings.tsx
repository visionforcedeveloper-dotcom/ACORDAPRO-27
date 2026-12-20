import { useState, useEffect } from 'react';
import {
  View, StyleSheet, ScrollView, TouchableOpacity,
  Alert, Linking, Platform, Share, Image,
} from 'react-native';
import AppText from '../../src/components/AppText';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RootStackParamList } from '../../src/navigation/AppNavigator';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fonts } from '../../src/theme';
import Toggle from '../../src/components/Toggle';
import Constants from 'expo-constants';
import { useAlarmStore } from '../../src/store/alarmStore';
import { useOnboardingStore } from '../../src/store/onboardingStore';
import { cancelAlarm } from '../../src/services/alarmService';

type Nav = StackNavigationProp<RootStackParamList>;

// ─── Tokens ───────────────────────────────────────────────────────────────────
const BG      = '#000000';
const CARD    = '#1c1c1e';
const BORDER  = '#38383a';
const PRIMARY = '#0a84ff';
const DANGER  = '#ff453a';
const SUCCESS = '#30d158';
const TEXT    = '#ffffff';
const TEXT2   = 'rgba(235,235,245,0.8)';
const TEXT3   = 'rgba(235,235,245,0.3)';

const MASCOT = require('../../assets/acordapro-assets-png/mascot-normal.png');

// ─── Primitivos de UI ─────────────────────────────────────────────────────────
function SectionLabel({ text }: { text: string }) {
  return <AppText style={s.sectionLabel}>{text}</AppText>;
}

function Sep() {
  return <View style={s.sep} />;
}

function RowToggle({ icon, iconBg, label, sub, value, onChange }: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconBg?: string;
  label: string; sub?: string;
  value: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <View style={s.row}>
      <View style={[s.iconBox, { backgroundColor: iconBg ?? PRIMARY + '22' }]}>
        <Ionicons name={icon} size={16} color={iconBg ? '#fff' : PRIMARY} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText style={s.rowLabel}>{label}</AppText>
        {sub && <AppText style={s.rowSub}>{sub}</AppText>}
      </View>
      <Toggle value={value} onValueChange={onChange} />
    </View>
  );
}

function RowArrow({ icon, iconBg, label, sub, value, danger, onPress }: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconBg?: string;
  label: string; sub?: string; value?: string;
  danger?: boolean; onPress?: () => void;
}) {
  return (
    <TouchableOpacity style={s.row} onPress={onPress} activeOpacity={0.6}>
      <View style={[s.iconBox, { backgroundColor: danger ? DANGER + '22' : iconBg ?? PRIMARY + '22' }]}>
        <Ionicons name={icon} size={16} color={danger ? DANGER : PRIMARY} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText style={[s.rowLabel, danger && { color: DANGER }]}>{label}</AppText>
        {sub && <AppText style={s.rowSub}>{sub}</AppText>}
      </View>
      <View style={s.rowRight}>
        {value && <AppText style={s.rowValue}>{value}</AppText>}
        {!danger && <Ionicons name="chevron-forward" size={15} color={TEXT3} />}
      </View>
    </TouchableOpacity>
  );
}

function RowPermission({ icon, label, granted }: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string; granted: boolean;
}) {
  return (
    <TouchableOpacity style={s.row} onPress={() => Linking.openSettings()} activeOpacity={0.6}>
      <View style={[s.iconBox, { backgroundColor: granted ? SUCCESS + '22' : TEXT3 + '22' }]}>
        <Ionicons name={icon} size={16} color={granted ? SUCCESS : TEXT3} />
      </View>
      <AppText style={[s.rowLabel, { flex: 1 }]}>{label}</AppText>
      {granted ? (
        <View style={s.permOk}>
          <Ionicons name="checkmark-circle-fill" size={14} color={SUCCESS} />
          <AppText style={[s.permOkText, { color: SUCCESS }]}>Permitido</AppText>
        </View>
      ) : (
        <AppText style={[s.permDenied]}>Ativar →</AppText>
      )}
    </TouchableOpacity>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <View style={s.card}>{children}</View>;
}

// ─── Tela ─────────────────────────────────────────────────────────────────────
export default function SettingsScreen() {
  const navigation    = useNavigation<Nav>();
  const { alarms }    = useAlarmStore();
  const { setCompleted } = useOnboardingStore();
  const [camPerm,   setCamPerm]   = useState(false);
  const [notifPerm, setNotifPerm] = useState(false);
  const [soundEnabled,    setSoundEnabled]    = useState(true);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);

  const version = Constants.expoConfig?.version ?? '—';
  const build   = Platform.OS === 'ios'
    ? Constants.expoConfig?.ios?.buildNumber ?? '—'
    : (Constants.expoConfig?.android?.versionCode?.toString() ?? '—');

  useEffect(() => {
    import('expo-camera').then(({ Camera }) => {
      Camera.getCameraPermissionsAsync().then((r) => setCamPerm(r.status === 'granted'));
    }).catch(() => {});
    import('expo-notifications').then(({ getPermissionsAsync }) => {
      getPermissionsAsync().then((r) => setNotifPerm(r.status === 'granted'));
    }).catch(() => {});
  }, []);

  const handleShare = async () => {
    try {
      await Share.share({
        message: Platform.OS === 'ios'
          ? 'Baixe o AcordaPro — o alarme que não deixa você dormir! https://apps.apple.com/app/id6803535936'
          : 'Baixe o AcordaPro — o alarme que não deixa você dormir! https://play.google.com/store/apps/details?id=com.acordapro.app',
      });
    } catch {}
  };

  const handleRate = () => Linking.openURL(
    Platform.OS === 'ios'
      ? 'https://apps.apple.com/app/id6803535936'
      : 'https://play.google.com/store/apps/details?id=com.acordapro.app'
  );

  const handleClearData = () => Alert.alert(
    'Redefinir todos os dados',
    'Todos os alarmes e dados do app serao apagados permanentemente. Esta acao nao pode ser desfeita.',
    [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Redefinir', style: 'destructive', onPress: async () => {
        try {
          // 1. Cancela todos os alarmes agendados
          for (const alarm of alarms) {
            await cancelAlarm(alarm.id).catch(() => {});
          }
          // 2. Limpa todo o AsyncStorage
          await AsyncStorage.clear();
          // 3. Redireciona para o onboarding
          navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
        } catch {
          Alert.alert('Erro', 'Nao foi possivel apagar os dados. Tente novamente.');
        }
      }},
    ]
  );

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
          <Ionicons name="chevron-back" size={24} color={TEXT} />
        </TouchableOpacity>
        <AppText style={s.headerTitle}>Configurações</AppText>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* Banner premium */}
        <TouchableOpacity
          style={s.premiumBanner}
          onPress={() => navigation.navigate('Paywall')}
          activeOpacity={0.85}
        >
          <Image source={MASCOT} style={s.premiumMascot} resizeMode="contain" />
          <View style={{ flex: 1 }}>
            <AppText style={s.premiumTitle}>Upgrade para Premium</AppText>
            <AppText style={s.premiumSub}>Desbloqueie todas as missões e recursos</AppText>
          </View>
          <View style={s.premiumBadge}>
            <Ionicons name="sparkles" size={14} color="#fff" />
          </View>
        </TouchableOpacity>


        {/* ALARME */}
        <SectionLabel text="ALARME" />
        <Card>
          <RowToggle
            icon="volume-high-outline"
            label="Som do Alarme"
            sub="Tocar som ao disparar"
            value={soundEnabled}
            onChange={setSoundEnabled}
          />
          <Sep />
          <RowToggle
            icon="phone-portrait-outline"
            label="Vibração"
            sub="Vibrar junto com o alarme"
            value={vibrationEnabled}
            onChange={setVibrationEnabled}
          />
          <Sep />
          <RowArrow
            icon="musical-notes-outline"
            label="Sons disponíveis"
            sub="Escolha ao criar um alarme"
            value=""
            onPress={() => navigation.navigate('CreateAlarm')}
          />
        </Card>

        {/* PERMISSÕES */}
        <SectionLabel text="PERMISSÕES" />
        <Card>
          <RowPermission icon="notifications-outline" label="Notificações"  granted={notifPerm} />
          <Sep />
          <RowPermission icon="camera-outline"        label="Câmera"        granted={camPerm}   />
        </Card>

        {/* SUPORTE */}
        <SectionLabel text="SUPORTE" />
        <Card>
          <RowArrow
            icon="star-outline"
            label="Avaliar o AcordaPro"
            sub="Conta muito para nós!"
            onPress={handleRate}
          />
          <Sep />
          <RowArrow
            icon="share-social-outline"
            label="Compartilhar app"
            sub="Indique para um amigo"
            onPress={handleShare}
          />
          <Sep />
          <RowArrow
            icon="mail-outline"
            label="Contato e Suporte"
            sub="joaovitorcosta069@gmail.com"
            onPress={() => Linking.openURL('mailto:joaovitorcosta069@gmail.com')}
          />
        </Card>

        {/* LEGAL */}
        <SectionLabel text="LEGAL" />
        <Card>
          <RowArrow
            icon="shield-checkmark-outline"
            label="Política de Privacidade"
            onPress={() => navigation.navigate('Privacy')}
          />
          <Sep />
          <RowArrow
            icon="document-text-outline"
            label="Termos de Uso"
            onPress={() => navigation.navigate('Terms')}
          />
        </Card>

        {/* SOBRE */}
        <SectionLabel text="SOBRE" />
        <Card>
          <View style={s.row}>
            <View style={[s.iconBox, { backgroundColor: PRIMARY + '22' }]}>
              <Ionicons name="information-circle-outline" size={16} color={PRIMARY} />
            </View>
            <AppText style={[s.rowLabel, { flex: 1 }]}>Versão</AppText>
            <AppText style={s.rowValue}>{version} ({build})</AppText>
          </View>
        </Card>

        {/* DADOS */}
        <SectionLabel text="DADOS" />
        <Card>
          <RowArrow
            icon="trash-outline"
            label="Redefinir todos os dados"
            sub="Apaga todos os alarmes"
            danger
            onPress={handleClearData}
          />
        </Card>

        <View style={{ height: 60 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Estilos ──────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: BG },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12,
  },
  backBtn:     { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontFamily: fonts.bold, color: TEXT },

  content: { paddingHorizontal: 16, paddingTop: 4, gap: 6, paddingBottom: 40 },

  sectionLabel: {
    fontSize: 11, fontFamily: fonts.semibold, color: TEXT3,
    letterSpacing: 0.6, textTransform: 'uppercase',
    marginTop: 20, marginBottom: 6, marginLeft: 4,
  },

  card: {
    backgroundColor: CARD, borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth, borderColor: BORDER,
    overflow: 'hidden',
  },

  sep: { height: StyleSheet.hairlineWidth, backgroundColor: BORDER, marginLeft: 56 },

  row: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 13, gap: 12,
  },
  iconBox:  { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontSize: 15, fontFamily: fonts.regular, color: TEXT },
  rowSub:   { fontSize: 12, fontFamily: fonts.regular, color: TEXT3, marginTop: 1 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowValue: { fontSize: 13, fontFamily: fonts.regular, color: TEXT3 },

  permOk:     { flexDirection: 'row', alignItems: 'center', gap: 4 },
  permOkText: { fontSize: 13, fontFamily: fonts.medium },
  permDenied: { fontSize: 13, fontFamily: fonts.medium, color: PRIMARY },

  // Banner premium
  premiumBanner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: PRIMARY + '18',
    borderRadius: 18, borderWidth: 1, borderColor: PRIMARY + '44',
    paddingVertical: 14, paddingHorizontal: 16,
    gap: 12, marginTop: 8,
  },
  premiumMascot: { width: 48, height: 48 },
  premiumTitle:  { fontSize: 15, fontFamily: fonts.bold, color: TEXT },
  premiumSub:    { fontSize: 12, fontFamily: fonts.regular, color: TEXT2, marginTop: 2 },
  premiumBadge:  {
    width: 32, height: 32, borderRadius: 10,
    backgroundColor: PRIMARY, alignItems: 'center', justifyContent: 'center',
  },
});
