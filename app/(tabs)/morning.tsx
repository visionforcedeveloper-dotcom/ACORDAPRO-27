import { useEffect, useState } from 'react';
import {
  View, StyleSheet, ScrollView, TouchableOpacity,
  Alert, ActivityIndicator,
} from 'react-native';
import AppText from '../../src/components/AppText';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RootStackParamList } from '../../src/navigation/AppNavigator';
import { spacing, radius, useColors } from '../../src/theme';
import { useAlarmStore } from '../../src/store/alarmStore';

// ─── Frases motivacionais ─────────────────────────────────────────────────────
const QUOTES = [
  'A manhã é a melhor parte do dia para quem está disposto a aproveitá-la.',
  'Cada manhã traz uma nova oportunidade de fazer algo extraordinário.',
  'Acorde com determinação. Durma com satisfação.',
  'O sucesso pertence àqueles que chegam cedo.',
  'Uma boa manhã começa na noite anterior.',
  'Disciplina é a ponte entre metas e realizações.',
  'Quem acorda cedo tem mais horas para construir o próprio destino.',
];

function getDailyQuote() {
  const idx = (new Date().getDay() + new Date().getDate()) % QUOTES.length;
  return QUOTES[idx];
}

// ─── Clima ────────────────────────────────────────────────────────────────────
interface WeatherData {
  city: string;
  condition: string;
  conditionIcon: React.ComponentProps<typeof Ionicons>['name'];
  tempCurrent: number;
  tempMax: number;
  tempMin: number;
  hourly: { hour: number; temp: number; icon: React.ComponentProps<typeof Ionicons>['name'] }[];
}

function mapWeatherCode(code: number): { label: string; icon: React.ComponentProps<typeof Ionicons>['name'] } {
  if (code === 0)  return { label: 'Céu limpo',           icon: 'sunny' };
  if (code <= 2)   return { label: 'Parcialmente nublado', icon: 'partly-sunny' };
  if (code === 3)  return { label: 'Nublado',              icon: 'cloudy' };
  if (code <= 49)  return { label: 'Neblina',              icon: 'cloud' };
  if (code <= 69)  return { label: 'Chuva',                icon: 'rainy' };
  if (code <= 79)  return { label: 'Neve',                 icon: 'snow' };
  if (code <= 99)  return { label: 'Tempestade',           icon: 'thunderstorm' };
  return                  { label: 'Variável',             icon: 'partly-sunny' };
}

