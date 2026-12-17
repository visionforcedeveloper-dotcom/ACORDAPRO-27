import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  Modal, Image, Dimensions, FlatList,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Video, ResizeMode } from 'expo-av';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, radius } from '../theme';
import { formatTime } from '../services/alarmService';

const { width: W } = Dimensions.get('window');

// ─── Vídeos "Em Alta" (bundled) ───────────────────────────────────────────────
const VIDEO_SOURCES: { id: string; source: any }[] = [
  { id: 'video_1',  source: require('../../assets/img-acordapro/videos/IMG_0361_1.mp4') },
  { id: 'video_2',  source: require('../../assets/img-acordapro/videos/IMG_0362_1.mp4') },
  { id: 'video_3',  source: require('../../assets/img-acordapro/videos/IMG_0386.mp4') },
  { id: 'video_4',  source: require('../../assets/img-acordapro/videos/IMG_0387.mp4') },
  { id: 'video_5',  source: require('../../assets/img-acordapro/videos/IMG_0390.mp4') },
  { id: 'video_6',  source: require('../../assets/img-acordapro/videos/IMG_0400.mp4') },
  { id: 'video_7',  source: require('../../assets/img-acordapro/videos/IMG_0401.mp4') },
  { id: 'video_8',  source: require('../../assets/img-acordapro/videos/IMG_0403.mp4') },
  { id: 'video_9',  source: require('../../assets/img-acordapro/videos/IMG_0415.mp4') },
  { id: 'video_10', source: require('../../assets/img-acordapro/videos/IMG_0417.mp4') },
  { id: 'video_11', source: require('../../assets/img-acordapro/videos/IMG_0418.mp4') },
];

