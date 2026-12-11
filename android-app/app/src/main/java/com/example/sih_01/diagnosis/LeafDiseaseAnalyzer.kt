package com.example.sih_01.diagnosis

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import org.tensorflow.lite.Interpreter
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.MappedByteBuffer
import java.nio.channels.FileChannel

/**
 * On-device MobileNetV3 INT8 TFLite classifier + HSV leaf severity estimator for offline diagnosis.
 */
class LeafDiseaseAnalyzer(private val context: Context) {

    private var interpreter: Interpreter? = null
    private var labels: List<String> = emptyList()

    private fun ensureLoaded() {
        if (interpreter == null) {
            val modelBuffer = loadMappedAsset("models/farmmind_mobilenetv3_int8.tflite")
            val opts = Interpreter.Options().apply {
                setNumThreads(4)
                setUseXNNPACK(false)
            }
            interpreter = Interpreter(modelBuffer, opts)
        }
        if (labels.isEmpty()) {
            val raw = context.assets.open("models/labels.json").bufferedReader().use { it.readText() }
            val arr = JSONArray(raw)
            labels = List(arr.length()) { i -> arr.getString(i) }
        }
    }

    private fun loadMappedAsset(assetPath: String): MappedByteBuffer {
        val fd = context.assets.openFd(assetPath)
        FileInputStream(fd.fileDescriptor).use { input ->
            val channel = input.channel
            return channel.map(FileChannel.MapMode.READ_ONLY, fd.startOffset, fd.declaredLength)
        }
    }

