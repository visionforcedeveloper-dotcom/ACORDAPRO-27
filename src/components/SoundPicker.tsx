import { View, TouchableOpacity, StyleSheet, ScrollView, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useState, useCallback } from 'react';
import AppText from './AppText';
import { SOUNDS, playAlarmSound, stopAlarmSound } from '../services/soundService';
import { fonts } from '../theme';

const BG      = '#0d1117';
const CARD    = '#161b27';
const PRIMARY = '#2563eb';

interface Props {
  selected: string;
  onSelect: (id: string) => void;
}

export default function SoundPicker({ selected, onSelect }: Props) {
  const [visible,    setVisible]    = useState(false);
  const [previewing, setPreviewing] = useState<string | null>(null);

  const currentLabel = SOUNDS.find((s) => s.id === selected)?.label ?? 'Padrão';

  const handlePreview = useCallback(async (id: string) => {
    if (previewing === id) {
      await stopAlarmSound();
      setPreviewing(null);
    } else {
      await playAlarmSound(id, false);
      setPreviewing(id);
    }
  }, [previewing]);

  const handleCardPress = useCallback(async (id: string) => {
    onSelect(id);
    if (previewing !== id) {
      await playAlarmSound(id, false);
      setPreviewing(id);
    }
  }, [previewing, onSelect]);

  const handleClose = async () => {
    await stopAlarmSound();
    setPreviewing(null);
    setVisible(false);
  };

  return (
    <>
      {/* Trigger */}
      <TouchableOpacity style={s.trigger} onPress={() => setVisible(true)} activeOpacity={0.7}>
        <View style={s.triggerIcon}>
          <Ionicons name="musical-notes" size={18} color={PRIMARY} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText style={s.triggerLabel}>Som do alarme</AppText>
          <AppText style={s.triggerValue}>{currentLabel}</AppText>
        </View>
        <Ionicons name="chevron-forward" size={16} color="#475569" />
      </TouchableOpacity>

      {/* Modal */}
      <Modal
        visible={visible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={handleClose}
      >
        <View style={s.modal}>
          {/* Header */}
          <View style={s.header}>
            <AppText style={s.headerTitle}>Escolha o som</AppText>
            <TouchableOpacity onPress={handleClose} style={s.closeBtn}>
              <Ionicons name="close" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
          <AppText style={s.headerSub}>Toque para ouvir · toque novamente para selecionar</AppText>

          {/* Lista */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={s.list}
          >
            {SOUNDS.map((snd) => {
              const isSelected   = selected === snd.id;
              const isPreviewing = previewing === snd.id;

              return (
                <TouchableOpacity
                  key={snd.id}
                  style={[s.row, isSelected && s.rowSelected]}
                  onPress={() => handleCardPress(snd.id)}
                  activeOpacity={0.72}
                >
                  {/* Botão play/pause */}
                  <TouchableOpacity
                    style={[s.playBtn, isPreviewing && s.playBtnActive]}
                    onPress={() => handlePreview(snd.id)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons
                      name={isPreviewing ? 'pause' : 'play'}
                      size={15}
                      color={isPreviewing ? '#fff' : '#94a3b8'}
                    />
                  </TouchableOpacity>

                  {/* Nome */}
                  <AppText style={[s.label, isSelected && s.labelSelected]}>
                    {snd.label}
                  </AppText>

                  {/* Ondas sonoras animadas */}
                  {isPreviewing && (
                    <Ionicons name="volume-high-outline" size={14} color={PRIMARY} />
                  )}

                  {/* Radio */}
                  <View style={[s.radio, isSelected && s.radioActive]}>
                    {isSelected && <View style={s.radioDot} />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  // Trigger
  trigger: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 14, paddingHorizontal: 16, gap: 12,
    backgroundColor: '#1e2535', borderRadius: 14,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  triggerIcon:  { width: 36, height: 36, borderRadius: 10, backgroundColor: PRIMARY + '22', alignItems: 'center', justifyContent: 'center' },
  triggerLabel: { fontSize: 11, color: '#475569', fontFamily: fonts.regular, marginBottom: 2 },
  triggerValue: { fontSize: 15, color: '#fff', fontFamily: fonts.bold },

  // Modal
  modal:     { flex: 1, backgroundColor: BG },
  header:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 20, paddingBottom: 4 },
  headerTitle:{ fontSize: 20, fontFamily: fonts.bold, color: '#fff' },
  closeBtn:  { width: 34, height: 34, borderRadius: 17, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center' },
  headerSub: { fontSize: 12, color: '#475569', fontFamily: fonts.regular, paddingHorizontal: 16, marginBottom: 16 },

  // Lista
  list: { paddingHorizontal: 16, paddingBottom: 48, gap: 6 },

  // Card de som
  row: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: CARD, borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 14, gap: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
  },
  rowSelected: {
    borderColor: PRIMARY,
    backgroundColor: '#0d1b35',
  },

  // Botão play circular
  playBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  playBtnActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },

  label:         { flex: 1, fontSize: 15, color: '#fff', fontFamily: fonts.regular },
  labelSelected: { color: PRIMARY, fontFamily: fonts.semibold },

  radio:      { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: '#3a3a3c', alignItems: 'center', justifyContent: 'center' },
  radioActive:{ borderColor: PRIMARY },
  radioDot:   { width: 10, height: 10, borderRadius: 5, backgroundColor: PRIMARY },
});