// ─── Imagens locais organizadas por categoria ────────────────────────────────
// require() ESTÁTICO obrigatório — Metro não suporta paths dinâmicos.
export const BUILTIN_CATEGORIES: {
  label: string;
  icon: string;
  isVideo?: boolean;
  items: { id: string; source: any }[];
}[] = [
  {
    label: 'Em Alta', icon: 'flame', isVideo: true,
    items: VIDEO_SOURCES,
  },
  {
    label: 'Animais', icon: 'paw',
    items: [
      { id: 'animais_1', source: require('../../assets/img-acordapro/animais/photo_5116308499657854016_w.jpg') },
      { id: 'animais_2', source: require('../../assets/img-acordapro/animais/photo_5116308499657854017_w.jpg') },
      { id: 'animais_3', source: require('../../assets/img-acordapro/animais/photo_5116308499657854018_w.jpg') },
      { id: 'animais_4', source: require('../../assets/img-acordapro/animais/photo_5116308499657854019_w.jpg') },
      { id: 'animais_5', source: require('../../assets/img-acordapro/animais/photo_5116308499657854020_w.jpg') },
      { id: 'animais_6', source: require('../../assets/img-acordapro/animais/photo_5116308499657854048_w (1).jpg') },
    ],
  },
  {
    label: 'Bíblicos', icon: 'book',
    items: [
      { id: 'biblicos_1', source: require('../../assets/img-acordapro/biblicos/1.png') },
      { id: 'biblicos_2', source: require('../../assets/img-acordapro/biblicos/2.png') },
      { id: 'biblicos_3', source: require('../../assets/img-acordapro/biblicos/3.png') },
      { id: 'biblicos_4', source: require('../../assets/img-acordapro/biblicos/4.png') },
      { id: 'biblicos_5', source: require('../../assets/img-acordapro/biblicos/5.png') },
      { id: 'biblicos_6', source: require('../../assets/img-acordapro/biblicos/6.png') },
      { id: 'biblicos_7', source: require('../../assets/img-acordapro/biblicos/photo_5116308499657854078_y.jpg') },
      { id: 'biblicos_8', source: require('../../assets/img-acordapro/biblicos/photo_5116308499657854080_w.jpg') },
      { id: 'biblicos_9', source: require('../../assets/img-acordapro/biblicos/photo_5116308499657854081_w.jpg') },
    ],
  },
  {
    label: 'Carros', icon: 'car',
    items: [
      { id: 'carros_1', source: require('../../assets/img-acordapro/carros/photo_5116308499657854015_w.jpg') },
      { id: 'carros_2', source: require('../../assets/img-acordapro/carros/photo_5116308499657854021_w.jpg') },
      { id: 'carros_3', source: require('../../assets/img-acordapro/carros/photo_5116308499657854022_w.jpg') },
      { id: 'carros_4', source: require('../../assets/img-acordapro/carros/photo_5116308499657854023_w.jpg') },
      { id: 'carros_5', source: require('../../assets/img-acordapro/carros/photo_5116308499657854024_w.jpg') },
      { id: 'carros_6', source: require('../../assets/img-acordapro/carros/photo_5116308499657854025_w.jpg') },
      { id: 'carros_7', source: require('../../assets/img-acordapro/carros/photo_5116308499657854026_w.jpg') },
      { id: 'carros_8', source: require('../../assets/img-acordapro/carros/photo_5116308499657854027_w.jpg') },
    ],
  },
  {
    label: 'Motivação', icon: 'flame', isVideo: false,
    items: [
      { id: 'motivacao_1', source: require('../../assets/img-acordapro/motivacao/photo_5116308499657854070_w.jpg') },
      { id: 'motivacao_2', source: require('../../assets/img-acordapro/motivacao/photo_5116308499657854071_y.jpg') },
      { id: 'motivacao_3', source: require('../../assets/img-acordapro/motivacao/photo_5116308499657854073_y.jpg') },
      { id: 'motivacao_4', source: require('../../assets/img-acordapro/motivacao/photo_5116308499657854074_y.jpg') },
      { id: 'motivacao_5', source: require('../../assets/img-acordapro/motivacao/photo_5116308499657854075_w.jpg') },
      { id: 'motivacao_6', source: require('../../assets/img-acordapro/motivacao/photo_5116308499657854076_w.jpg') },
      { id: 'motivacao_7', source: require('../../assets/img-acordapro/motivacao/photo_5116308499657854077_w.jpg') },
    ],
  },
  {
    label: 'Paisagem', icon: 'image',
    items: [
      { id: 'paisagem_1',  source: require('../../assets/img-acordapro/paisagem/photo_5116308499657854014_w.jpg') },
      { id: 'paisagem_2',  source: require('../../assets/img-acordapro/paisagem/photo_5116308499657854029_w.jpg') },
      { id: 'paisagem_3',  source: require('../../assets/img-acordapro/paisagem/photo_5116308499657854030_w.jpg') },
      { id: 'paisagem_4',  source: require('../../assets/img-acordapro/paisagem/photo_5116308499657854031_w.jpg') },
      { id: 'paisagem_5',  source: require('../../assets/img-acordapro/paisagem/photo_5116308499657854032_w.jpg') },
      { id: 'paisagem_6',  source: require('../../assets/img-acordapro/paisagem/photo_5116308499657854033_w.jpg') },
      { id: 'paisagem_7',  source: require('../../assets/img-acordapro/paisagem/photo_5116308499657854034_w.jpg') },
      { id: 'paisagem_8',  source: require('../../assets/img-acordapro/paisagem/photo_5116308499657854036_w.jpg') },
      { id: 'paisagem_9',  source: require('../../assets/img-acordapro/paisagem/photo_5116308499657854037_w.jpg') },
      { id: 'paisagem_10', source: require('../../assets/img-acordapro/paisagem/photo_5116308499657854045_w.jpg') },
      { id: 'paisagem_11', source: require('../../assets/img-acordapro/paisagem/photo_5116308499657854046_w (1).jpg') },
      { id: 'paisagem_12', source: require('../../assets/img-acordapro/paisagem/photo_5116308499657854046_w.jpg') },
      { id: 'paisagem_13', source: require('../../assets/img-acordapro/paisagem/photo_5116308499657854047_w.jpg') },
    ],
  },
  {
    label: 'Universo', icon: 'planet',
    items: [
      { id: 'universo_1', source: require('../../assets/img-acordapro/universo/photo_5116308499657854060_w.jpg') },
      { id: 'universo_2', source: require('../../assets/img-acordapro/universo/photo_5116308499657854061_w.jpg') },
      { id: 'universo_3', source: require('../../assets/img-acordapro/universo/photo_5116308499657854062_w.jpg') },
      { id: 'universo_4', source: require('../../assets/img-acordapro/universo/photo_5116308499657854063_w.jpg') },
      { id: 'universo_5', source: require('../../assets/img-acordapro/universo/photo_5116308499657854064_w.jpg') },
      { id: 'universo_6', source: require('../../assets/img-acordapro/universo/photo_5116308499657854065_y.jpg') },
      { id: 'universo_7', source: require('../../assets/img-acordapro/universo/photo_5116308499657854066_w.jpg') },
    ],
  },
];

// Mapa flat id → source para lookup rápido
const BUILTIN_MAP: Record<string, any> = {};
BUILTIN_CATEGORIES.forEach((cat) =>
  cat.items.forEach((item) => { BUILTIN_MAP[item.id] = item.source; })
);

