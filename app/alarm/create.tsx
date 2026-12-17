import { useState, useRef } from 'react';
import {
  View, TextInput, ScrollView, TouchableOpacity,
  StyleSheet, PanResponder,
} from 'react-native';import AppText from '../../src/components/AppText';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RootStackParamList } from '../../src/navigation/AppNavigator';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAlarmStore, MissionType, RepeatDay } from '../../src/store/alarmStore';
import { scheduleAlarm, getNextAlarmText } from '../../src/services/alarmService';
import { trackEvent, trackAlarm } from '../../src/services/analyticsService';
import { colors, spacing, radius } from '../../src/theme';
import { fonts } from '../../src/theme';
import TimePicker from '../../src/components/TimePicker';
import MissionSelector from '../../src/components/MissionSelector';
import Toggle from '../../src/components/Toggle';
import SoundPicker from '../../src/components/SoundPicker';
import { DEFAULT_SOUND_ID } from '../../src/services/soundService';
import { REMINDER_OPTIONS } from '../../src/services/reminderService';
import { hasAccess } from '../../src/services/trialService';
import { useTranslation } from '../../src/i18n';
import { scheduleDisabledAlarmNotification, cancelDisabledAlarmNotification } from '../../src/services/notificationService';

const BG      = '#0d1117';
const CARD    = '#161b27';
const PRIMARY = '#2563eb';