    fun analyzeBase64(base64Data: String, cropHint: String?): String {
        return try {
            ensureLoaded()
            val cleanB64 = if (base64Data.contains(",")) base64Data.substringAfter(",") else base64Data
            val bytes = Base64.decode(cleanB64, Base64.DEFAULT)

            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            var sampleSize = 1
            val maxDim = maxOf(bounds.outWidth, bounds.outHeight)
            while (maxDim / sampleSize > 640) {
                sampleSize *= 2
            }
            val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
            val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOpts)
                ?: return JSONObject().put("error", "Invalid bitmap").toString()

            val leafValidationErr = validateLeafBitmap(bitmap)
            if (leafValidationErr != null) {
                return JSONObject()
                    .put("invalidLeaf", true)
                    .put("error", leafValidationErr)
                    .toString()
            }

            val t0 = System.nanoTime()
            val resized = Bitmap.createScaledBitmap(bitmap, 224, 224, true)
            val inputBuffer = ByteBuffer.allocateDirect(4 * 224 * 224 * 3).order(ByteOrder.nativeOrder())
            val pixels = IntArray(224 * 224)
            resized.getPixels(pixels, 0, 224, 0, 0, 224, 224)

            for (px in pixels) {
                inputBuffer.putFloat(Color.red(px) / 255.0f)
                inputBuffer.putFloat(Color.green(px) / 255.0f)
                inputBuffer.putFloat(Color.blue(px) / 255.0f)
            }
            inputBuffer.rewind()

            val numClasses = labels.size
            val output = Array(1) { FloatArray(numClasses) }
            interpreter?.run(inputBuffer, output)
            val latencyMs = (System.nanoTime() - t0) / 1_000_000.0

            val probs = output[0]
            val scopedIdx = if (!cropHint.isNullOrBlank()) {
                val prefix = "${cropHint.trim().lowercase()}___"
                val matches = probs.indices.filter { labels[it].lowercase().startsWith(prefix) }
                if (matches.isNotEmpty()) matches else probs.indices.toList()
            } else {
                probs.indices.toList()
            }

            val scopeSum = scopedIdx.sumOf { probs[it].toDouble() }.toFloat()
            val normProbs = FloatArray(probs.size) { i ->
                if (scopeSum > 1e-6f && scopedIdx.contains(i)) probs[i] / scopeSum else probs[i]
            }

            val sortedIdx = scopedIdx.sortedByDescending { normProbs[it] }
            val bestIdx = sortedIdx.first()

            val topLabel = labels[bestIdx]
            val parts = topLabel.split("___", limit = 2)
            val cropName = parts.getOrElse(0) { "Crop" }
            val diseaseRaw = parts.getOrElse(1) { "Unknown" }.replace("_", " ")
            val isHealthy = diseaseRaw.equals("Healthy", true) || diseaseRaw.equals("normal", true)

            val severityStats = estimateHsvSeverity(bitmap, diseaseRaw)
            val severityPct = if (isHealthy) 0.0 else severityStats.optDouble("severityPct", 18.0)

            val top3 = JSONArray()
            for (idx in sortedIdx.take(3)) {
                val p = labels[idx].split("___", limit = 2)
                top3.put(
                    JSONObject()
                        .put("label", labels[idx])
                        .put("crop", p.getOrElse(0) { "" })
                        .put("name", p.getOrElse(1) { "" }.replace("_", " "))
                        .put("confidence", kotlin.math.round(normProbs[idx] * 1000.0) / 10.0)
                )
            }

            var secondaryObj: Any = JSONObject.NULL
            if (sortedIdx.size > 1) {
                val secIdx = sortedIdx[1]
                val secProb = normProbs[secIdx]
                val secRaw = labels[secIdx].substringAfter("___", "").replace("_", " ")
                val secIsHealthy = secRaw.equals("Healthy", true) || secRaw.equals("normal", true)
                if (secProb >= 0.15f && !secIsHealthy) {
                    val secTitle = secRaw.replaceFirstChar { it.uppercase() }
                    val secConf = kotlin.math.round(secProb * 1000.0) / 10.0
                    secondaryObj = JSONObject()
                        .put("name", "$cropName $secTitle")
                        .put("confidence", secConf)
                        .put("note", "Secondary symptom probability (${secConf}%) detected within $cropName classes.")
                }
            }

            JSONObject()
                .put("label", topLabel)
                .put("crop", cropName)
                .put("name", if (isHealthy) "Healthy Leaf" else diseaseRaw.replaceFirstChar { it.uppercase() })
                .put("type", if (isHealthy) "Healthy" else if (diseaseRaw.contains("aphid", true) || diseaseRaw.contains("worm", true) || diseaseRaw.contains("hispa", true) || diseaseRaw.contains("dead heart", true)) "Pest" else "Disease")
                .put("confidence", kotlin.math.round(normProbs[bestIdx] * 1000.0) / 10.0)
                .put("severity", severityPct)
                .put("severityLabel", if (isHealthy) "None" else severityStats.optString("severityLabel", "Mild"))
                .put("severityDetails", severityStats)
                .put("secondaryPest", secondaryObj)
                .put("topPredictions", top3)
                .put("engine", "On-Device MobileNetV3 INT8 TFLite (Android)")
                .put("latencyMs", kotlin.math.round(latencyMs * 10.0) / 10.0)
                .toString()
        } catch (t: Throwable) {
            JSONObject().put("error", t.message ?: "TFLite inference error").toString()
        }
    }

    private fun validateLeafBitmap(bitmap: Bitmap): String? {
        val size = 128
        val sample = Bitmap.createScaledBitmap(bitmap, size, size, true)
        val hsv = FloatArray(3)
        val total = size * size
        var greenPx = 0
        var plantPx = 0
        var centerPlantPx = 0
        var centerTotal = 0
        var blueMagentaPx = 0
        var satSum = 0.0
        var valSum = 0.0
        var valSqSum = 0.0

        for (y in 0 until size) {
            for (x in 0 until size) {
                val px = sample.getPixel(x, y)
                Color.colorToHSV(px, hsv)
                val h = hsv[0]
                val s = hsv[1]
                val v = hsv[2]
                satSum += s
                valSum += v
                valSqSum += v * v

                val isGreen = h in 56f..184f && s >= 0.11f && v in 0.11f..0.96f
                val isPlant = h in 40f..190f && s >= 0.10f && v in 0.10f..0.97f
                val isBlueMag = h in 192f..330f && s >= 0.12f && v >= 0.10f

                if (isGreen) greenPx++
                if (isPlant) plantPx++
                if (isBlueMag) blueMagentaPx++
                if (y in 23..105 && x in 23..105) {
                    centerTotal++
                    if (isPlant) centerPlantPx++
                }
            }
        }

        val meanSat = satSum / total
        val meanVal = valSum / total
        val valStd = kotlin.math.sqrt(maxOf(0.0, (valSqSum / total) - (meanVal * meanVal)))
        if (valStd < 0.047 || meanSat < 0.055) {
            return "Out-of-context or unclear image (too dark, blank, or low detail). Please upload a clear Cotton, Maize, or Rice leaf photo."
        }

        val greenPct = (greenPx * 100.0) / total
        val plantPct = (plantPx * 100.0) / total
        val centerPlantPct = if (centerTotal > 0) (centerPlantPx * 100.0) / centerTotal else 0.0
        val blueMagPct = (blueMagentaPx * 100.0) / total

        if ((greenPct < 6.0 && plantPct < 12.0) || (centerPlantPct < 8.0 && greenPct < 10.0)) {
            return "Out-of-context image detected — no crop leaf foliage was found. Please upload a close-up photo of a Cotton, Maize, or Rice leaf."
        }
        if (blueMagPct > 45.0 && greenPct < 18.0) {
            return "Out-of-context background/scene detected instead of a leaf close-up. Please focus the camera directly on the crop leaf."
        }
        return null
    }

    private fun estimateHsvSeverity(bitmap: Bitmap, conditionName: String = ""): JSONObject {
        val sample = Bitmap.createScaledBitmap(bitmap, 128, 128, true)
        val hsv = FloatArray(3)
        var leafPx = 0
        var damagedPx = 0

        for (y in 0 until 128) {
            for (x in 0 until 128) {
                val px = sample.getPixel(x, y)
                Color.colorToHSV(px, hsv)
                val h = hsv[0] // 0..360
                val s = hsv[1] // 0..1
                val v = hsv[2] // 0..1
                if (v < 0.1f || v > 0.96f) continue

                val isGreen = h in 56f..170f && s >= 0.14f
                val isDamaged = (h in 0f..56f && s >= 0.14f) || (s < 0.18f && v in 0.45f..0.93f)
                if (isGreen || isDamaged) {
                    leafPx++
                    if (isDamaged && !isGreen) damagedPx++
                }
            }
        }
        var pct = if (leafPx < 80) 14.0 else ((damagedPx.toDouble() / leafPx) * 100.0).coerceIn(0.0, 95.0)
        val condLow = conditionName.lowercase()
        if ((condLow.contains("curl") || condLow.contains("aphid") || condLow.contains("wilt") || condLow.contains("tungro")) && pct < 12.0) {
            pct = maxOf(pct, 22.0)
        }
        val rounded = kotlin.math.round(pct * 10.0) / 10.0
        val label = when {
            rounded < 3.0 -> "None"
            rounded < 15.0 -> "Mild"
            rounded < 35.0 -> "Moderate"
            else -> "Severe"
        }
        return JSONObject()
            .put("severityPct", rounded)
            .put("severityLabel", label)
            .put("leafCoveragePct", kotlin.math.round((leafPx / (128.0 * 128.0)) * 1000.0) / 10.0)
            .put("lesionCount", (damagedPx / 45).coerceAtLeast(if (rounded > 3.0) 1 else 0))
    }

    fun close() {
        interpreter?.close()
        interpreter = null
    }
}