/**
 * Dado um wallpaper id (ex: "carros_3"), retorna o source do require().
 * Retorna null se não for builtin — nesse caso trata como URI remota.
 */
export function resolveBuiltinWallpaper(id: string): any | null {
  return BUILTIN_MAP[id] ?? null;
}

// ─── Thumb card para imagens locais ──────────────────────────────────────────
function BuiltinThumb({ source, selected, onPress, isVideo }: {
  source: any; selected: boolean; onPress: () => void; isVideo?: boolean;
}) {
  return (
    <TouchableOpacity style={[ts.card, selected && ts.cardActive]} onPress={onPress} activeOpacity={0.8}>
      {isVideo ? (
        <Video
          source={source}
          style={StyleSheet.absoluteFill}
          resizeMode={ResizeMode.COVER}
          isLooping
          shouldPlay
          isMuted
          useNativeControls={false}
        />
      ) : (
        <Image source={source} style={ts.img} resizeMode="cover" />
      )}
      {selected && (
        <View style={ts.check}><Ionicons name="checkmark" size={12} color="#fff" /></View>
      )}
    </TouchableOpacity>
  );
}

const ts = StyleSheet.create({
  card: {
    width: 100, height: 150, borderRadius: 12,
    backgroundColor: '#111', overflow: 'hidden',
    borderWidth: 2, borderColor: 'transparent',
  },
  cardActive: { borderColor: colors.primary },
  img: {
    width: 100, height: 150,
  },
  check: {
    position: 'absolute', top: 6, right: 6,
    backgroundColor: colors.primary, borderRadius: 10,
    width: 20, height: 20, alignItems: 'center', justifyContent: 'center',
  },
});