// ─── Countdown ────────────────────────────────────────────────────────────────
function useCountdown(target: Date | null) {
  const [diff, setDiff] = useState(0);
  useEffect(() => {
    if (!target) return;
    const tick = () => setDiff(Math.max(0, target.getTime() - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [target?.getTime()]);
  const totalSecs = Math.floor(diff / 1000);
  return {
    h: Math.floor(totalSecs / 3600),
    m: Math.floor((totalSecs % 3600) / 60),
    sec: totalSecs % 60,
  };
}

function pad(n: number) { return String(n).padStart(2, '0'); }

type Nav = StackNavigationProp<RootStackParamList>;

export default function MorningScreen() {
  const navigation = useNavigation<Nav>();
  const { alarms }  = useAlarmStore();
  const c           = useColors();

  const [weather, setWeather]               = useState<WeatherData | null>(null);
  const [locationStatus, setLocationStatus] = useState<'idle' | 'loading' | 'denied' | 'done'>('idle');

  useEffect(() => { requestLocationAndFetch(); }, []);

  const requestLocationAndFetch = async () => {
    setLocationStatus('loading');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setLocationStatus('denied'); return; }

      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = loc.coords;
      const geo  = await Location.reverseGeocodeAsync({ latitude, longitude });
      const city = geo[0]?.city ?? geo[0]?.subregion ?? 'Minha cidade';

      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
        `&current_weather=true&daily=temperature_2m_max,temperature_2m_min` +
        `&hourly=temperature_2m,weathercode&timezone=auto&forecast_days=1`;

      const data = await fetch(url).then(r => r.json());
      const mapped = mapWeatherCode(data.current_weather.weathercode);

      const nowHour  = new Date().getHours();
      const allHours: number[] = data.hourly.time.map((t: string) => new Date(t).getHours());
      const startIdx = allHours.findIndex(h => h >= nowHour);
      const hourlySlice = Array.from({ length: 8 }, (_, i) => {
        const idx = (startIdx + i) % allHours.length;
        return { hour: allHours[idx], temp: Math.round(data.hourly.temperature_2m[idx]), icon: mapWeatherCode(data.hourly.weathercode[idx]).icon };
      });

      setWeather({ city, condition: mapped.label, conditionIcon: mapped.icon,
        tempCurrent: Math.round(data.current_weather.temperature),
        tempMax: Math.round(data.daily.temperature_2m_max[0]),
        tempMin: Math.round(data.daily.temperature_2m_min[0]),
        hourly: hourlySlice });
      setLocationStatus('done');
    } catch {
      setLocationStatus('denied');
    }
  };

  // Próximo alarme
  const now = new Date();
  const nextAlarm = alarms
    .filter(a => a.enabled)
    .map(a => {
      const next = new Date(); next.setHours(a.hour, a.minute, 0, 0);
      if (next <= now) next.setDate(next.getDate() + 1);
      return { alarm: a, fireDate: next };
    })
    .sort((a, b) => a.fireDate.getTime() - b.fireDate.getTime())[0];

  const { h, m, sec } = useCountdown(nextAlarm?.fireDate ?? null);

  const missionIcons: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
    math: 'calculator-outline', memory: 'grid-outline', photo: 'camera-outline',
    squat: 'fitness-outline', shake: 'phone-portrait-outline',
    write: 'pencil-outline', objectHunt: 'search-outline', none: 'checkmark-circle-outline',
  };
  const missionLabels: Record<string, string> = {
    math: 'Matemática', memory: 'Memória', photo: 'Foto',
    squat: 'Agachamento', shake: 'Agitar', write: 'Escrever',
    objectHunt: 'Caça objetos', none: 'Sem missão',
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const greetingIcon: React.ComponentProps<typeof Ionicons>['name'] =
    hour < 12 ? 'sunny-outline' : hour < 18 ? 'partly-sunny-outline' : 'moon-outline';

  const isDark = c.background === '#000000';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: spacing.md, gap: 14, paddingBottom: 110 }}
        showsVerticalScrollIndicator={false}>

        {/* ── Saudação ── */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
          <Ionicons name={greetingIcon} size={22} color="#f59e0b" />
          <AppText style={{ fontSize: 26, fontWeight: '700', color: c.textPrimary, letterSpacing: -0.5 }}>
            {greeting}
          </AppText>
        </View>

        {/* ── Clima + Próximo Alarme em uma linha ── */}
        <View style={{ flexDirection: 'row', gap: 12 }}>

          {/* Clima — half width */}
          <View style={[styles.card, { flex: 1, backgroundColor: c.card, borderColor: c.border }]}>
            {locationStatus === 'loading' && (
              <View style={{ alignItems: 'center', padding: 12 }}>
                <ActivityIndicator color={c.primary} size="small" />
                <AppText style={{ fontSize: 12, color: c.textMuted, marginTop: 6 }}>Carregando...</AppText>
              </View>
            )}
            {locationStatus === 'denied' && (
              <TouchableOpacity onPress={requestLocationAndFetch} style={{ alignItems: 'center', padding: 8, gap: 6 }}>
                <Ionicons name="location-outline" size={22} color={c.textMuted} />
                <AppText style={{ fontSize: 11, color: c.primary, fontWeight: '600', textAlign: 'center' }}>
                  Permitir localização
                </AppText>
              </TouchableOpacity>
            )}
            {locationStatus === 'done' && weather && (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 }}>
                  <Ionicons name="location-outline" size={11} color={c.textMuted} />
                  <AppText style={{ fontSize: 11, color: c.textMuted, flex: 1 }} numberOfLines={1}>{weather.city}</AppText>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <AppText style={{ fontSize: 42, fontWeight: '100', color: c.textPrimary, letterSpacing: -2 }}>
                    {weather.tempCurrent}°
                  </AppText>
                  <Ionicons name={weather.conditionIcon} size={24} color="#f59e0b" />
                </View>
                <AppText style={{ fontSize: 11, color: c.textSecondary, marginBottom: 6 }}>{weather.condition}</AppText>
                <AppText style={{ fontSize: 10, color: c.textMuted }}>
                  ↑{weather.tempMax}° ↓{weather.tempMin}°
                </AppText>
              </>
            )}
          </View>

          {/* Próximo alarme — half width */}
          <TouchableOpacity
            style={[styles.card, { flex: 1, backgroundColor: isDark ? '#0d1b2e' : '#e8f0fe', borderColor: isDark ? '#1d3a5c' : '#c5d8ff' }]}
            activeOpacity={0.8}
            onPress={() => nextAlarm
              ? navigation.navigate('EditAlarm', { id: nextAlarm.alarm.id })
              : navigation.navigate('CreateAlarm')}
          >
            <AppText style={{ fontSize: 11, color: isDark ? 'rgba(255,255,255,0.45)' : '#5b7bb8', fontWeight: '600', marginBottom: 4 }}>
              PRÓXIMO
            </AppText>
            {nextAlarm ? (
              <>
                <AppText style={{ fontSize: 32, fontWeight: '200', color: isDark ? '#fff' : '#1a2e4a', letterSpacing: -1, lineHeight: 36 }}>
                  {pad(nextAlarm.alarm.hour)}:{pad(nextAlarm.alarm.minute)}
                </AppText>
                {nextAlarm.alarm.label ? (
                  <AppText style={{ fontSize: 11, color: isDark ? 'rgba(255,255,255,0.5)' : '#5b7bb8', marginTop: 4 }} numberOfLines={1}>
                    {nextAlarm.alarm.label}
                  </AppText>
                ) : null}
                {nextAlarm.alarm.mission !== 'none' && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 8,
                    backgroundColor: isDark ? 'rgba(10,132,255,0.18)' : 'rgba(10,132,255,0.1)',
                    borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3, alignSelf: 'flex-start' }}>
                    <Ionicons name={missionIcons[nextAlarm.alarm.mission] ?? 'flash-outline'} size={10} color="#0a84ff" />
                    <AppText style={{ fontSize: 10, color: '#0a84ff', fontWeight: '600' }}>
                      {missionLabels[nextAlarm.alarm.mission]}
                    </AppText>
                  </View>
                )}
              </>
            ) : (
              <View style={{ alignItems: 'center', gap: 4, paddingTop: 8 }}>
                <Ionicons name="add-circle-outline" size={28} color={isDark ? 'rgba(255,255,255,0.3)' : '#8aabda'} />
                <AppText style={{ fontSize: 11, color: isDark ? 'rgba(255,255,255,0.35)' : '#8aabda', textAlign: 'center' }}>
                  Criar alarme
                </AppText>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* ── Previsão horária (só quando tem clima) ── */}
        {locationStatus === 'done' && weather && (
          <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border, paddingVertical: 10 }]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 4, gap: 0 }}>
              {weather.hourly.map((wh, i) => (
                <View key={i} style={{ alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 4 }}>
                  <AppText style={{ fontSize: 11, color: c.textMuted }}>{pad(wh.hour)}h</AppText>
                  <Ionicons name={wh.icon} size={16} color="#f59e0b" />
                  <AppText style={{ fontSize: 12, color: c.textPrimary, fontWeight: '600' }}>{wh.temp}°</AppText>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* ── Countdown ── */}
        {nextAlarm && (
          <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <AppText style={{ fontSize: 12, color: c.textMuted, fontWeight: '600', letterSpacing: 1, marginBottom: 10 }}>
              TOCA EM
            </AppText>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
              {[{ val: h, unit: 'h' }, { val: m, unit: 'min' }, { val: sec, unit: 's' }].map((item, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
                  {i > 0 && <AppText style={{ fontSize: 28, fontWeight: '100', color: c.textMuted, marginBottom: 6, marginHorizontal: 2 }}>:</AppText>}
                  <View style={{ alignItems: 'center' }}>
                    <View style={{ backgroundColor: c.cardElevated, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 }}>
                      <AppText style={{ fontSize: 32, fontWeight: '200', color: c.textPrimary, fontVariant: ['tabular-nums'] }}>
                        {pad(item.val)}
                      </AppText>
                    </View>
                    <AppText style={{ fontSize: 10, color: c.textMuted, marginTop: 4 }}>{item.unit}</AppText>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* ── Frase do dia ── */}
        <LinearGradient
          colors={isDark ? ['#0d1b2e', '#0a1628'] : ['#e8f0fe', '#d4e4ff']}
          style={[styles.card, { borderColor: isDark ? '#1d3a5c' : '#c5d8ff' }]}
        >
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ width: 3, borderRadius: 2, backgroundColor: '#0a84ff', alignSelf: 'stretch' }} />
            <AppText style={{ flex: 1, fontSize: 14, color: isDark ? 'rgba(255,255,255,0.75)' : '#2a4a7a',
              lineHeight: 22, fontStyle: 'italic' }}>
              "{getDailyQuote()}"
            </AppText>
          </View>
        </LinearGradient>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
  },
});
