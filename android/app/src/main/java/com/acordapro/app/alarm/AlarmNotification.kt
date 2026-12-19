package com.acordapro.app.alarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.acordapro.app.R

object AlarmNotification {

    const val CHANNEL_ID = "acordapro_alarm_v2"
    const val NOTIFICATION_ID = 9001

    fun createChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        // Recria o canal com IMPORTANCE_HIGH (MAX não existe para canal)
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Alarmes AcordaPro",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Alarmes do AcordaPro"
            setBypassDnd(true)
            enableVibration(false)      // Vibração gerenciada pelo Service
            setSound(null, null)        // Som gerenciado pelo Service
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            enableLights(true)
        }
        nm.createNotificationChannel(channel)
    }

    fun build(context: Context, alarm: AlarmData): Notification {
        createChannel(context)

        // ── Full-screen intent ────────────────────────────────────────────
        // IMPORTANTE: FLAG_MUTABLE é necessário em Android 12+ para full-screen intents
        // FLAG_IMMUTABLE impede que a Activity seja aberta automaticamente
        val fullScreenIntent = Intent(context, AlarmActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_NO_USER_ACTION or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(AlarmActivity.EXTRA_ALARM_ID, alarm.id)
        }

        val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // Android 12+: full-screen intent EXIGE FLAG_MUTABLE
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }

        val fullScreenPi = PendingIntent.getActivity(
            context,
            alarm.id.hashCode(),
            fullScreenIntent,
            pendingFlags
        )

        // Tap na notificação → mesmo intent
        val tapPi = PendingIntent.getActivity(
            context,
            alarm.id.hashCode() + 1,
            fullScreenIntent,
            pendingFlags
        )

        // Ação de dispensar na notificação
        val dismissIntent = Intent(context, AlarmForegroundService::class.java).apply {
            action = AlarmForegroundService.ACTION_DISMISS
            putExtra(AlarmForegroundService.EXTRA_ALARM_ID, alarm.id)
        }
        val dismissPi = PendingIntent.getService(
            context,
            alarm.id.hashCode() + 2,
            dismissIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(alarm.label.ifBlank { "AcordaPro" })
            .setContentText("⏰ Hora de acordar!")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)   // Categoria ALARM — alta prioridade
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)           // Não pode ser dispensada
            .setAutoCancel(false)
            .setLocalOnly(true)
            .setSound(null)             // Sem som na notificação — áudio pelo Service
            .setVibrate(null)           // Sem vibração na notificação — vibração pelo Service
            .setFullScreenIntent(fullScreenPi, true)  // true = interrompe notificações atuais
            .setContentIntent(tapPi)
            .addAction(0, "Desligar", dismissPi)
            .build()
    }
}
