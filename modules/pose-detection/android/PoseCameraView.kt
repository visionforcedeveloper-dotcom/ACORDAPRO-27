package com.acordapro.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Matrix
import android.util.Log
import android.view.ViewGroup
import androidx.camera.core.*
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import java.io.File
import java.io.FileOutputStream
import java.net.URL
import java.util.concurrent.Executors

/**
 * PoseCameraView — View nativa Android
 *
 * CameraX PreviewView + ImageAnalysis na mesma sessão.
 * Compatível com New Architecture e Old Architecture.
 *
 * Eventos emitidos via onPoseDetected prop (DirectEventHandler).
 */
class PoseCameraView(context: Context) : ViewGroup(context) {

    companion object {
        private const val TAG = "PoseCameraView"
        private const val MODEL_URL =
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task"
        private const val MODEL_FILENAME = "pose_landmarker_lite.task"
        private val JOINT_NAMES = mapOf(
            0 to "nose", 1 to "left_eye_inner", 2 to "left_eye", 3 to "left_eye_outer",
            4 to "right_eye_inner", 5 to "right_eye", 6 to "right_eye_outer",
            7 to "left_ear", 8 to "right_ear", 9 to "mouth_left", 10 to "mouth_right",
            11 to "left_shoulder", 12 to "right_shoulder", 13 to "left_elbow", 14 to "right_elbow",
            15 to "left_wrist", 16 to "right_wrist", 17 to "left_pinky", 18 to "right_pinky",
            19 to "left_index", 20 to "right_index", 21 to "left_thumb", 22 to "right_thumb",
            23 to "left_hip", 24 to "right_hip", 25 to "left_knee", 26 to "right_knee",
            27 to "left_ankle", 28 to "right_ankle", 29 to "left_heel", 30 to "right_heel",
            31 to "left_foot_index", 32 to "right_foot_index"
        )
    }

    private val previewView = PreviewView(context)
    private var cameraProvider: ProcessCameraProvider? = null
    private val analysisExecutor = Executors.newSingleThreadExecutor()
    private var landmarker: PoseLandmarker? = null
    private var frameTimestamp = 0L
    private var isDownloading = false

    init {
        addView(previewView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        loadModelAsync()
    }

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
        previewView.layout(0, 0, r - l, b - t)
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        startCamera()
    }

    override fun onDetachedFromWindow() {
        stopCamera()
        super.onDetachedFromWindow()
    }

    private fun startCamera() {
        val lifecycleOwner = findLifecycleOwner() ?: return

        val future = ProcessCameraProvider.getInstance(context)
        future.addListener({
            try {
                val provider = future.get()
                cameraProvider = provider

                val preview = Preview.Builder().build().also {
                    it.setSurfaceProvider(previewView.surfaceProvider)
                }

                val analysis = ImageAnalysis.Builder()
                    .setTargetResolution(android.util.Size(480, 640))
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
                    .build()

                analysis.setAnalyzer(analysisExecutor) { imageProxy ->
                    processFrame(imageProxy)
                }

                val selector = CameraSelector.Builder()
                    .requireLensFacing(CameraSelector.LENS_FACING_FRONT)
                    .build()

                provider.unbindAll()
                provider.bindToLifecycle(lifecycleOwner, selector, preview, analysis)
            } catch (e: Exception) {
                Log.e(TAG, "Camera start error: ${e.message}")
            }
        }, ContextCompat.getMainExecutor(context))
    }

    private fun stopCamera() {
        cameraProvider?.unbindAll()
        cameraProvider = null
    }

    private fun findLifecycleOwner(): LifecycleOwner? {
        var ctx: android.content.Context? = context
        while (ctx != null) {
            if (ctx is LifecycleOwner) return ctx
            ctx = if (ctx is android.content.ContextWrapper) ctx.baseContext else null
        }
        return null
    }

    private fun processFrame(imageProxy: ImageProxy) {
        try {
            val lm = landmarker ?: run { imageProxy.close(); return }

            val bitmap = imageProxy.toBitmap()
            val w = bitmap.width
            val h = bitmap.height
            imageProxy.close()

            // Espelha câmera frontal
            val matrix = Matrix().apply { postScale(-1f, 1f, w / 2f, h / 2f) }
            val mirrored = Bitmap.createBitmap(bitmap, 0, 0, w, h, matrix, false)
            bitmap.recycle()

            val mpImage = BitmapImageBuilder(mirrored).build()
            frameTimestamp += 33L
            val result = lm.detectForVideo(mpImage, frameTimestamp)
            mirrored.recycle()

            val firstBody = result.landmarks().firstOrNull() ?: return

            val kpsArray = Arguments.createArray()
            firstBody.forEachIndexed { i, lmk ->
                val name = JOINT_NAMES[i] ?: "joint_$i"
                val vis = lmk.visibility().orElse(0f)
                val map = Arguments.createMap()
                map.putString("name", name)
                map.putDouble("x", lmk.x().toDouble().coerceIn(0.0, 1.0))
                map.putDouble("y", lmk.y().toDouble().coerceIn(0.0, 1.0))
                map.putDouble("z", lmk.z().toDouble())
                map.putDouble("visibility", vis.toDouble())
                map.putDouble("confidence", vis.toDouble())
                kpsArray.pushMap(map)
            }

            val eventPayload = Arguments.createMap()
            eventPayload.putArray("keypoints", kpsArray)
            eventPayload.putInt("imageWidth", w)
            eventPayload.putInt("imageHeight", h)

            sendEventToJS(eventPayload)

        } catch (e: Exception) {
            try { imageProxy.close() } catch (_: Exception) {}
            Log.w(TAG, "Frame error: ${e.message}")
        }
    }

    /**
     * Envia evento para o JS via callback da prop onPoseDetected.
     * Usa ReactContext.runOnJSQueueThread para garantir thread safety.
     * Funciona em Old Arch e New Arch.
     */
    private fun sendEventToJS(payload: WritableMap) {
        val reactContext = context as? ReactContext ?: return
        reactContext.runOnJSQueueThread {
            try {
                // Tenta via RCTEventEmitter (Old Arch + New Arch fallback)
                @Suppress("DEPRECATION")
                reactContext
                    .getJSModule(com.facebook.react.uimanager.events.RCTEventEmitter::class.java)
                    ?.receiveEvent(id, "onPoseDetected", payload)
            } catch (e: Exception) {
                Log.w(TAG, "sendEventToJS error: ${e.message}")
            }
        }
    }

    // ── Modelo ────────────────────────────────────────────────────────────────

    private fun modelFile(): File {
        val dir = try {
            (context as ReactContext).filesDir
        } catch (_: Exception) {
            context.filesDir
        }
        return File(dir, MODEL_FILENAME)
    }

    private fun loadModelAsync() {
        analysisExecutor.submit {
            val f = modelFile()
            if (f.exists()) { loadModel(f); return@submit }
            if (isDownloading) return@submit
            isDownloading = true
            try {
                URL(MODEL_URL).openStream().use { i ->
                    FileOutputStream(f).use { o -> i.copyTo(o) }
                }
                loadModel(f)
            } catch (e: Exception) {
                Log.e(TAG, "Model download error: ${e.message}")
            } finally { isDownloading = false }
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
                landmarker = PoseLandmarker.createFromOptions(context, opts)
                Log.d(TAG, "Model loaded (GPU=$useGpu)")
                return
            } catch (e: Exception) {
                Log.w(TAG, "loadModel GPU=$useGpu failed: ${e.message}")
                landmarker = null
            }
        }
    }
}
