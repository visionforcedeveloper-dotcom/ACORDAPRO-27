import { NativeModules, Platform, Alert, Linking } from 'react-native';

const { AlarmNativeModule } = NativeModules;

export interface AlarmPermissionStatus {
  canScheduleExactAlarms: boolean;
  hasFullScreenIntent: boolean;
  isBatteryOptimizationIgnored: boolean;
  canPostNotifications: boolean;
  allGranted: boolean;
}

export async function checkAlarmPermissions(): Promise<AlarmPermissionStatus> {
  if (Platform.OS !== 'android' || !AlarmNativeModule) {
    return {
      canScheduleExactAlarms: true,
      hasFullScreenIntent: true,
      isBatteryOptimizationIgnored: true,
      canPostNotifications: true,
      allGranted: true,
    };
  }

  try {
    const status = await AlarmNativeModule.checkAlarmPermissions();
    return {
      ...status,
      allGranted:
        status.canScheduleExactAlarms &&
        status.hasFullScreenIntent &&
        status.isBatteryOptimizationIgnored &&
        status.canPostNotifications,
    };
  } catch {
    return {
      canScheduleExactAlarms: false,
      hasFullScreenIntent: false,
      isBatteryOptimizationIgnored: false,
      canPostNotifications: false,
      allGranted: false,
    };
  }
}

/**
 * Solicita todas as permissões necessárias em sequência.
 * Mostra um Alert explicativo antes de abrir cada tela de configuração.
 */
export async function requestAlarmPermissions(): Promise<void> {
  if (Platform.OS !== 'android' || !AlarmNativeModule) return;

  const status = await checkAlarmPermissions();

  if (!status.canScheduleExactAlarms) {
    await new Promise<void>((resolve) => {
      Alert.alert(
        'Permissão necessária',
        'Para que o alarme toque no horário exato, o AcordaPro precisa de permissão para agendar alarmes precisos.\n\nToque em "Permitir" na próxima tela.',
        [
          {
            text: 'Permitir',
            onPress: async () => {
              await AlarmNativeModule.openExactAlarmSettings();
              resolve();
            },
          },
        ],
        { cancelable: false }
      );
    });
  }

  if (!status.hasFullScreenIntent) {
    await new Promise<void>((resolve) => {
      Alert.alert(
        'Alarme em tela cheia',
        'Para que a tela do alarme abra automaticamente (mesmo com celular bloqueado), permita notificações em tela cheia.\n\nToque em "Configurar" e ative a opção.',
        [
          {
            text: 'Configurar',
            onPress: async () => {
              await AlarmNativeModule.openFullScreenIntentSettings();
              resolve();
            },
          },
          { text: 'Agora não', onPress: () => resolve(), style: 'cancel' },
        ],
        { cancelable: false }
      );
    });
  }

  if (!status.isBatteryOptimizationIgnored) {
    await new Promise<void>((resolve) => {
      Alert.alert(
        'Otimização de bateria',
        'Para que o alarme funcione mesmo com o celular em modo de economia de bateria, desative a otimização para o AcordaPro.\n\nToque em "Configurar" e selecione "Sem restrições".',
        [
          {
            text: 'Configurar',
            onPress: async () => {
              await AlarmNativeModule.openBatteryOptimizationSettings();
              resolve();
            },
          },
          { text: 'Agora não', onPress: () => resolve(), style: 'cancel' },
        ],
        { cancelable: false }
      );
    });
  }
}
