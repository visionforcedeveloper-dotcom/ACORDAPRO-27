/**
 * ForceUpdateModal
 *
 * Modal bloqueante exibido quando a versão instalada é menor
 * que a versão mínima configurada no Supabase.
 *
 * - Não pode ser fechado (sem botão Cancelar, sem toque fora)
 * - Abre diretamente a loja (App Store / Play Store)
 * - Fica visível até o usuário sair do app para atualizar
 */

import React from 'react';
import {
  Modal, View, StyleSheet, TouchableOpacity, Linking, Platform,
} from 'react-native';
import AppText from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { spacing, radius } from '../theme';

interface Props {
  visible:        boolean;
  storeUrl:       string;
  currentVersion: string;
  minVersion:     string;
}

export default function ForceUpdateModal({
  visible, storeUrl, currentVersion, minVersion,
}: Props) {
  const openStore = () => {
    Linking.openURL(storeUrl).catch(() => {});
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      // Impede fechar tocando fora ou com botão voltar
      onRequestClose={() => {}}
    >
      <View style={s.overlay}>
        <View style={s.card}>
          {/* Ícone */}
          <View style={s.iconWrap}>
            <Ionicons name="arrow-up-circle" size={52} color="#0A84FF" />
          </View>

          {/* Título */}
          <AppText style={s.title}>Atualização necessária</AppText>

          {/* Descrição */}
          <AppText style={s.body}>
            Uma nova versão do AcordaPro está disponível.{'\n'}
            Atualize para continuar usando o app.
          </AppText>

          {/* Versões */}
          <View style={s.versionRow}>
            <View style={s.versionBadge}>
              <AppText style={s.versionLabel}>Instalada</AppText>
              <AppText style={s.versionNum}>{currentVersion}</AppText>
            </View>
            <Ionicons name="arrow-forward" size={16} color="#636366" />
            <View style={[s.versionBadge, s.versionBadgeNew]}>
              <AppText style={s.versionLabel}>Mínima</AppText>
              <AppText style={[s.versionNum, { color: '#0A84FF' }]}>{minVersion}</AppText>
            </View>
          </View>

          {/* Botão atualizar */}
          <TouchableOpacity style={s.btn} onPress={openStore} activeOpacity={0.85}>
            <Ionicons
              name={Platform.OS === 'ios' ? 'logo-apple' : 'logo-google-playstore'}
              size={18}
              color="#fff"
            />
            <AppText style={s.btnText}>
              {Platform.OS === 'ios' ? 'Abrir App Store' : 'Abrir Play Store'}
            </AppText>
          </TouchableOpacity>

          <AppText style={s.footer}>
            O app não pode ser usado nesta versão.
          </AppText>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    backgroundColor: '#1c1c1e',
    borderRadius: radius.xl ?? 20,
    padding: spacing.xl,
    width: '100%',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  iconWrap: {
    width: 80, height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(10,132,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
  },
  body: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.65)',
    textAlign: 'center',
    lineHeight: 22,
  },
  versionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 4,
  },
  versionBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 2,
  },
  versionBadgeNew: {
    backgroundColor: 'rgba(10,132,255,0.10)',
  },
  versionLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.4)',
    fontWeight: '500',
  },
  versionNum: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#0A84FF',
    borderRadius: radius.full ?? 50,
    paddingVertical: 16,
    paddingHorizontal: 32,
    marginTop: 4,
    width: '100%',
    justifyContent: 'center',
  },
  btnText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
  footer: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.3)',
    textAlign: 'center',
  },
});