// ─── Prévia miniatura (phone mockup) ─────────────────────────────────────────
function AlarmPreview({ wallpaper, hour, minute, label, mission }: {
  wallpaper: string | null; hour: number; minute: number; label: string; mission: string;
}) {
  const timeStr = formatTime(hour, minute);
  const builtinSource = wallpaper ? resolveBuiltinWallpaper(wallpaper) : null;
  const isBuiltinVideo = wallpaper?.startsWith('video_');

  const phoneW = W * 0.42;
  const phoneH = phoneW * 2.1;

  return (
    <View style={[ps.phone, { width: phoneW, height: phoneH }]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0d0b1e' }]} />
      {builtinSource && (
        isBuiltinVideo ? (
          <Video
            source={builtinSource}
            style={{ position: 'absolute', width: phoneW, height: phoneH }}
            resizeMode={ResizeMode.COVER}
            isLooping
            shouldPlay
            isMuted
            useNativeControls={false}
          />
        ) : (
          <Image
            source={builtinSource}
            style={{ position: 'absolute', width: phoneW, height: phoneH }}
            resizeMode="cover"
          />
        )
      )}
      <View style={ps.overlay} />
      <View style={ps.content}>
        <Text style={ps.time}>{timeStr}</Text>
        <Text style={ps.alarmLabel}>{label || 'Alarme'}</Text>
        {mission !== 'none' && (
          <View style={ps.missionBadge}>
            <Text style={ps.missionText}>Missão necessária</Text>
          </View>
        )}
      </View>
      <View style={ps.dismissBtn}>
        <Text style={ps.dismissText}>{mission !== 'none' ? 'Iniciar Missão' : 'Desligar'}</Text>
      </View>
    </View>
  );
}

const ps = StyleSheet.create({
  phone: {
    borderRadius: 20, overflow: 'hidden',
    borderWidth: 2, borderColor: colors.border,
    justifyContent: 'space-between', padding: 12,
  },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  content: { alignItems: 'center', marginTop: 16, gap: 3 },
  time: { fontSize: 28, fontWeight: '100', color: '#fff', letterSpacing: -1 },
  alarmLabel: { fontSize: 8, color: colors.primary, fontWeight: '600' },
  missionBadge: {
    marginTop: 4, paddingHorizontal: 6, paddingVertical: 2,
    borderRadius: 20, borderWidth: 1, borderColor: '#64d2ff',
    backgroundColor: '#64d2ff22',
  },
  missionText: { color: '#64d2ff', fontSize: 7 },
  dismissBtn: {
    backgroundColor: colors.primary, borderRadius: 8,
    paddingVertical: 7, alignItems: 'center',
  },
  dismissText: { color: '#fff', fontWeight: '700', fontSize: 9 },
});

// ─── Modal de seleção ─────────────────────────────────────────────────────────
function WallpaperModal({ visible, selected, onSelect, onClose }: {
  visible: boolean; selected: string;
  onSelect: (id: string) => void; onClose: () => void;
}) {
  const [localSelected, setLocalSelected] = useState(selected);

  useEffect(() => { setLocalSelected(selected); }, [selected, visible]);

  const handleConfirm = () => { onSelect(localSelected); onClose(); };

  const renderThumb = useCallback(({ item }: { item: { id: string; source: any } }) => {
    const isVideo = item.id.startsWith('video_');
    return (
      <BuiltinThumb
        source={item.source}
        selected={localSelected === item.id}
        isVideo={isVideo}
        onPress={() => setLocalSelected(item.id)}
      />
    );
  }, [localSelected]);

  const keyExtractor = useCallback((item: { id: string }) => item.id, []);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={ms.container}>
        <View style={ms.header}>
          <TouchableOpacity onPress={onClose} style={ms.closeBtn}>
            <Ionicons name="close" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={ms.title}>Escolha o fundo</Text>
          <TouchableOpacity onPress={handleConfirm} style={ms.confirmBtn}>
            <Text style={ms.confirmText}>OK</Text>
          </TouchableOpacity>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={ms.content}>
          {BUILTIN_CATEGORIES.map((cat) => (
            <View key={cat.label} style={ms.catWrap}>
              <Text style={ms.catLabel}>{cat.label}</Text>
              <FlatList
                data={cat.items}
                renderItem={renderThumb}
                keyExtractor={keyExtractor}
                horizontal
                showsHorizontalScrollIndicator={false}
                initialNumToRender={3}
                maxToRenderPerBatch={4}
                windowSize={3}
                contentContainerStyle={ms.row}
                removeClippedSubviews={!cat.isVideo}
              />
            </View>
          ))}
        </ScrollView>

        <View style={ms.footer}>
          <TouchableOpacity style={ms.footerBtn} onPress={handleConfirm}>
            <Text style={ms.footerBtnText}>Aplicar fundo</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const ms = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderBottomWidth: 0.5, borderBottomColor: colors.separator,
  },
  title: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  closeBtn: { padding: 6 },
  confirmBtn: { padding: 6 },
  confirmText: { fontSize: 16, fontWeight: '700', color: colors.primary },
  content: { padding: spacing.md, gap: 24, paddingBottom: 100 },
  catWrap: { gap: 10 },
  catLabel: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  row: { flexDirection: 'row', gap: 8 },
  footer: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    padding: spacing.md, paddingBottom: spacing.lg,
    backgroundColor: colors.background,
    borderTopWidth: 0.5, borderTopColor: colors.separator,
  },
  footerBtn: {
    backgroundColor: colors.primary, borderRadius: radius.md,
    paddingVertical: 16, alignItems: 'center',
  },
  footerBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});

// ─── Componente principal ─────────────────────────────────────────────────────
interface Props {
  selected: string; onSelect: (id: string) => void;
  hour: number; minute: number; label: string; mission: string;
}

export default function WallpaperPicker({ selected, onSelect, hour, minute, label, mission }: Props) {
  const [modalVisible, setModalVisible] = useState(false);

  return (
    <View style={cs.wrap}>
      <View style={cs.row}>
        <AlarmPreview
          wallpaper={selected || null}
          hour={hour} minute={minute}
          label={label} mission={mission}
        />
        <TouchableOpacity style={cs.card} onPress={() => setModalVisible(true)} activeOpacity={0.8}>
          <View style={cs.iconWrap}>
            <Ionicons name="image-outline" size={28} color={colors.primary} />
          </View>
          <Text style={cs.cardTitle}>Fundo do alarme</Text>
          <Text style={cs.cardSub}>{selected ? 'Selecionado' : 'Toque para escolher'}</Text>
          <View style={cs.arrowWrap}>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </View>
        </TouchableOpacity>
      </View>

      <WallpaperModal
        visible={modalVisible}
        selected={selected}
        onSelect={onSelect}
        onClose={() => setModalVisible(false)}
      />
    </View>
  );
}

const cs = StyleSheet.create({
  wrap: { gap: 6 },
  row: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.card, borderRadius: radius.md,
    padding: spacing.md, gap: spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  card: { flex: 1, gap: 6 },
  iconWrap: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: colors.primaryDim,
    alignItems: 'center', justifyContent: 'center',
  },
  cardTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  cardSub: { fontSize: 12, color: colors.textMuted },
  arrowWrap: { marginTop: 4 },
});