// ─── Volume Slider ────────────────────────────────────────────────────────────
function VolumeSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const current    = useRef(value);
  const startValue = useRef(value);
  const [display, setDisplay]     = useState(Math.round(value * 100));
  const [trackWidth, setTrackWidth] = useState(260);

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder:        () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder:         () => true,
      onMoveShouldSetPanResponderCapture:  () => true,
      onPanResponderTerminationRequest:    () => false,
      onPanResponderGrant: () => { startValue.current = current.current; },
      onPanResponderMove: (_, gs) => {
        const raw = Math.max(0, Math.min(1, startValue.current + gs.dx / trackWidth));
        current.current = raw;
        setDisplay(Math.round(raw * 100));
      },
      onPanResponderRelease: (_, gs) => {
        const raw = Math.max(0, Math.min(1, startValue.current + gs.dx / trackWidth));
        current.current = raw;
        setDisplay(Math.round(raw * 100));
        onChange(raw);
      },
    })
  ).current;

  const pct  = display;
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
function ReminderPicker({ enabled, minutes, onToggle, onMinutesChange }: {
  enabled: boolean; minutes: number;
  onToggle: (v: boolean) => void; onMinutesChange: (v: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <View>
      <View style={rp.row}>
        <View style={{ flex: 1 }}>
          <AppText style={rp.label}>{t('createAlarm.reminder')}</AppText>
          <AppText style={rp.sub}>{t('createAlarm.reminderSub')}</AppText>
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

// ─── Tela principal ───────────────────────────────────────────────────────────
type Nav = StackNavigationProp<RootStackParamList>;

export default function CreateAlarmScreen() {
  const navigation = useNavigation<Nav>();
  const addAlarm   = useAlarmStore((s) => s.addAlarm);
  const scrollRef  = useRef<ScrollView>(null);
  const { t } = useTranslation();
  const dayLabels: string[] = t('days.abbr', { returnObjects: true }) as string[];

  const [hour, setHour]           = useState(7);
  const [minute, setMinute]       = useState(0);
  const [label, setLabel]         = useState('');
  const [repeatDays, setRepeatDays] = useState<RepeatDay[]>([]);
  const [mission, setMission]     = useState<MissionType>('none');
  const [snoozeEnabled, setSnooze]      = useState(false);
  const [snoozeMinutes, setSnoozeMinutes] = useState(5);
  const [vibrate, setVibrate]     = useState(true);
  const [volume, setVolume]       = useState(0.8);
  const [sound, setSound]         = useState(DEFAULT_SOUND_ID);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderMinutes, setReminderMinutes] = useState(10);

  const toggleDay = (day: RepeatDay) =>
    setRepeatDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );

  const handleSave = async () => {
    const access = await hasAccess();
    if (!access) { navigation.navigate('Paywall'); return; }
    const alarm = {
      id: Date.now().toString(),
      hour, minute,
      label: label.trim() || t('createAlarm.namePlaceholder'),
      enabled: true,
      repeatDays, mission,
      missionDifficulty: 'medium' as const,
      snoozeEnabled, snoozeMinutes, sound, vibrate, volume,
      reminderEnabled, reminderMinutes,
    };
    addAlarm(alarm);
    navigation.goBack();
    scheduleAlarm(alarm).catch(() => {});
    trackAlarm('created', alarm).catch(() => {});
    trackEvent('alarm_created', { alarm_id: alarm.id, mission: alarm.mission }).catch(() => {});
  };

  const nextText = getNextAlarmText(hour, minute);

  return (
    <SafeAreaView style={cr.safe}>
      {/* Header */}
      <View style={cr.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={cr.closeBtn}>
          <Ionicons name="chevron-back" size={24} color="#fff" />
        </TouchableOpacity>
        <AppText style={cr.headerTitle}>{t('createAlarm.title')}</AppText>
        <TouchableOpacity style={cr.saveTopBtn} onPress={handleSave}>
          <AppText style={cr.saveTopText}>Salvar</AppText>
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={cr.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        bounces={false}
        overScrollMode="never"
      >
        {/* Nome */}
        <View style={cr.card}>
          <TextInput
            style={cr.nameInput}
            value={label}
            onChangeText={setLabel}
            placeholder={t('createAlarm.namePlaceholder')}
            placeholderTextColor="#475569"
          />
        </View>

        {/* Próximo toque */}
        <AppText style={cr.nextText}>{t('createAlarm.ringsOn', { when: nextText })}</AppText>

        {/* TimePicker */}
        <TimePicker
          hour={hour} minute={minute}
          onChange={(h, m) => { setHour(h); setMinute(m); }}
          onScrollBegin={() => scrollRef.current?.setNativeProps({ scrollEnabled: false })}
          onScrollEnd={() => scrollRef.current?.setNativeProps({ scrollEnabled: true })}
        />

        {/* Repetição */}
        <View style={cr.section}>
          <AppText style={cr.sectionTitle}>{t('createAlarm.repeat')}</AppText>
          <View style={cr.card}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={cr.daysScroll}
            >
              {/* Botão "Diário" */}
              <TouchableOpacity
                style={[cr.dayPill, repeatDays.length === 7 && cr.dayPillActive]}
                onPress={() => {
                  if (repeatDays.length === 7) {
                    setRepeatDays([]);
                  } else {
                    setRepeatDays([0,1,2,3,4,5,6] as RepeatDay[]);
                  }
                }}
              >
                <AppText style={[cr.dayPillText, repeatDays.length === 7 && cr.dayPillTextActive]}>
                  Diário
                </AppText>
              </TouchableOpacity>
              {/* Dias individuais */}
              {dayLabels.map((d, i) => (
                <TouchableOpacity
                  key={i}
                  style={[cr.dayBtn, repeatDays.includes(i as RepeatDay) && cr.dayBtnActive]}
                  onPress={() => toggleDay(i as RepeatDay)}
                >
                  <AppText style={[cr.dayText, repeatDays.includes(i as RepeatDay) && cr.dayTextActive]}>
                    {d.substring(0, 3)}
                  </AppText>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>

        {/* Som */}
        <View style={cr.section}>
          <AppText style={cr.sectionTitle}>{t('createAlarm.soundSection')}</AppText>
          <View style={cr.card}>
            <SoundPicker selected={sound} onSelect={setSound} />
            <View style={cr.separator} />
            <VolumeSlider value={volume} onChange={setVolume} />
            <View style={cr.separator} />
            <ReminderPicker
              enabled={reminderEnabled}
              minutes={reminderMinutes}
              onToggle={setReminderEnabled}
              onMinutesChange={setReminderMinutes}
            />
          </View>
        </View>

        {/* Missão */}
        <View style={cr.section}>
          <AppText style={cr.sectionTitle}>{t('createAlarm.missionSection')}</AppText>
          <View style={cr.card}>
            <View style={{ padding: 12 }}>
              <MissionSelector selected={mission} onSelect={setMission} />
            </View>
          </View>
        </View>

        {/* Configurações */}
        <View style={cr.section}>
          <AppText style={cr.sectionTitle}>{t('createAlarm.customSection')}</AppText>
          <View style={cr.card}>
            <View style={cr.row}>
              <AppText style={cr.rowLabel}>{t('createAlarm.snooze')}</AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {snoozeEnabled && (
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    {[1, 5, 10, 15].map((min) => (
                      <TouchableOpacity
                        key={min}
                        style={[cr.chip, snoozeMinutes === min && cr.chipActive]}
                        onPress={() => setSnoozeMinutes(min)}
                      >
                        <AppText style={[cr.chipText, snoozeMinutes === min && cr.chipTextActive]}>
                          {min}m
                        </AppText>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                <Toggle value={snoozeEnabled} onValueChange={setSnooze} />
              </View>
            </View>
            <View style={cr.separator} />
            <View style={[cr.row, { borderBottomWidth: 0 }]}>
              <AppText style={cr.rowLabel}>{t('createAlarm.vibrate')}</AppText>
              <Toggle value={vibrate} onValueChange={setVibrate} />
            </View>
          </View>
        </View>

        <View style={{ height: 20 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const cr = StyleSheet.create({
  safe:        { flex: 1, backgroundColor: BG },
  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  closeBtn:    { padding: 4 },
  headerTitle: { fontSize: 17, fontWeight: '600', color: '#fff' },
  saveTopBtn:  { paddingHorizontal: 14, paddingVertical: 6, backgroundColor: PRIMARY, borderRadius: 10 },
  saveTopText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  content:     { padding: 16, gap: 16, paddingBottom: 110 },
  nextText:    { textAlign: 'center', fontSize: 13, color: '#94a3b8' },

  card:      { backgroundColor: CARD, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  nameInput: { padding: 16, fontSize: 17, fontWeight: '600', color: '#fff' },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.08)', marginHorizontal: 16 },

  section:      { gap: 6 },
  sectionTitle: { fontSize: 12, color: '#475569', letterSpacing: 0.5, textTransform: 'uppercase', marginLeft: 4 },

  row:          { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  rowLabel:     { flex: 1, fontSize: 15, color: '#fff' },

  ampmRow:         { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: -8 },
  ampmBadge:       { paddingHorizontal: 20, paddingVertical: 8, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  ampmBadgeActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  ampmText:        { fontSize: 14, color: '#475569', fontFamily: fonts.bold },
  ampmTextActive:  { color: '#fff' },
  daysScroll:   { flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingVertical: 12 },
  dayBtn:       { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  dayBtnActive: { backgroundColor: PRIMARY },
  dayText:      { fontSize: 10, color: '#475569', fontWeight: '600' },
  dayTextActive:{ color: '#fff' },
  dayPill:       { height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  dayPillActive: { backgroundColor: PRIMARY },
  dayPillText:   { fontSize: 13, color: '#475569', fontWeight: '600' },
  dayPillTextActive: { color: '#fff', fontWeight: '700' },

  chip:          { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  chipActive:    { backgroundColor: PRIMARY + '22', borderColor: PRIMARY },
  chipText:      { fontSize: 12, color: '#475569', fontWeight: '600' },
  chipTextActive:{ color: PRIMARY },

  footer:      { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 16, paddingBottom: 32, backgroundColor: BG, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.08)' },
  saveBtn:     { backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 18, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
