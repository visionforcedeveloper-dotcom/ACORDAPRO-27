package com.acordapro.app.alarm

import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.util.Log

/**
 * Verifica e solicita todas as permissões necessárias para que o alarme
 * funcione corretamente em Android 12, 13, 14, 15 e 16.
 *
 * Exposto ao React Native via AlarmNativeModule.
 */
object AlarmPermissionHelper {

    private const val TAG = "AlarmPermissionHelper"

    data class PermissionStatus(
        val canScheduleExactAlarms: Boolean,
        val hasFullScreenIntent: Boolean,
        val isBatteryOptimizationIgnored: Boolean,
        val canPostNotifications: Boolean
    )

    fun checkAll(context: Context): PermissionStatus {
        return PermissionStatus(
            canScheduleExactAlarms = canScheduleExactAlarms(context),
            hasFullScreenIntent = hasFullScreenIntentPermission(context),
            isBatteryOptimizationIgnored = isBatteryOptimizationIgnored(context),
            canPostNotifications = canPostNotifications(context)
        )
    }

    fun canScheduleExactAlarms(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        return am.canScheduleExactAlarms()
    }

    fun hasFullScreenIntentPermission(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return true // < Android 14
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        return nm.canUseFullScreenIntent()
    }

    fun isBatteryOptimizationIgnored(context: Context): Boolean {
        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        return pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    fun canPostNotifications(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        return nm.areNotificationsEnabled()
    }

    // ── Intents para abrir as telas de configuração corretas ──────────────

    fun getExactAlarmSettingsIntent(context: Context): Intent {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                data = Uri.parse("package:${context.packageName}")
            }
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:${context.packageName}")
            }
        }
    }

    fun getFullScreenIntentSettingsIntent(context: Context): Intent {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT).apply {
                data = Uri.parse("package:${context.packageName}")
            }
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:${context.packageName}")
            }
        }
    }

    fun getBatteryOptimizationIntent(context: Context): Intent {
        return Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
            data = Uri.parse("package:${context.packageName}")
        }
    }

    fun logStatus(context: Context) {
        val status = checkAll(context)
        Log.d(TAG, "=== AlarmPermissions ===")
        Log.d(TAG, "canScheduleExactAlarms: ${status.canScheduleExactAlarms}")
        Log.d(TAG, "hasFullScreenIntent: ${status.hasFullScreenIntent}")
        Log.d(TAG, "isBatteryOptimizationIgnored: ${status.isBatteryOptimizationIgnored}")
        Log.d(TAG, "canPostNotifications: ${status.canPostNotifications}")
    }
}
