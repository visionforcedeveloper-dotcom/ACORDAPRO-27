import { View, StyleSheet, ScrollView, TouchableOpacity, Image } from 'react-native';
import AppText from '../../src/components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RootStackParamList } from '../../src/navigation/AppNavigator';
import { useMissionStore } from '../../src/store/missionStore';
import { fonts } from '../../src/theme';

const MASCOT_PROFILE = require('../../assets/acordapro-assets-png/mascot-profile.png');

type Nav = StackNavigationProp<RootStackParamList>;

const BG      = '#0d1117';
const CARD    = '#161b27';
const PRIMARY = '#2563eb';
const ACCENT  = '#f59e0b';

type MenuItem = { icon: string; label: string; action?: () => void };

export default function ProfileScreen() {
  const navigation   = useNavigation<Nav>();
  const missionCount = useMissionStore((s) => s.count);
  const xp           = missionCount * 100;
  const progress     = Math.min(missionCount / 30, 1);

  const MENU_ITEMS: MenuItem[] = [
    { icon: 'settings-outline',           label: 'Configurações',   action: () => navigation.navigate('Settings') },
    { icon: 'information-circle-outline', label: 'Sobre o app',     action: () => navigation.navigate('Settings') },
    { icon: 'share-social-outline',       label: 'Compartilhar app' },
    { icon: 'chatbubble-outline',         label: 'Fale conosco' },
  ];

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={s.header}>
          <AppText style={s.title}>Perfil</AppText>
          <TouchableOpacity onPress={() => navigation.navigate('Settings')} style={s.iconBtn}>
            <Ionicons name="settings-outline" size={22} color="#94a3b8" />
          </TouchableOpacity>
        </View>

        {/* Avatar */}
        <View style={s.avatarCard}>
          <View style={s.avatarCircle}>
            <Image source={MASCOT_PROFILE} style={s.avatarImg} resizeMode="contain" />
          </View>
          <View style={{ flex: 1 }}>
            <AppText style={s.username}>AcordaPro</AppText>
            <View style={s.vipRow}>
              <Ionicons name="star" size={12} color={ACCENT} />
              <AppText style={s.vipText}>Membro VIP</AppText>
            </View>
          </View>
        </View>

        {/* Progresso */}
        <View style={s.progressCard}>
          <AppText style={s.progressTitle}>Seu progresso</AppText>
          <View style={s.progressRow}>
            {/* Círculo de progresso */}
            <View style={s.circleWrap}>
              <View style={[s.circle, { borderColor: PRIMARY }]}>
                <AppText style={s.circlePct}>{Math.round(progress * 100)}%</AppText>
              </View>
            </View>
            <View style={s.progressStats}>
              <View>
                <AppText style={s.progressStatValue}>{missionCount} dias</AppText>
                <AppText style={s.progressStatLabel}>na sequência</AppText>
              </View>
              <View style={s.progressDivider} />
              <View>
                <AppText style={s.progressStatValue}>{xp.toLocaleString()} XP</AppText>
                <AppText style={s.progressStatLabel}>experiência total</AppText>
              </View>
            </View>
          </View>
        </View>

        {/* Menu */}
        <View style={s.menuCard}>
          {MENU_ITEMS.map((item, i) => (
            <TouchableOpacity
              key={item.label}
              style={[s.menuItem, i < MENU_ITEMS.length - 1 && s.menuItemBorder]}
              onPress={item.action}
              activeOpacity={0.6}
            >
              <Ionicons name={item.icon as any} size={20} color="#94a3b8" />
              <AppText style={s.menuLabel}>{item.label}</AppText>
              <Ionicons name="chevron-forward" size={16} color="#475569" />
            </TouchableOpacity>
          ))}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: BG },
  content: { padding: 16, paddingBottom: 100, gap: 16 },

  header:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  title:   { fontSize: 28, fontFamily: fonts.extrabold ?? fonts.bold, color: '#fff' },
  iconBtn: { padding: 4 },

  avatarCard:   { backgroundColor: CARD, borderRadius: 20, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatarCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: PRIMARY + '22', borderWidth: 2, borderColor: PRIMARY, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImg:    { width: 56, height: 56 },
  username:     { fontSize: 18, fontFamily: fonts.bold, color: '#fff' },
  vipRow:       { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  vipText:      { fontSize: 12, fontFamily: fonts.semibold, color: ACCENT },

  progressCard:      { backgroundColor: CARD, borderRadius: 20, padding: 20, gap: 16 },
  progressTitle:     { fontSize: 16, fontFamily: fonts.bold, color: '#fff' },
  progressRow:       { flexDirection: 'row', alignItems: 'center', gap: 20 },
  circleWrap:        { width: 80, height: 80 },
  circle:            { width: 80, height: 80, borderRadius: 40, borderWidth: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: PRIMARY + '15' },
  circlePct:         { fontSize: 18, fontFamily: fonts.bold, color: PRIMARY },
  progressStats:     { flex: 1, gap: 10 },
  progressStatValue: { fontSize: 17, fontFamily: fonts.bold, color: '#fff' },
  progressStatLabel: { fontSize: 12, fontFamily: fonts.regular, color: '#94a3b8', marginTop: 2 },
  progressDivider:   { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.08)' },

  menuCard:       { backgroundColor: CARD, borderRadius: 20, overflow: 'hidden' },
  menuItem:       { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, paddingHorizontal: 20, gap: 14 },
  menuItemBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.08)' },
  menuLabel:      { flex: 1, fontSize: 15, fontFamily: fonts.semibold, color: '#fff' },
});
