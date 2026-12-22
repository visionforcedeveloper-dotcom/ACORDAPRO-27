import React, { useState, useRef, useEffect } from 'react';
import {
  View, TextInput, ScrollView, TouchableOpacity,
  StyleSheet, Modal,
} from 'react-native';
import AppText from '../../../src/components/AppText';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../../src/navigation/AppNavigator';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAlarmStore, MissionType, RepeatDay } from '../../../src/store/alarmStore';
import { scheduleAlarm, cancelAlarm, getNextAlarmText } from '../../../src/services/alarmService';
import { fonts } from '../../../src/theme';
import TimePicker from '../../../src/components/TimePicker';
import MissionSelector from '../../../src/components/MissionSelector';
import Toggle from '../../../src/components/Toggle';
import SoundPicker from '../../../src/components/SoundPicker';
import { DEFAULT_SOUND_ID } from '../../../src/services/soundService';
import { REMINDER_OPTIONS } from '../../../src/services/reminderService';
import { useTranslation } from '../../../src/i18n';
import { hasAccess } from '../../../src/services/trialService';

const BG      = '#0d1117';
const CARD    = '#161b27';
const PRIMARY = '#2563eb';

type Nav   = StackNavigationProp<RootStackParamList>;
type Route = RouteProp<RootStackParamList, 'EditAlarm'>;

