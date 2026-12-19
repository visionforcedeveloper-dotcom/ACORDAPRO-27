import { useState, useEffect } from 'react';
import {
  View, TouchableOpacity, StyleSheet,
  Modal, ScrollView, DeviceEventEmitter, Image,
} from 'react-native';
import AppText from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { MissionType } from '../store/alarmStore';
import { fonts } from '../theme';
import { isUserPro } from '../services/trialService';
import { useNavigation, useIsFocused } from '@react-navigation/native';

const FREE_MISSIONS: MissionType[] = ['math', 'shake', 'write', 'memory'];
const MASCOT = require('../../assets/acordapro-assets-png/mascot-missions.png');

// Mapeamento missão → imagem PNG
const MISSION_ICONS: Record<string, any> = {
  math:          require('../../assets/icones_recortados_png/03_calculadora.png'),
  memory:        require('../../assets/icones_recortados_png/14_flashcards.png'),
  squat:         require('../../assets/icones_recortados_png/06_galo_agachado.png'),
  pushup:        require('../../assets/icones_recortados_png/02_galo_flexao.png'),
  jumpingjack:   require('../../assets/icones_recortados_png/07_galo_polichinelo.png'),
  ab:            require('../../assets/icones_recortados_png/abdominal.png'),
  objectHunt:    require('../../assets/icones_recortados_png/05_camera.png'),
  photo:         require('../../assets/icones_recortados_png/08_galo_self.png'),
  write:         require('../../assets/icones_recortados_png/01_tablet_letra_A.png'),
  shake:         require('../../assets/icones_recortados_png/10_celular.png'),
  bible:         require('../../assets/icones_recortados_png/11_livro_cruz.png'),
  anagram:       require('../../assets/icones_recortados_png/12_blocos_ABC.png'),
  colorsequence: require('../../assets/icones_recortados_png/13_cores.png'),
  random:        require('../../assets/icones_recortados_png/04_cerebro.png'),
  none:          require('../../assets/icones_recortados_png/09_bloco_anotacoes.png'),
};

interface MissionCard {
  type: MissionType;
  label: string;
  desc: string;
}

const MISSIONS: MissionCard[] = [
  { type: 'math',          label: 'Matemática',          desc: 'Resolva cálculos para desligar.'          },
  { type: 'memory',        label: 'Memória',              desc: 'Encontre os pares corretos.'              },
  { type: 'squat',         label: 'Agachamento',          desc: 'Faça os exercícios solicitados.'          },
  { type: 'pushup',        label: 'Flexões',              desc: 'Faça as flexões necessárias.'             },
  { type: 'jumpingjack',   label: 'Polichinelo',          desc: 'Faça polichinelos para sair da cama.'    },
  { type: 'ab',            label: 'Abdominal',            desc: 'Faça abdominais para despertar.'          },
  { type: 'objectHunt',    label: 'Caça ao objeto',       desc: 'Encontre um objeto pela câmera.'          },
  { type: 'photo',         label: 'Selfie',               desc: 'Tire uma selfie para provar que acordou.' },
  { type: 'write',         label: 'Digitação',            desc: 'Digite a frase sem errar.'                },
  { type: 'shake',         label: 'Agitar',               desc: 'Sacuda o celular para despertar.'         },
  { type: 'bible',         label: 'Versículo Bíblico',    desc: 'Leia um versículo para desligar.'         },
  { type: 'anagram',       label: 'Anagrama',             desc: 'Monte a palavra corretamente.'            },
  { type: 'colorsequence', label: 'Sequência de Cores',   desc: 'Repita a sequência de cores.'             },
  { type: 'random',        label: 'Aleatório',            desc: 'Uma missão surpresa para você!'           },
  { type: 'none',          label: 'Sem missão',           desc: 'Desligar com um único toque.'             },
];

function getMission(type: MissionType) {
  return MISSIONS.find(m => m.type === type) ?? MISSIONS[MISSIONS.length - 1];
}

function isFree(type: MissionType): boolean {
  return FREE_MISSIONS.includes(type) || type === 'none' || type === 'random';
}

const BG      = '#0d1117';
const CARD    = '#161b27';
const PRIMARY = '#2563eb';

