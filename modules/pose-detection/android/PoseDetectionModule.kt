package com.acordapro.app

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.util.Base64
import com.facebook.react.bridge.*
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import java.io.File
import java.io.FileOutputStream
import java.net.URL
import java.util.concurrent.Executors

/**
 * PoseDetectionModule.kt
 *
 * Arquitetura híbrida:
 *   expo-camera CameraView → preview ao vivo (sem congelo)
 *   takePictureAsync → frame base64 → detectPose() → keypoints → JS SVG
 *
 * O módulo recebe frames base64 do JS e retorna keypoints via Promise.
 * Não abre sessão de câmera própria — evita conflito com expo-camera.
 */
class PoseDetectionModule(private val ctx: ReactApplicationContext) :
    ReactContextBaseJavaModule(ctx) {

    override fun getName() = "PoseDetectionModule"

    private val MODEL_URL =
        "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task"
    private val MODEL_FILENAME = "pose_landmarker_lite.task"
    private val MAX_DIM = 256

    private val JOINT_NAMES = mapOf(
        0  to "nose",           1  to "left_eye_inner",  2  to "left_eye",
        3  to "left_eye_outer", 4  to "right_eye_inner", 5  to "right_eye",
        6  to "right_eye_outer",7  to "left_ear",        8  to "right_ear",
        9  to "mouth_left",     10 to "mouth_right",
        11 to "left_shoulder",  12 to "right_shoulder",
        13 to "left_elbow",     14 to "right_elbow",
        15 to "left_wrist",     16 to "right_wrist",
        17 to "left_pinky",     18 to "right_pinky",
        19 to "left_index",     20 to "right_index",
        21 to "left_thumb",     22 to "right_thumb",
        23 to "left_hip",       24 to "right_hip",
        25 to "left_knee",      26 to "right_knee",
        27 to "left_ankle",     28 to "right_ankle",
        29 to "left_heel",      30 to "right_heel",
        31 to "left_foot_index",32 to "right_foot_index",
    )

    @Volatile private var landmarker: PoseLandmarker? = null
    @Volatile private var isDownloading = false
    private val pendingCallbacks = mutableListOf<() -> Unit>()
    private val lock = Object()
    private val executor = Executors.newSingleThreadExecutor()
    private var frameTimestamp = 0L

    init {
        executor.submit { ensureModelReady { } }
    }

    @ReactMethod
    fun detectPose(base64: String, promise: Promise) {
        executor.submit {
            ensureModelReady {
                val lm = landmarker
                if (lm == null) {
                    promise.resolve(Arguments.createArray())
                    return@ensureModelReady
                }
                try {
                    val bytes = Base64.decode(base64, Base64.DEFAULT)
                    val rawBitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                        ?: run { promise.resolve(Arguments.createArray()); return@ensureModelReady }

                    val scale = MAX_DIM.toFloat() / maxOf(rawBitmap.width, rawBitmap.height)
                    val matrix = Matrix().apply {
                        postScale(scale, scale)
                        postScale(-1f, 1f, rawBitmap.width * scale / 2f, rawBitmap.height * scale / 2f)
                    }
                    val bitmap = Bitmap.createBitmap(rawBitmap, 0, 0, rawBitmap.width, rawBitmap.height, matrix, true)
                    rawBitmap.recycle()

                    val mpImage = BitmapImageBuilder(bitmap).build()
                    frameTimestamp += 33L
                    val result = lm.detectForVideo(mpImage, frameTimestamp)
                    bitmap.recycle()

                    val firstBody = result.landmarks().firstOrNull()
                    val arr = Arguments.createArray()
                    if (firstBody != null) {
                        firstBody.forEachIndexed { i, lmk ->
                            val name = JOINT_NAMES[i] ?: "joint_$i"
                            val vis  = lmk.visibility().orElse(0f)
                            val map  = Arguments.createMap()
                            map.putString("name", name)
                            map.putDouble("x",          lmk.x().toDouble().coerceIn(0.0, 1.0))
                            map.putDouble("y",          lmk.y().toDouble().coerceIn(0.0, 1.0))
                            map.putDouble("z",          lmk.z().toDouble())
                            map.putDouble("visibility", vis.toDouble())
                            map.putDouble("confidence", vis.toDouble())
                            arr.pushMap(map)
                        }
                    }
                    promise.resolve(arr)
                } catch (e: Exception) {
                    promise.resolve(Arguments.createArray())
                }
            }
        }
    }

    private fun modelFile(): File = File(ctx.filesDir, MODEL_FILENAME)

    private fun ensureModelReady(completion: () -> Unit) {
        synchronized(lock) {
            if (landmarker != null) { completion(); return }
            val f = modelFile()
            if (f.exists()) { loadModel(f); completion(); return }
            pendingCallbacks.add(completion)
            if (isDownloading) return
            isDownloading = true
        }
        downloadModel()
    }

    private fun downloadModel() {
        try {
            val dest = modelFile()
            URL(MODEL_URL).openStream().use { i -> FileOutputStream(dest).use { o -> i.copyTo(o) } }
            synchronized(lock) {
                loadModel(dest)
                isDownloading = false
                val cbs = pendingCallbacks.toList()
                pendingCallbacks.clear()
                cbs.forEach { it() }
            }
        } catch (e: Exception) {
            synchronized(lock) { isDownloading = false }
        }
    }

    private fun loadModel(file: File) {
        for (useGpu in listOf(true, false)) {
            try {
                val base = BaseOptions.builder()
                    .setModelAssetPath(file.absolutePath)
                    .apply { if (useGpu) setDelegate(com.google.mediapipe.tasks.core.Delegate.GPU) }
                    .build()
                val opts = PoseLandmarker.PoseLandmarkerOptions.builder()
                    .setBaseOptions(base)
                    .setRunningMode(RunningMode.VIDEO)
                    .setNumPoses(1)
                    .setMinPoseDetectionConfidence(0.5f)
                    .setMinPosePresenceConfidence(0.5f)
                    .setMinTrackingConfidence(0.5f)
                    .build()
                landmarker = PoseLandmarker.createFromOptions(ctx, opts)
                return
            } catch (e: Exception) { landmarker = null }
        }
    }

    @ReactMethod fun addListener(eventName: String) {}
    @ReactMethod fun removeListeners(count: Int) {}
}
