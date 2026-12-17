package com.acordapro.app

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import android.util.Log
import com.facebook.react.bridge.*
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.objectdetector.ObjectDetector
import com.google.mediapipe.tasks.vision.objectdetector.ObjectDetectorOptions
import java.io.File
import java.io.FileOutputStream
import java.net.URL
import java.util.concurrent.Executors

/**
 * ObjectDetectionModule
 *
 * Detecção de objetos on-device via MediaPipe Object Detector.
 * Modelo: EfficientDet-Lite0 (90 classes COCO, ~4MB)
 * Sem API externa, sem internet (após download do modelo).
 *
 * Uso JS:
 *   const result = await NativeModules.ObjectDetectionModule.detectObjects(base64)
 *   // result: [{ label: 'cup', score: 0.92, left, top, right, bottom }]
 */
class ObjectDetectionModule(private val ctx: ReactApplicationContext) :
    ReactContextBaseJavaModule(ctx) {

    override fun getName() = "ObjectDetectionModule"

    companion object {
        private const val TAG = "ObjectDetectionModule"
        private const val MODEL_URL =
            "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float32/latest/efficientdet_lite0.tflite"
        private const val MODEL_FILENAME = "efficientdet_lite0.tflite"
        private const val MAX_DIM = 320
        private const val MIN_SCORE = 0.4f
        private const val MAX_RESULTS = 10
    }

    @Volatile private var detector: ObjectDetector? = null
    @Volatile private var isDownloading = false
    private val lock = Object()
    private val pendingCallbacks = mutableListOf<() -> Unit>()
    private val executor = Executors.newSingleThreadExecutor()

    init {
        executor.submit { ensureModelReady { } }
    }

    @ReactMethod
    fun detectObjects(base64: String, promise: Promise) {
        executor.submit {
            ensureModelReady {
                val det = detector
                if (det == null) {
                    promise.resolve(Arguments.createArray())
                    return@ensureModelReady
                }
                try {
                    val bytes = Base64.decode(base64, Base64.DEFAULT)
                    val rawBitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                        ?: run { promise.resolve(Arguments.createArray()); return@ensureModelReady }

                    // Redimensiona para MAX_DIM preservando proporção
                    val scale = MAX_DIM.toFloat() / maxOf(rawBitmap.width, rawBitmap.height)
                    val w = (rawBitmap.width * scale).toInt()
                    val h = (rawBitmap.height * scale).toInt()
                    val bitmap = Bitmap.createScaledBitmap(rawBitmap, w, h, true)
                    rawBitmap.recycle()

                    val mpImage = BitmapImageBuilder(bitmap).build()
                    val result = det.detect(mpImage)
                    bitmap.recycle()

                    val arr = Arguments.createArray()
                    for (detection in result.detections()) {
                        val cat = detection.categories().maxByOrNull { it.score() } ?: continue
                        if (cat.score() < MIN_SCORE) continue

                        val box = detection.boundingBox()
                        val map = Arguments.createMap()
                        map.putString("label",  cat.categoryName())
                        map.putDouble("score",  cat.score().toDouble())
                        map.putDouble("left",   (box.left   / w).toDouble())
                        map.putDouble("top",    (box.top    / h).toDouble())
                        map.putDouble("right",  (box.right  / w).toDouble())
                        map.putDouble("bottom", (box.bottom / h).toDouble())
                        arr.pushMap(map)
                    }
                    promise.resolve(arr)
                } catch (e: Exception) {
                    Log.w(TAG, "detectObjects error: ${e.message}")
                    promise.resolve(Arguments.createArray())
                }
            }
        }
    }

    // ── Modelo ────────────────────────────────────────────────────────────────

    private fun modelFile(): File = File(ctx.filesDir, MODEL_FILENAME)

    private fun ensureModelReady(completion: () -> Unit) {
        synchronized(lock) {
            if (detector != null) { completion(); return }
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
            Log.e(TAG, "Model download error: ${e.message}")
            synchronized(lock) { isDownloading = false }
        }
    }

    private fun loadModel(file: File) {
        try {
            val base = BaseOptions.builder()
                .setModelAssetPath(file.absolutePath)
                .build()
            val opts = ObjectDetectorOptions.builder()
                .setBaseOptions(base)
                .setRunningMode(RunningMode.IMAGE)
                .setMaxResults(MAX_RESULTS)
                .setScoreThreshold(MIN_SCORE)
                .build()
            detector = ObjectDetector.createFromOptions(ctx, opts)
            Log.d(TAG, "Object detector loaded")
        } catch (e: Exception) {
            Log.e(TAG, "loadModel error: ${e.message}")
            detector = null
        }
    }

    @ReactMethod fun addListener(eventName: String) {}
    @ReactMethod fun removeListeners(count: Int) {}
}