export default function MissionSelector({
  selected,
  onSelect,
}: {
  selected: MissionType;
  onSelect: (m: MissionType) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pro, setPro]   = useState(false);
  const navigation      = useNavigation<any>();
  const isFocused       = useIsFocused();
  const current         = getMission(selected);

  useEffect(() => {
    isUserPro().then(setPro).catch(() => setPro(false));
  }, [open, isFocused]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('pro_status_changed', () => {
      isUserPro().then(setPro).catch(() => setPro(false));
    });
    return () => sub.remove();
  }, []);

  const handleSelect = (m: MissionCard) => {
    const locked = !pro && !isFree(m.type);
    if (locked) {
      setOpen(false);
      setTimeout(() => navigation.navigate('Paywall'), 300);
      return;
    }
    onSelect(m.type);
    setOpen(false);
  };

  return (
    <>
      {/* Trigger — linha simples com imagem PNG */}
      <TouchableOpacity style={s.trigger} onPress={() => setOpen(true)} activeOpacity={0.75}>
        <View style={s.triggerIconWrap}>
          <Image source={MISSION_ICONS[selected] ?? MISSION_ICONS['none']} style={s.triggerIconImg} resizeMode="contain" />
        </View>
        <View style={{ flex: 1 }}>
          <AppText style={s.triggerLabel}>Missão de despertar</AppText>
          <AppText style={s.triggerValue}>{current.label}</AppText>
        </View>
        <Ionicons name="chevron-forward" size={16} color="#475569" />
      </TouchableOpacity>

      {/* Modal tela cheia — lista vertical */}
      <Modal visible={open} animationType="slide" presentationStyle="fullScreen">
        <View style={s.screen}>
          {/* Header com mascote */}
          <View style={s.topRow}>
            <TouchableOpacity onPress={() => setOpen(false)} style={s.backBtn}>
              <Ionicons name="chevron-back" size={22} color="#fff" />
            </TouchableOpacity>
            <Image source={MASCOT} style={s.mascot} resizeMode="contain" />
          </View>

          <AppText style={s.title}>Escolha a missão</AppText>
          <AppText style={s.sub}>O que vai te forçar a sair da cama?</AppText>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.list}>
            {MISSIONS.map((m) => {
              const isSelected = selected === m.type;
              const locked     = !pro && !isFree(m.type);
              const iconImg    = MISSION_ICONS[m.type] ?? MISSION_ICONS['none'];

              return (
                <TouchableOpacity
                  key={m.type}
                  style={[s.card, isSelected && s.cardSelected, locked && s.cardLocked]}
                  onPress={() => handleSelect(m)}
                  activeOpacity={0.75}
                >
                  {/* Ícone PNG */}
                  <View style={[s.iconBox, locked && s.iconBoxLocked]}>
                    <Image source={iconImg} style={s.iconImg} resizeMode="contain" />
                  </View>

                  {/* Texto */}
                  <View style={{ flex: 1 }}>
                    <AppText style={[s.cardTitle, locked && s.cardTitleLocked]}>{m.label}</AppText>
                    <AppText style={[s.cardDesc, locked && s.cardDescLocked]}>{m.desc}</AppText>
                  </View>

                  {locked ? (
                    <View style={s.lockBadge}>
                      <Ionicons name="lock-closed" size={12} color="#888" />
                      <AppText style={s.lockText}>PRO</AppText>
                    </View>
                  ) : (
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={isSelected ? PRIMARY : '#3a3a3c'}
                    />
                  )}
                </TouchableOpacity>
              );
            })}

            {/* Banner XP */}
            <TouchableOpacity style={s.xpBanner} activeOpacity={0.8}>
              <View style={s.xpIcon}>
                <Ionicons name="trophy" size={20} color="#f59e0b" />
              </View>
              <View style={{ flex: 1 }}>
                <AppText style={s.xpText}>Complete missões e ganhe</AppText>
                <AppText style={s.xpSub}>XP para evoluir seu perfil!</AppText>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#475569" />
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  // Trigger
  trigger:         { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#1e2535', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  triggerIconWrap: { width: 48, height: 48, borderRadius: 12, backgroundColor: 'rgba(37,99,235,0.15)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  triggerIconImg:  { width: 36, height: 36 },
  triggerLabel:    { fontSize: 11, color: '#475569', fontFamily: fonts.regular, marginBottom: 2 },
  triggerValue:    { fontSize: 15, color: '#fff', fontFamily: fonts.bold },

  // Screen
  screen: { flex: 1, backgroundColor: BG },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingTop: 56, paddingHorizontal: 20 },
  backBtn:{ width: 40, height: 40, borderRadius: 20, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center' },
  mascot: { width: 110, height: 110, marginTop: -20 },

  title:  { fontSize: 28, fontFamily: fonts.extrabold ?? fonts.bold, color: '#fff', paddingHorizontal: 20, marginTop: 4 },
  sub:    { fontSize: 14, fontFamily: fonts.regular, color: '#475569', paddingHorizontal: 20, marginBottom: 16, marginTop: 4 },

  list: { paddingHorizontal: 16, gap: 8, paddingBottom: 48 },

  // Cards lista vertical
  card: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: CARD, borderRadius: 16,
    paddingVertical: 14, paddingHorizontal: 14, gap: 14,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
  },
  cardSelected: { borderColor: PRIMARY, backgroundColor: '#0d1b35' },
  cardLocked:   { opacity: 0.5 },

  iconBox:         { width: 52, height: 52, borderRadius: 14, backgroundColor: 'rgba(37,99,235,0.15)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  iconBoxLocked:   { backgroundColor: 'rgba(255,255,255,0.04)', opacity: 0.5 },
  iconBoxSelected: { backgroundColor: 'rgba(37,99,235,0.25)' },
  iconImg:         { width: 40, height: 40 },

  cardTitle:       { fontSize: 16, fontFamily: fonts.bold, color: '#fff' },
  cardTitleLocked: { color: '#3a3a3c' },
  cardDesc:        { fontSize: 12, fontFamily: fonts.regular, color: '#94a3b8', marginTop: 2, lineHeight: 16 },
  cardDescLocked:  { color: '#2a2a2c' },

  lockBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#1a1a1a', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4 },
  lockText:  { fontSize: 10, color: '#888', fontFamily: fonts.bold },

  // XP Banner
  xpBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#1a1a0a', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#f59e0b33', marginTop: 4 },
  xpIcon:   { width: 44, height: 44, borderRadius: 12, backgroundColor: '#f59e0b22', alignItems: 'center', justifyContent: 'center' },
  xpText:   { fontSize: 14, fontFamily: fonts.bold, color: '#fff' },
  xpSub:    { fontSize: 12, fontFamily: fonts.regular, color: '#94a3b8' },
});
