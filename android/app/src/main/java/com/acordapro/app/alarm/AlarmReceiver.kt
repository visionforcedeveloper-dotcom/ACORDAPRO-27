package com.acordapro.app.alarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager
import android.util.Log

/**
 * Recebido pelo AlarmManager quando o horário do alarme chega.
 * DEVE iniciar o ForegroundService imediatamente e manter o WakeLock
 * até que o Service tenha adquirido o próprio lock.
 */
class AlarmReceiver : BroadcastReceiver() {

    companion object {
        const val TAG = "AlarmReceiver"
        const val ACTION_ALARM_TRIGGER = "com.acordapro.app.ALARM_TRIGGER"
        const val EXTRA_ALARM_ID = "alarm_id"

        // WakeLock estático — compartilhado entre Receiver e Service
        // para garantir que a CPU não dorme entre os dois
        @Volatile
        private var wakeLock: PowerManager.WakeLock? = null

        fun acquireStaticWakeLock(context: Context) {
            val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
            // Libera anterior se existir
            wakeLock?.let { if (it.isHeld) it.release() }
            wakeLock = pm.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP,
                "AcordaPro:AlarmReceiver"
            ).also {
                it.setReferenceCounted(false)
                it.acquire(60_000L) // 60s — Service assumirá antes disso
            }
            Log.d(TAG, "Static WakeLock acquired")
        }

        fun releaseStaticWakeLock() {
            try {
                if (wakeLock?.isHeld == true) wakeLock?.release()
            } catch (e: Exception) {
                Log.w(TAG, "Error releasing static WakeLock: ${e.message}")
            }
            wakeLock = null
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_ALARM_TRIGGER) return

        val alarmId = intent.getStringExtra(EXTRA_ALARM_ID) ?: run {
            Log.w(TAG, "Received alarm trigger without ID")
            return
        }

        Log.d(TAG, "Alarm triggered: $alarmId")

        // 1. Adquire WakeLock ANTES de tudo para garantir que a CPU não dorme
        acquireStaticWakeLock(context)

        // 2. Inicia o ForegroundService — ele vai adquirir seu próprio WakeLock
        val serviceIntent = Intent(context, AlarmForegroundService::class.java).apply {
            action = AlarmForegroundService.ACTION_START
            putExtra(AlarmForegroundService.EXTRA_ALARM_ID, alarmId)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(serviceIntent)
        } else {
            context.startService(serviceIntent)
        }

        // Nota: NÃO liberamos o wakeLock aqui.
        // O AlarmForegroundService.onCreate() vai chamar releaseStaticWakeLock()
        // depois de adquirir o próprio lock.
    }
}
