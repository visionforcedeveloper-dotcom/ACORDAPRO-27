package com.acordapro.app.alarm

import android.content.Intent
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONObject

class AlarmNativeModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName() = "AlarmNativeModule"

    // ── scheduleAlarm ──────────────────────────────────────────────────────
    @ReactMethod
    fun scheduleAlarm(alarmMap: ReadableMap, promise: Promise) {
        try {
            val alarm = alarmFromMap(alarmMap)
            AlarmRepository.save(reactContext, alarm)
            if (alarm.enabled) {
                AlarmScheduler.schedule(reactContext, alarm)
            }
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("SCHEDULE_ERROR", e.message, e)
        }
    }

    // ── cancelAlarm ────────────────────────────────────────────────────────
    @ReactMethod
    fun cancelAlarm(alarmId: String, promise: Promise) {
        try {
            // Cancela no AlarmManager
            AlarmScheduler.cancel(reactContext, alarmId)
            // Marca como desativado no repositório para que o BootReceiver não reagende
            val existing = AlarmRepository.findById(reactContext, alarmId)
            if (existing != null) {
                AlarmRepository.save(reactContext, existing.copy(enabled = false))
            }
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("CANCEL_ERROR", e.message, e)
        }
    }

    // ── updateAlarm ────────────────────────────────────────────────────────
    @ReactMethod
    fun updateAlarm(alarmMap: ReadableMap, promise: Promise) {
        try {
            val alarm = alarmFromMap(alarmMap)
            AlarmScheduler.cancel(reactContext, alarm.id)
            AlarmRepository.save(reactContext, alarm)
            if (alarm.enabled) {
                AlarmScheduler.schedule(reactContext, alarm)
            }
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("UPDATE_ERROR", e.message, e)
        }
    }

    // ── deleteAlarm ────────────────────────────────────────────────────────
    @ReactMethod
    fun deleteAlarm(alarmId: String, promise: Promise) {
        try {
            AlarmScheduler.cancel(reactContext, alarmId)
            AlarmRepository.delete(reactContext, alarmId)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("DELETE_ERROR", e.message, e)
        }
    }

    // ── snoozeAlarm ────────────────────────────────────────────────────────
    @ReactMethod
    fun snoozeAlarm(alarmId: String, snoozeMinutes: Int, promise: Promise) {
        try {
            val alarm = AlarmRepository.findById(reactContext, alarmId)
            if (alarm != null) {
                val snoozeMs = snoozeMinutes * 60 * 1000L
                AlarmScheduler.scheduleAt(reactContext, alarm, System.currentTimeMillis() + snoozeMs)
            }
            // Stop the currently ringing alarm
            val stopIntent = Intent(reactContext, AlarmForegroundService::class.java).apply {
                action = AlarmForegroundService.ACTION_DISMISS
                putExtra(AlarmForegroundService.EXTRA_ALARM_ID, alarmId)
            }
            reactContext.startService(stopIntent)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("SNOOZE_ERROR", e.message, e)
        }
    }

    // ── stopAlarm ──────────────────────────────────────────────────────────
    @ReactMethod
    fun stopAlarm(alarmId: String, promise: Promise) {
        try {
            // Stop via service
            val stopIntent = Intent(reactContext, AlarmForegroundService::class.java).apply {
                action = AlarmForegroundService.ACTION_DISMISS
                putExtra(AlarmForegroundService.EXTRA_ALARM_ID, alarmId)
            }
            reactContext.startService(stopIntent)
            // Also call directly if service instance is available
            AlarmForegroundService.instance?.stopAlarm(alarmId)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("STOP_ERROR", e.message, e)
        }
    }

    // ── getScheduledAlarms ─────────────────────────────────────────────────
    @ReactMethod
    fun getScheduledAlarms(promise: Promise) {
        try {
            val alarms = AlarmRepository.loadAll(reactContext)
            val arr = Arguments.createArray()
            alarms.forEach { alarm ->
                val map = Arguments.createMap()
                map.putString("id", alarm.id)
                map.putInt("hour", alarm.hour)
                map.putInt("minute", alarm.minute)
                map.putString("label", alarm.label)
                map.putBoolean("enabled", alarm.enabled)
                map.putBoolean("vibrate", alarm.vibrate)
                map.putString("sound", alarm.sound)
                map.putBoolean("snoozeEnabled", alarm.snoozeEnabled)
                map.putInt("snoozeMinutes", alarm.snoozeMinutes)
                map.putString("mission", alarm.mission)
                alarm.wallpaper?.let { map.putString("wallpaper", it) }
                val days = Arguments.createArray()
                alarm.repeatDays.forEach { days.pushInt(it) }
                map.putArray("repeatDays", days)
                arr.pushMap(map)
            }
            promise.resolve(arr)
        } catch (e: Exception) {
            promise.reject("GET_ERROR", e.message, e)
        }
    }

    // ── Pending Alarm (SharedPreferences bridge) ───────────────────────────
    /**
     * Retorna o alarmId pendente armazenado pelo AlarmActivity quando o usuário
     * clicou "Iniciar Missão". Retorna null se não houver nenhum pendente.
     * O AppNavigator chama isso ao montar e ao app voltar ao foreground.
     */
    @ReactMethod
    fun getPendingAlarmId(promise: Promise) {
        try {
            val id = AlarmActivity.getPendingAlarm(reactContext)
            promise.resolve(id)
        } catch (e: Exception) {
            promise.resolve(null)
        }
    }

    /**
     * Limpa o alarmId pendente após o AppNavigator ter navegado para a RingingScreen.
     */
    @ReactMethod
    fun clearPendingAlarmId(promise: Promise) {
        try {
            AlarmActivity.consumePendingAlarm(reactContext)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.resolve(null)
        }
    }

    // ── checkPermissions ───────────────────────────────────────────────────
    @ReactMethod
    fun checkAlarmPermissions(promise: Promise) {
        try {
            val status = AlarmPermissionHelper.checkAll(reactContext)
            AlarmPermissionHelper.logStatus(reactContext)
            val map = Arguments.createMap()
            map.putBoolean("canScheduleExactAlarms", status.canScheduleExactAlarms)
            map.putBoolean("hasFullScreenIntent", status.hasFullScreenIntent)
            map.putBoolean("isBatteryOptimizationIgnored", status.isBatteryOptimizationIgnored)
            map.putBoolean("canPostNotifications", status.canPostNotifications)
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("PERMISSION_ERROR", e.message, e)
        }
    }

    // ── openPermissionSettings ─────────────────────────────────────────────
    @ReactMethod
    fun openExactAlarmSettings(promise: Promise) {
        try {
            val intent = AlarmPermissionHelper.getExactAlarmSettingsIntent(reactContext)
            intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
            reactContext.startActivity(intent)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("SETTINGS_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun openFullScreenIntentSettings(promise: Promise) {
        try {
            val intent = AlarmPermissionHelper.getFullScreenIntentSettingsIntent(reactContext)
            intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
            reactContext.startActivity(intent)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("SETTINGS_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun openBatteryOptimizationSettings(promise: Promise) {
        try {
            val intent = AlarmPermissionHelper.getBatteryOptimizationIntent(reactContext)
            intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
            reactContext.startActivity(intent)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("SETTINGS_ERROR", e.message, e)
        }
    }

    // ── Helpers ────────────────────────────────────────────────────────────
    private fun alarmFromMap(map: ReadableMap): AlarmData {
        val days = mutableListOf<Int>()
        map.getArray("repeatDays")?.let { arr ->
            for (i in 0 until arr.size()) days.add(arr.getInt(i))
        }
        return AlarmData(
            id = map.getString("id") ?: System.currentTimeMillis().toString(),
            hour = map.getInt("hour"),
            minute = map.getInt("minute"),
            label = map.getString("label") ?: "Alarme",
            enabled = if (map.hasKey("enabled")) map.getBoolean("enabled") else true,
            repeatDays = days,
            sound = map.getString("sound") ?: "default",
            vibrate = if (map.hasKey("vibrate")) map.getBoolean("vibrate") else true,
            snoozeEnabled = if (map.hasKey("snoozeEnabled")) map.getBoolean("snoozeEnabled") else false,
            snoozeMinutes = if (map.hasKey("snoozeMinutes")) map.getInt("snoozeMinutes") else 5,
            mission = map.getString("mission") ?: "none",
            volume = if (map.hasKey("volume")) map.getDouble("volume").toFloat() else 1.0f,
            wallpaper = map.getString("wallpaper")
        )
    }

    // Emit event to React Native (e.g. alarm triggered while app is open)
    fun sendEvent(eventName: String, params: WritableMap?) {
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(eventName, params)
    }

    // Required for addListener/removeListeners to avoid warnings
    @ReactMethod fun addListener(eventName: String) {}
    @ReactMethod fun removeListeners(count: Int) {}
}
