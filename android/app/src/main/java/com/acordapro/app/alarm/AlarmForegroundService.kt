package com.acordapro.app.alarm

import android.app.Service
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.*
import android.util.Log

/**
 * ForegroundService responsável por:
 * 1. Emitir a notificação de alarme (obrigatória para Foreground Service)
 * 2. Iniciar o áudio imediatamente
 * 3. Iniciar a vibração
 * 4. Lançar a AlarmActivity sobre a tela bloqueada
 * 5. Manter WakeLock até o alarme ser desligado
 */
class AlarmForegroundService : Service() {

    companion object {
        const val TAG = "AlarmForegroundService"
        const val ACTION_START   = "com.acordapro.app.alarm.START"
        const val ACTION_DISMISS = "com.acordapro.app.alarm.DISMISS"
        const val ACTION_SNOOZE  = "com.acordapro.app.alarm.SNOOZE"
        const val EXTRA_ALARM_ID = "alarm_id"

        var instance: AlarmForegroundService? = null
    }

    private var mediaPlayer: MediaPlayer? = null
    private var vibrator: Vibrator? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var audioFocusRequest: AudioFocusRequest? = null
    private var currentAlarmId: String? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        instance = this
        AlarmNotification.createChannel(this)

        // Libera o WakeLock estático do Receiver — agora o Service está vivo
        AlarmReceiver.releaseStaticWakeLock()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                val alarmId = intent.getStringExtra(EXTRA_ALARM_ID)
                    ?: return START_NOT_STICKY
                // Se já estamos tocando esse alarme, ignora
                if (currentAlarmId == alarmId) return START_STICKY
                startAlarm(alarmId)
            }
            ACTION_DISMISS -> stopAlarm(intent.getStringExtra(EXTRA_ALARM_ID))
            ACTION_SNOOZE  -> snoozeAlarm(intent.getStringExtra(EXTRA_ALARM_ID))
        }
        return START_STICKY
    }

    private fun startAlarm(alarmId: String) {
        currentAlarmId = alarmId
        val alarm = AlarmRepository.findById(this, alarmId)

        // Android 12+ exige startForeground() antes de qualquer return.
        // Usamos uma notificação mínima — será removida logo abaixo se o alarme for inválido.
        val notification = AlarmNotification.build(
            this,
            alarm ?: AlarmData(
                id = alarmId, hour = 0, minute = 0,
                label = "AcordaPro", enabled = false,  // enabled=false no dummy — extra segurança
                repeatDays = emptyList(), sound = "default",
                vibrate = false, snoozeEnabled = false, snoozeMinutes = 5
            )
        )
        startForeground(AlarmNotification.NOTIFICATION_ID, notification)

        // ── GUARDA PRINCIPAL: alarme não existe no repositório ────────────
        // Se alarm == null, o AlarmManager disparou um PendingIntent para um alarme
        // que já foi deletado. Não deve tocar nada.
        if (alarm == null) {
            Log.w(TAG, "Alarm $alarmId not found in repository — ignoring stale trigger")
            stopForeground(true)
            stopSelf()
            return
        }

        // ── GUARDA SECUNDÁRIO: alarme está desativado ──────────────────────
        if (!alarm.enabled) {
            Log.w(TAG, "Alarm $alarmId is disabled — cancelling trigger")
            // Cancela entradas residuais no AlarmManager
            AlarmScheduler.cancel(this, alarmId)
            stopForeground(true)
            stopSelf()
            return
        }

        // ── 3. Áudio ──────────────────────────────────────────────────────
        // WakeLock — adquire após confirmar que o alarme está ativo
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(
            PowerManager.FULL_WAKE_LOCK or
                    PowerManager.ACQUIRE_CAUSES_WAKEUP or
                    PowerManager.ON_AFTER_RELEASE,
            "AcordaPro:AlarmService"
        ).also {
            it.setReferenceCounted(false)
            it.acquire(15 * 60 * 1000L)
        }

        startAudio()

        // ── 4. Vibração ───────────────────────────────────────────────────
        if (alarm?.vibrate != false) startVibration()

        // ── 5. Lança AlarmActivity sobre lock screen ──────────────────────
        launchAlarmActivity(alarmId)

        Log.d(TAG, "Alarm started: $alarmId")
    }

    private fun launchAlarmActivity(alarmId: String) {
        val actIntent = Intent(this, AlarmActivity::class.java).apply {
            // Flags críticas para abrir sobre lock screen sem app em foreground
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_NO_USER_ACTION or
                    Intent.FLAG_ACTIVITY_NO_HISTORY or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(AlarmActivity.EXTRA_ALARM_ID, alarmId)
        }
        startActivity(actIntent)
    }

    private fun startAudio() {
        val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val alarm = currentAlarmId?.let { AlarmRepository.findById(this, it) }

        // Solicita foco de áudio EXCLUSIVAMENTE no canal de ALARME
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val attrs = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
            val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attrs)
                .setAcceptsDelayedFocusGain(false)
                .setWillPauseWhenDucked(false)
                .setOnAudioFocusChangeListener { /* mantém foco — alarme nunca cede */ }
                .build()
            am.requestAudioFocus(req)
            audioFocusRequest = req
        } else {
            @Suppress("DEPRECATION")
            am.requestAudioFocus(null, AudioManager.STREAM_ALARM, AudioManager.AUDIOFOCUS_GAIN)
        }

        // Aplica o volume configurado pelo usuário (0.0–1.0, padrão 1.0 = máximo)
        val userVolume = alarm?.volume ?: 1.0f

        try {
            val maxVol = am.getStreamMaxVolume(AudioManager.STREAM_ALARM)
            val targetVol = (maxVol * userVolume).toInt().coerceIn(1, maxVol)
            am.setStreamVolume(AudioManager.STREAM_ALARM, targetVol, 0)
        } catch (e: Exception) {
            Log.w(TAG, "Could not set alarm volume: ${e.message}")
        }

        // Tenta tocar o som configurado pelo usuário (MP3 dos assets do React Native)
        // Os sons ficam em assets/sons/ dentro do APK após o build
        val soundId = alarm?.sound ?: "alarm_clock"
        val soundFileName = soundIdToFileName(soundId)

        try {
            mediaPlayer = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                )
                // Tenta carregar o som dos assets do React Native
                val afd = assets.openFd("sounds/$soundFileName")
                setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                afd.close()
                isLooping = true
                prepare()
                start()
            }
            Log.d(TAG, "Audio started from assets: sounds/$soundFileName")
        } catch (e: Exception) {
            Log.w(TAG, "Could not load custom sound '$soundFileName', falling back to default: ${e.message}")
            // Fallback: ringtone padrão de alarme
            try {
                val ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                    ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
                mediaPlayer = MediaPlayer().apply {
                    setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    )
                    setDataSource(this@AlarmForegroundService, ringtoneUri)
                    isLooping = true
                    prepare()
                    start()
                }
                Log.d(TAG, "Audio started from default ringtone")
            } catch (e2: Exception) {
                Log.e(TAG, "Failed to start any audio: ${e2.message}")
            }
        }
    }

    /**
     * Mapeia o soundId do React Native para o nome do arquivo MP3.
     * Os arquivos ficam em android/app/src/main/assets/sounds/
     */
    private fun soundIdToFileName(soundId: String): String {
        return when (soundId) {
            "alarm_clock_short"                    -> "alarm_clock_short.mp3"
            "alarm_clock"                          -> "alarm_clock.mp3"
            "alarm"                                -> "alarm.mp3"
            "alarme"                               -> "alarme.mp3"
            "alerta_perigo"                        -> "alerta_perigo.mp3"
            "bagUnca_alarmes", "bagunca_alarmes"   -> "bagunca_alarmes.mp3"
            "batidas"                              -> "batidas.mp3"
            "despertador_am", "despertador_americano" -> "despertador_americano.mp3"
            "funny_alarme"                         -> "funny_alarme.mp3"
            "perigo"                               -> "perigo.mp3"
            "sirene"                               -> "sirene.mp3"
            // ── Sons novos ──
            "aarme_de_relogio"                     -> "Aarme de Relogio.mp3"
            "alarme_apito"                         -> "Alarme Apito.mp3"
            "alarme_digital"                       -> "Alarme Digital.mp3"
            "alarme_louco"                         -> "Alarme Louco.mp3"
            "buzina_de_carro"                      -> "Buzina de carro.mp3"
            "galinha"                              -> "Galinha.mp3"
            "trompete_01"                          -> "Trompete 01.mp3"
            "trompete_02"                          -> "Trompete 02.mp3"
            else                                   -> "alarm_clock.mp3"
        }
    }

    private fun startVibration() {
        vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            vm.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }

        val pattern = longArrayOf(0, 800, 400, 800, 400, 800)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator?.vibrate(VibrationEffect.createWaveform(pattern, 0))
        } else {
            @Suppress("DEPRECATION")
            vibrator?.vibrate(pattern, 0)
        }
    }

    fun stopAlarm(alarmId: String?) {
        Log.d(TAG, "Stopping alarm: $alarmId")
        stopAudio()
        stopVibration()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
        releaseWakeLock()
        stopSelf()
        instance = null
        currentAlarmId = null
    }

    private fun snoozeAlarm(alarmId: String?) {
        val id = alarmId ?: currentAlarmId ?: return
        val alarm = AlarmRepository.findById(this, id)
        if (alarm != null) {
            val snoozeMs = alarm.snoozeMinutes * 60 * 1000L
            AlarmScheduler.scheduleAt(this, alarm, System.currentTimeMillis() + snoozeMs)
        }
        stopAlarm(id)
    }

    private fun stopAudio() {
        try {
            mediaPlayer?.apply {
                if (isPlaying) stop()
                release()
            }
        } catch (e: Exception) {
            Log.w(TAG, "Error stopping audio: ${e.message}")
        }
        mediaPlayer = null

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            audioFocusRequest?.let {
                (getSystemService(Context.AUDIO_SERVICE) as AudioManager)
                    .abandonAudioFocusRequest(it)
            }
        }
        audioFocusRequest = null
    }

    private fun stopVibration() {
        try { vibrator?.cancel() } catch (e: Exception) {
            Log.w(TAG, "Error stopping vibration: ${e.message}")
        }
        vibrator = null
    }

    private fun releaseWakeLock() {
        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        } catch (e: Exception) {
            Log.w(TAG, "Error releasing WakeLock: ${e.message}")
        }
        wakeLock = null
    }

    override fun onDestroy() {
        stopAudio()
        stopVibration()
        releaseWakeLock()
        AlarmReceiver.releaseStaticWakeLock() // safety net
        instance = null
        super.onDestroy()
    }

    // Se o sistema matar o Service, ele é reiniciado
    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        Log.d(TAG, "Task removed — service will restart if needed")
    }
}