// ─── Volume Slider ────────────────────────────────────────────────────────────
import { PanResponder, Animated } from 'react-native';
function VolumeSliderInline({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const current    = useRef(value);
  const startValue = useRef(value);
  const [display, setDisplay]     = useState(Math.round(value * 100));
  const [trackWidth, setTrackWidth] = useState(260);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => { startValue.current = current.current; },
      onPanResponderMove: (_, gs) => {
        const raw = Math.max(0, Math.min(1, startValue.current + gs.dx / trackWidth));
        current.current = raw; setDisplay(Math.round(raw * 100));
      },
      onPanResponderRelease: (_, gs) => {
        const raw = Math.max(0, Math.min(1, startValue.current + gs.dx / trackWidth));
        current.current = raw; setDisplay(Math.round(raw * 100)); onChange(raw);
      },
    })
  ).current;
  const pct = display;
  const icon: React.ComponentProps<typeof Ionicons>['name'] =
    pct === 0 ? 'volume-mute-outline' : pct < 50 ? 'volume-low-outline' : 'volume-high-outline';
  return (
    <View style={vs.row}>
      <Ionicons name={icon} size={18} color="#94a3b8" />
      <View style={vs.track} onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)} {...pan.panHandlers}>
        <View style={[vs.fill, { width: `${pct}%` }]} />
        <View style={[vs.thumb, { left: `${pct}%`, marginLeft: -10 }]} />
      </View>
      <AppText style={vs.pct}>{pct}%</AppText>
    </View>
  );
}
const vs = StyleSheet.create({
  row:   { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  track: { flex: 1, height: 4, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 2, position: 'relative', justifyContent: 'center' },
  fill:  { position: 'absolute', left: 0, height: 4, backgroundColor: PRIMARY, borderRadius: 2 },
  thumb: { position: 'absolute', width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff', top: -8, elevation: 4 },
  pct:   { fontSize: 13, color: PRIMARY, fontWeight: '600', width: 36, textAlign: 'right' },
});

// ─── Reminder Picker ──────────────────────────────────────────────────────────
function ReminderPickerInline({ enabled, minutes, onToggle, onMinutesChange }: {
  enabled: boolean; minutes: number;
  onToggle: (v: boolean) => void; onMinutesChange: (v: number) => void;
}) {
  return (
    <View>
      <View style={rp.row}>
        <View style={{ flex: 1 }}>
          <AppText style={rp.label}>Lembrete de Hora</AppText>
          <AppText style={rp.sub}>Notificação antes do alarme tocar</AppText>
        </View>
        <Toggle value={enabled} onValueChange={onToggle} />
      </View>
      {enabled && (
        <View style={rp.optionsRow}>
          {REMINDER_OPTIONS.map((opt) => (
            <TouchableOpacity
              key={opt.value}
              style={[rp.chip, minutes === opt.value && rp.chipActive]}
              onPress={() => onMinutesChange(opt.value)}
            >
              <AppText style={[rp.chipText, minutes === opt.value && rp.chipTextActive]}>
                {opt.label}
              </AppText>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}
const rp = StyleSheet.create({
  row:        { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.08)' },
  label:      { fontSize: 15, color: '#fff' },
  sub:        { fontSize: 12, color: '#94a3b8', marginTop: 1 },
  optionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 16 },
  chip:       { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  chipActive: { backgroundColor: PRIMARY + '22', borderColor: PRIMARY },
  chipText:   { fontSize: 13, color: '#94a3b8', fontWeight: '500' },
  chipTextActive: { color: PRIMARY, fontWeight: '700' },
});

export default function EditAlarmScreen() {
  const navigation = useNavigation<Nav>();
  const route      = useRoute<Route>();
  const { id }     = route.params;
  const { alarms, updateAlarm, deleteAlarm } = useAlarmStore();
  const alarm = alarms.find((a) => a.id === id);

  // useEffect para navegação segura — não pode chamar goBack no corpo do componente
  useEffect(() => {
    if (!alarm) {
      if (navigation.canGoBack()) navigation.goBack();
      else navigation.replace('MainTabs' as any);
    }
  }, [alarm]);

  if (!alarm) return null;

  return <EditAlarmForm alarm={alarm} id={id} navigation={navigation} updateAlarm={updateAlarm} deleteAlarm={deleteAlarm} />;
}

function EditAlarmForm({ alarm, id, navigation, updateAlarm, deleteAlarm }: {
  alarm: any; id: string; navigation: Nav; updateAlarm: any; deleteAlarm: any;
}) {
  const { t } = useTranslation();
  const scrollRef = useRef<ScrollView>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [hour,   setHour]   = useState(alarm?.hour ?? 7);
  const [minute, setMinute] = useState(alarm?.minute ?? 0);
  const [label,  setLabel]  = useState(alarm?.label ?? '');
  const [repeatDays, setRepeatDays] = useState<RepeatDay[]>(alarm?.repeatDays ?? []);
  const [mission,    setMission]    = useState<MissionType>(alarm?.mission ?? 'none');
  const [snoozeEnabled, setSnooze]      = useState(alarm?.snoozeEnabled ?? false);
  const [snoozeMinutes, setSnoozeMinutes] = useState(alarm?.snoozeMinutes ?? 5);
  const [vibrate, setVibrate]   = useState(alarm?.vibrate ?? true);
  const [volume,  setVolume]    = useState(alarm?.volume ?? 0.8);
  const [sound,   setSound]     = useState(alarm?.sound ?? DEFAULT_SOUND_ID);
  const [reminderEnabled,  setReminderEnabled]  = useState(alarm?.reminderEnabled ?? false);
  const [reminderMinutes,  setReminderMinutes]  = useState(alarm?.reminderMinutes ?? 10);

  const dayLabels: string[] = t('days.abbr', { returnObjects: true }) as string[];

  const toggleDay = (day: RepeatDay) =>
    setRepeatDays((prev) => prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]);

  const handleSave = async () => {
    const access = await hasAccess();
    if (!access) { navigation.navigate('Paywall'); return; }
    const updated = {
      ...alarm, hour, minute, label, repeatDays, mission,
      snoozeEnabled, snoozeMinutes, vibrate, volume, sound,
      reminderEnabled, reminderMinutes,
    };
    updateAlarm(id, updated);
    navigation.goBack();
    cancelAlarm(id)
      .then(() => { if (updated.enabled) scheduleAlarm(updated); })
      .catch(() => { if (updated.enabled) scheduleAlarm(updated).catch(() => {}); });
  };

  const confirmAndDelete = () => {
    setConfirmDelete(false);
    cancelAlarm(id).catch(() => {});
    deleteAlarm(id);
    navigation.goBack();
  };

  const nextText = getNextAlarmText(hour, minute);

  return (
    <SafeAreaView style={s.safe}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.closeBtn}>
          <Ionicons name="chevron-back" size={24} color="#fff" />
        </TouchableOpacity>
        <AppText style={s.headerTitle}>Alarme de despertar</AppText>
        <TouchableOpacity style={s.saveBtn} onPress={handleSave}>
          <AppText style={s.saveBtnText}>Salvar</AppText>
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        bounces={false}
        overScrollMode="never"
      >
        {/* Nome */}
        <View style={s.card}>
          <TextInput
            style={s.nameInput}
            value={label}
            onChangeText={setLabel}
            placeholder="Nome do alarme"
            placeholderTextColor="#475569"
          />
        </View>

        {/* Próximo toque */}
        {alarm.enabled && (
          <AppText style={s.nextText}>Tocará {nextText}</AppText>
        )}

        {/* TimePicker */}
        <TimePicker
          hour={hour} minute={minute}
          onChange={(h, m) => { setHour(h); setMinute(m); }}
          onScrollBegin={() => scrollRef.current?.setNativeProps({ scrollEnabled: false })}
          onScrollEnd={() => scrollRef.current?.setNativeProps({ scrollEnabled: true })}
        />

        {/* Repetição */}
        <View style={s.section}>
          <AppText style={s.sectionTitle}>REPETIÇÃO</AppText>
          <View style={s.card}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.daysScroll}
            >
              <TouchableOpacity
                style={[s.dayPill, repeatDays.length === 7 && s.dayPillActive]}
                onPress={() => setRepeatDays(repeatDays.length === 7 ? [] : [0,1,2,3,4,5,6] as RepeatDay[])}
              >
                <AppText style={[s.dayPillText, repeatDays.length === 7 && s.dayPillTextActive]}>Diário</AppText>
              </TouchableOpacity>
              {dayLabels.map((d, i) => (
                <TouchableOpacity
                  key={i}
                  style={[s.dayBtn, repeatDays.includes(i as RepeatDay) && s.dayBtnActive]}
                  onPress={() => toggleDay(i as RepeatDay)}
                >
                  <AppText style={[s.dayText, repeatDays.includes(i as RepeatDay) && s.dayTextActive]}>
                    {d.substring(0, 3)}
                  </AppText>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>

        {/* Missão */}
        <View style={s.section}>
          <AppText style={s.sectionTitle}>MISSÃO</AppText>
          <View style={s.card}>
            <View style={{ padding: 12 }}>
              <MissionSelector selected={mission} onSelect={setMission} />
            </View>
          </View>
        </View>

        {/* Som */}
        <View style={s.section}>
          <AppText style={s.sectionTitle}>SOM DO ALARME</AppText>
          <View style={s.card}>
            <SoundPicker selected={sound} onSelect={setSound} />
            <View style={s.separator} />
            <VolumeSliderInline value={volume} onChange={setVolume} />
            <View style={s.separator} />
            <ReminderPickerInline
              enabled={reminderEnabled}
              minutes={reminderMinutes}
              onToggle={setReminderEnabled}
              onMinutesChange={setReminderMinutes}
            />
          </View>
        </View>

        {/* Configurações */}
        <View style={s.section}>
          <AppText style={s.sectionTitle}>CONFIGURAÇÕES</AppText>
          <View style={s.card}>
            <View style={s.row}>
              <AppText style={s.rowLabel}>Soneca</AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {snoozeEnabled && (
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    {[1, 5, 10, 15].map((min) => (
                      <TouchableOpacity
                        key={min}
                        style={[s.chip, snoozeMinutes === min && s.chipActive]}
                        onPress={() => setSnoozeMinutes(min)}
                      >
                        <AppText style={[s.chipText, snoozeMinutes === min && s.chipTextActive]}>{min}m</AppText>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                <Toggle value={snoozeEnabled} onValueChange={setSnooze} />
              </View>
            </View>
            <View style={s.separator} />
            <View style={[s.row, { borderBottomWidth: 0 }]}>
              <AppText style={s.rowLabel}>Vibrar</AppText>
              <Toggle value={vibrate} onValueChange={setVibrate} />
            </View>
          </View>
        </View>

        {/* Excluir */}
        <TouchableOpacity style={s.deleteBtn} onPress={() => setConfirmDelete(true)} activeOpacity={0.7}>
          <Ionicons name="trash-outline" size={18} color="#ef4444" />
          <AppText style={s.deleteBtnText}>Excluir alarme</AppText>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Modal de confirmação */}
      <Modal transparent visible={confirmDelete} animationType="fade" onRequestClose={() => setConfirmDelete(false)}>
        <View style={s.confirmOverlay}>
          <View style={s.confirmBox}>
            <AppText style={s.confirmTitle}>Excluir alarme</AppText>
            <AppText style={s.confirmSub}>Esta ação não pode ser desfeita.</AppText>
            <View style={s.confirmBtns}>
              <TouchableOpacity style={s.confirmCancel} onPress={() => setConfirmDelete(false)}>
                <AppText style={s.confirmCancelText}>Cancelar</AppText>
              </TouchableOpacity>
              <TouchableOpacity style={s.confirmDelete} onPress={confirmAndDelete}>
                <AppText style={s.confirmDeleteText}>Excluir</AppText>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: BG },
  header:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  closeBtn:    { padding: 4 },
  headerTitle: { fontSize: 17, fontWeight: '600', color: '#fff' },
  saveBtn:     { paddingHorizontal: 14, paddingVertical: 6, backgroundColor: PRIMARY, borderRadius: 10 },
  saveBtnText: { fontSize: 14, fontFamily: fonts.bold, color: '#fff' },

  content:  { padding: 16, gap: 16, paddingBottom: 40 },
  nextText: { textAlign: 'center', fontSize: 13, color: '#94a3b8' },

  card:      { backgroundColor: CARD, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  nameInput: { padding: 16, fontSize: 17, fontWeight: '600', color: '#fff' },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.08)', marginHorizontal: 16 },

  section:      { gap: 6 },
  sectionTitle: { fontSize: 12, color: '#475569', letterSpacing: 0.5, marginLeft: 4 },

  row:      { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  rowLabel: { flex: 1, fontSize: 15, color: '#fff' },

  daysScroll:   { flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingVertical: 12 },
  dayBtn:       { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  dayBtnActive: { backgroundColor: PRIMARY },
  dayText:      { fontSize: 10, color: '#475569', fontWeight: '600' },
  dayTextActive:{ color: '#fff' },
  dayPill:      { height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  dayPillActive:{ backgroundColor: PRIMARY },
  dayPillText:  { fontSize: 13, color: '#475569', fontWeight: '600' },
  dayPillTextActive: { color: '#fff', fontWeight: '700' },

  chip:          { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  chipActive:    { backgroundColor: PRIMARY + '22', borderColor: PRIMARY },
  chipText:      { fontSize: 12, color: '#475569', fontWeight: '600' },
  chipTextActive:{ color: PRIMARY },

  deleteBtn:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#ef444415', borderRadius: 16, paddingVertical: 16, borderWidth: 1, borderColor: '#ef444430' },
  deleteBtnText: { color: '#ef4444', fontSize: 15, fontFamily: fonts.semibold },

  confirmOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  confirmBox:     { backgroundColor: '#161b27', borderRadius: 20, padding: 24, width: '100%', gap: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  confirmTitle:   { fontSize: 18, fontFamily: fonts.bold, color: '#fff', textAlign: 'center' },
  confirmSub:     { fontSize: 14, color: '#94a3b8', textAlign: 'center', marginBottom: 8 },
  confirmBtns:    { flexDirection: 'row', gap: 10 },
  confirmCancel:  { flex: 1, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  confirmCancelText: { color: '#fff', fontSize: 15, fontFamily: fonts.semibold },
  confirmDelete:  { flex: 1, backgroundColor: '#ef4444', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  confirmDeleteText: { color: '#fff', fontSize: 15, fontFamily: fonts.bold },
});
