/**
 * MissionsScreen — aba "Missões"
 * Grid com todas as missões usando imagens PNG customizadas.
 */
import { View, StyleSheet, ScrollView, TouchableOpacity, Image } from 'react-native';
import AppText from '../../src/components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RootStackParamList } from '../../src/navigation/AppNavigator';
import { fonts } from '../../src/theme';
import { Ionicons } from '@expo/vector-icons';

const MASCOT_MISSIONS = require('../../assets/acordapro-assets-png/mascot-welcome.png');

// Imagens PNG das missões
const MISSION_IMAGES: Record<string, any> = {
  pushup:        require('../../assets/icones_recortados_png/02_galo_flexao.png'),
  math:          require('../../assets/icones_recortados_png/03_calculadora.png'),
  memory:        require('../../assets/icones_recortados_png/14_flashcards.png'),
  objectHunt:    require('../../assets/icones_recortados_png/05_camera.png'),
  squat:         require('../../assets/icones_recortados_png/06_galo_agachado.png'),
  jumpingjack:   require('../../assets/icones_recortados_png/07_galo_polichinelo.png'),
  photo:         require('../../assets/icones_recortados_png/08_galo_self.png'),
  write:         require('../../assets/icones_recortados_png/01_tablet_letra_A.png'),
  shake:         require('../../assets/icones_recortados_png/10_celular.png'),
  bible:         require('../../assets/icones_recortados_png/11_livro_cruz.png'),
  anagram:       require('../../assets/icones_recortados_png/12_blocos_ABC.png'),
  colorsequence: require('../../assets/icones_recortados_png/13_cores.png'),
  ab:            require('../../assets/icones_recortados_png/abdominal.png'),
};

type Nav = StackNavigationProp<RootStackParamList>;

const BG      = '#0d1117';
const CARD    = '#161b27';
const CARD2   = '#1e2535';
const PRIMARY = '#2563eb';

type Mission = {
  type: string;
  label: string;
  desc: string;
};

const MISSIONS: Mission[] = [
  { type: 'pushup',        label: 'Flexões',         desc: '10 repetições'              },
  { type: 'math',          label: 'Matemática',       desc: '5 cálculos'                 },
  { type: 'memory',        label: 'Memória',          desc: 'Encontre os pares'           },
  { type: 'objectHunt',    label: 'Caça ao objeto',   desc: 'Encontre algo com a câmera'  },
  { type: 'squat',         label: 'Agachamento',      desc: '10 repetições'              },
  { type: 'jumpingjack',   label: 'Polichinelo',      desc: '15 repetições'              },
  { type: 'photo',         label: 'Selfie',           desc: 'Prove que acordou'           },
  { type: 'write',         label: 'Escrita',          desc: 'Copie uma frase'             },
  { type: 'shake',         label: 'Agitar',           desc: 'Sacuda o celular'            },
  { type: 'bible',         label: 'Versículo',        desc: 'Leia um versículo'           },
  { type: 'anagram',       label: 'Anagrama',         desc: 'Monte a palavra'             },
  { type: 'colorsequence', label: 'Cores',            desc: 'Repita a sequência'          },
  { type: 'ab',            label: 'Abdominal',        desc: '10 repetições'              },
];

import { hasAccess } from '../../src/services/trialService';

export default function MissionsScreen() {
  const navigation = useNavigation<Nav>();

  const startMission = async (type: string) => {
    const access = await hasAccess();
    if (!access) {
      navigation.navigate('Paywall' as any);
      return;
    }
    navigation.navigate('Mission', { type });
  };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={s.header}>
          <AppText style={s.title}>Missões</AppText>
          <View style={s.trophyBadge}>
            <Ionicons name="trophy" size={14} color="#f59e0b" />
          </View>
        </View>

        {/* Hero card com mascote */}
        <View style={s.heroCard}>
          <View style={{ flex: 1 }}>
            <AppText style={s.heroTitle}>Escolha sua{'\n'}missão para{'\n'}desligar o alarme!</AppText>
          </View>
          <Image source={MASCOT_MISSIONS} style={s.mascot} resizeMode="contain" />
        </View>

        {/* Grid de missões com imagens PNG */}
        <View style={s.grid}>
          {MISSIONS.map((m) => {
            const img = MISSION_IMAGES[m.type];
            return (
              <TouchableOpacity
                key={m.type}
                style={s.missionCard}
                onPress={() => startMission(m.type)}
                activeOpacity={0.8}
              >
                <View style={s.missionIconWrap}>
                  {img ? (
                    <Image source={img} style={s.missionIconImg} resizeMode="contain" />
                  ) : (
                    <Ionicons name="flash-outline" size={26} color={PRIMARY} />
                  )}
                </View>
                <AppText style={s.missionLabel}>{m.label}</AppText>
                <AppText style={s.missionDesc}>{m.desc}</AppText>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={{ height: 20 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: BG },
  content: { padding: 16, paddingBottom: 100 },

  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
  title:       { fontSize: 28, fontFamily: fonts.extrabold ?? fonts.bold, color: '#fff' },
  trophyBadge: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#f59e0b22', alignItems: 'center', justifyContent: 'center' },

  heroCard:  { backgroundColor: CARD2, borderRadius: 20, padding: 20, flexDirection: 'row', alignItems: 'center', marginBottom: 20, minHeight: 120 },
  heroTitle: { fontSize: 20, fontFamily: fonts.extrabold ?? fonts.bold, color: '#fff', lineHeight: 28 },
  mascot:    { width: 100, height: 100 },

  grid:            { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  missionCard:     { width: '47%', backgroundColor: CARD, borderRadius: 16, padding: 14, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  missionIconWrap: { width: 60, height: 60, borderRadius: 16, backgroundColor: 'rgba(37,99,235,0.12)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  missionIconImg:  { width: 48, height: 48 },
  missionLabel:    { fontSize: 14, fontFamily: fonts.bold, color: '#fff', textAlign: 'center' },
  missionDesc:     { fontSize: 11, fontFamily: fonts.regular, color: '#94a3b8', textAlign: 'center' },
});
