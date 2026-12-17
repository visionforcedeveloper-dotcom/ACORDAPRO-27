import { useEffect, useState } from 'react';
import {
  View, TouchableOpacity, StyleSheet, ActivityIndicator,
  ScrollView, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { PurchasesOffering, PurchasesPackage } from 'react-native-purchases';
import Purchases from 'react-native-purchases';
import AppText from '../src/components/AppText';
import { fonts } from '../src/theme';
import {
  getCurrentOffering,
  restorePurchases,
  PRO_ENTITLEMENT,
} from '../src/services/purchaseService';
import { trackEvent } from '../src/services/analyticsService';
import type { RootStackParamList } from '../src/navigation/AppNavigator';

type Nav = StackNavigationProp<RootStackParamList, 'Paywall'>;

const BG      = '#0d1117';
const CARD    = '#161b27';
const PRIMARY = '#2563eb';
const GOLD    = '#f59e0b';

const FEATURES = [
  { icon: 'alarm-outline',             text: 'Alarmes ilimitados' },
  { icon: 'trophy-outline',            text: 'Todas as missoes desbloqueadas' },
  { icon: 'musical-notes-outline',     text: 'Todos os sons de alarme' },
  { icon: 'analytics-outline',         text: 'Relatorios e estatisticas' },
  { icon: 'shield-checkmark-outline',  text: 'Sem anuncios' },
];

export default function PaywallScreen() {
  const navigation = useNavigation<Nav>();

  const [offering, setOffering]     = useState<PurchasesOffering | null>(null);
  const [selected, setSelected]     = useState<PurchasesPackage | null>(null);
  const [loading, setLoading]       = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring]   = useState(false);

  useEffect(() => {
    trackEvent('paywall_viewed', {});
    getCurrentOffering().then((o) => {
      setOffering(o);
      if (o?.availablePackages?.length) {
        const annual = o.availablePackages.find((p) => p.packageType === 'ANNUAL');
        setSelected(annual ?? o.availablePackages[0]);
      }
      setLoading(false);
    });
  }, []);

  const dismiss = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.replace('MainTabs');
  };

  const handlePurchase = async () => {
    if (!selected) return;
    setPurchasing(true);
    try {
      const { customerInfo } = await Purchases.purchasePackage(selected);
      if (customerInfo.entitlements.active[PRO_ENTITLEMENT]) {
        trackEvent('subscription_started', { packageId: selected.identifier });
        dismiss();
      }
    } catch (e: any) {
      if (!e?.userCancelled) {
        Alert.alert('Erro', 'Nao foi possivel concluir a compra. Tente novamente.');
      }
    } finally {
      setPurchasing(false);
    }
  };

  const handleRestore = async () => {
    setRestoring(true);
    try {
      const isPro = await restorePurchases();
      if (isPro) {
        trackEvent('subscription_restored', {});
        Alert.alert('Restaurado!', 'Sua assinatura foi restaurada com sucesso.', [
          { text: 'OK', onPress: dismiss },
        ]);
      } else {
        Alert.alert('Nenhuma compra encontrada', 'Nao encontramos nenhuma assinatura ativa nesta conta.');
      }
    } catch {
      Alert.alert('Erro', 'Nao foi possivel restaurar as compras.');
    } finally {
      setRestoring(false);
    }
  };

  const formatPrice = (pkg: PurchasesPackage) => pkg.product.priceString;

  const formatPeriod = (pkg: PurchasesPackage) => {
    switch (pkg.packageType) {
      case 'ANNUAL':  return 'por ano';
      case 'MONTHLY': return 'por mes';
      case 'WEEKLY':  return 'por semana';
      default:        return '';
    }
  };

  const periodLabel = (pkg: PurchasesPackage) => {
    switch (pkg.packageType) {
      case 'ANNUAL':  return 'Anual';
      case 'MONTHLY': return 'Mensal';
      case 'WEEKLY':  return 'Semanal';
      default:        return pkg.identifier;
    }
  };

  const annualSavings = (pkg: PurchasesPackage, packages: PurchasesPackage[]) => {
    if (pkg.packageType !== 'ANNUAL') return null;
    const monthly = packages.find((p) => p.packageType === 'MONTHLY');
    if (!monthly) return null;
    const savings = Math.round((1 - pkg.product.price / (monthly.product.price * 12)) * 100);
    return savings > 0 ? `Economize ${savings}%` : null;
  };

  return (
    <View style={s.container}>
      <SafeAreaView style={s.inner} edges={['top', 'bottom']}>

        <View style={s.header}>
          <TouchableOpacity style={s.closeBtn} onPress={dismiss} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Ionicons name="close" size={22} color="#94a3b8" />
          </TouchableOpacity>
          <View style={s.badgeRow}>
            <Ionicons name="star" size={14} color={GOLD} />
            <AppText style={s.badgeText}>AcordaPro Premium</AppText>
          </View>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>
          <AppText style={s.title}>Acorde com{'\n'}superpoderes</AppText>
          <AppText style={s.subtitle}>Desbloqueie todos os recursos e conquiste sua manha.</AppText>

          <View style={s.featureList}>
            {FEATURES.map((f) => (
              <View key={f.text} style={s.featureRow}>
                <View style={s.featureIcon}>
                  <Ionicons name={f.icon as any} size={18} color={PRIMARY} />
                </View>
                <AppText style={s.featureText}>{f.text}</AppText>
              </View>
            ))}
          </View>

          {loading ? (
            <ActivityIndicator color={PRIMARY} style={{ marginVertical: 32 }} />
          ) : !offering?.availablePackages?.length ? (
            <AppText style={s.noPlans}>Planos nao disponiveis no momento.</AppText>
          ) : (
            <View style={s.plans}>
              {offering.availablePackages.map((pkg) => {
                const isSelected = selected?.identifier === pkg.identifier;
                const savings    = annualSavings(pkg, offering.availablePackages);
                return (
                  <TouchableOpacity
                    key={pkg.identifier}
                    style={[s.planCard, isSelected && s.planCardSelected]}
                    onPress={() => setSelected(pkg)}
                    activeOpacity={0.8}
                  >
                    <View style={s.planLeft}>
                      <View style={[s.radio, isSelected && s.radioSelected]}>
                        {isSelected && <View style={s.radioDot} />}
                      </View>
                      <View>
                        <AppText style={[s.planLabel, isSelected && s.planLabelSelected]}>
                          {periodLabel(pkg)}
                        </AppText>
                        <AppText style={s.planPeriod}>{formatPeriod(pkg)}</AppText>
                      </View>
                    </View>
                    <View style={s.planRight}>
                      {savings && (
                        <View style={s.savingsBadge}>
                          <AppText style={s.savingsText}>{savings}</AppText>
                        </View>
                      )}
                      <AppText style={[s.planPrice, isSelected && s.planPriceSelected]}>
                        {formatPrice(pkg)}
                      </AppText>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </ScrollView>

        <View style={s.footer}>
          <TouchableOpacity
            style={[s.ctaBtn, (!selected || purchasing) && s.ctaBtnDisabled]}
            onPress={handlePurchase}
            disabled={!selected || purchasing}
            activeOpacity={0.85}
          >
            {purchasing
              ? <ActivityIndicator color="#fff" />
              : <AppText style={s.ctaText}>Assinar agora</AppText>
            }
          </TouchableOpacity>

          <TouchableOpacity onPress={handleRestore} disabled={restoring} style={s.restoreBtn}>
            {restoring
              ? <ActivityIndicator color="#64748b" size="small" />
              : <AppText style={s.restoreText}>Restaurar compras</AppText>
            }
          </TouchableOpacity>

          <AppText style={s.legal}>
            A assinatura e renovada automaticamente. Cancele quando quiser.
          </AppText>
        </View>

      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  inner:     { flex: 1 },

  header:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
  closeBtn:  { padding: 4 },
  badgeRow:  { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(245,158,11,0.15)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  badgeText: { fontSize: 13, fontFamily: fonts.semibold, color: GOLD },

  scroll:   { paddingHorizontal: 20, paddingBottom: 16 },
  title:    { fontSize: 34, fontFamily: fonts.bold, color: '#fff', marginTop: 20, lineHeight: 42 },
  subtitle: { fontSize: 15, fontFamily: fonts.regular, color: '#94a3b8', marginTop: 8, marginBottom: 24 },

  featureList: { gap: 12, marginBottom: 28 },
  featureRow:  { flexDirection: 'row', alignItems: 'center', gap: 12 },
  featureIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: PRIMARY + '22', alignItems: 'center', justifyContent: 'center' },
  featureText: { fontSize: 15, fontFamily: fonts.regular, color: '#e2e8f0', flex: 1 },

  plans:   { gap: 12 },
  noPlans: { color: '#64748b', textAlign: 'center', marginVertical: 32, fontFamily: fonts.regular },

  planCard:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: CARD, borderRadius: 16, padding: 16, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.08)' },
  planCardSelected: { borderColor: PRIMARY, backgroundColor: PRIMARY + '18' },
  planLeft:         { flexDirection: 'row', alignItems: 'center', gap: 12 },
  planRight:        { alignItems: 'flex-end', gap: 4 },

  radio:         { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#475569', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: PRIMARY },
  radioDot:      { width: 10, height: 10, borderRadius: 5, backgroundColor: PRIMARY },

  planLabel:         { fontSize: 15, fontFamily: fonts.semibold, color: '#94a3b8' },
  planLabelSelected: { color: '#fff' },
  planPeriod:        { fontSize: 12, fontFamily: fonts.regular, color: '#475569', marginTop: 2 },

  planPrice:         { fontSize: 17, fontFamily: fonts.bold, color: '#94a3b8' },
  planPriceSelected: { color: '#fff' },

  savingsBadge: { backgroundColor: '#16a34a', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  savingsText:  { fontSize: 11, fontFamily: fonts.bold, color: '#fff' },

  footer:         { paddingHorizontal: 20, paddingBottom: 8, gap: 10 },
  ctaBtn:         { backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 18, alignItems: 'center', shadowColor: PRIMARY, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.5, shadowRadius: 16, elevation: 10 },
  ctaBtnDisabled: { opacity: 0.5 },
  ctaText:        { color: '#fff', fontSize: 18, fontFamily: fonts.bold },

  restoreBtn:  { alignItems: 'center', paddingVertical: 4 },
  restoreText: { fontSize: 13, fontFamily: fonts.regular, color: '#64748b' },

  legal: { fontSize: 11, fontFamily: fonts.regular, color: '#475569', textAlign: 'center' },
});
