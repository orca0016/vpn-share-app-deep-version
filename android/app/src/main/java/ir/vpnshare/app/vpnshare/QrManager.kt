package ir.vpnshare.app.vpnshare

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Matrix
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.EncodeHintType
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import java.util.HashMap

/**
 * Native QR generation / decoding (ZXing core, no camera preview code needed).
 * The on-screen QR is rendered by the WebView; this manager produces the bitmap
 * that gets shared and decodes photos taken with the system camera.
 */
object QrManager {

    /** Renders [text] as a QR bitmap (black on white, always scannable). */
    fun encode(text: String, size: Int = 720): Bitmap? {
        return try {
            val hints = HashMap<EncodeHintType, Any>()
            hints[EncodeHintType.MARGIN] = 2
            hints[EncodeHintType.CHARACTER_SET] = "UTF-8"
            hints[EncodeHintType.ERROR_CORRECTION] = ErrorCorrectionLevel.M

            val matrix = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, size, size, hints)
            val width = matrix.width
            val height = matrix.height
            val pixels = IntArray(width * height)
            for (y in 0 until height) {
                val offset = y * width
                for (x in 0 until width) {
                    pixels[offset + x] = if (matrix.get(x, y)) Color.BLACK else Color.WHITE
                }
            }
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            bitmap.setPixels(pixels, 0, width, 0, 0, width, height)
            bitmap
        } catch (e: Exception) {
            null
        }
    }

    /** Decodes the first QR code found in [bitmap], trying all four rotations. */
    fun decode(bitmap: Bitmap): String? {
        val base = scaleDown(bitmap, 1600)
        var current: Bitmap? = base
        var rotation = 0
        while (current != null && rotation < 360) {
            val text = decodeOnce(current)
            if (text != null) return text
            rotation += 90
            current = if (rotation < 360) rotate(current, 90) else null
        }
        return null
    }

    private fun decodeOnce(bitmap: Bitmap): String? {
        return try {
            val width = bitmap.width
            val height = bitmap.height
            val pixels = IntArray(width * height)
            bitmap.getPixels(pixels, 0, width, 0, 0, width, height)

            val source = RGBLuminanceSource(width, height, pixels)
            val binary = BinaryBitmap(HybridBinarizer(source))
            val hints = HashMap<DecodeHintType, Any>()
            hints[DecodeHintType.TRY_HARDER] = java.lang.Boolean.TRUE
            hints[DecodeHintType.CHARACTER_SET] = "UTF-8"

            QRCodeReader().decode(binary, hints).text
        } catch (e: Exception) {
            null
        }
    }

    private fun scaleDown(source: Bitmap, maxSize: Int): Bitmap {
        val width = source.width
        val height = source.height
        val largest = if (width > height) width else height
        if (largest <= maxSize || largest == 0) return source
        val ratio = maxSize.toFloat() / largest
        val targetWidth = (width * ratio).toInt().coerceAtLeast(1)
        val targetHeight = (height * ratio).toInt().coerceAtLeast(1)
        return try {
            Bitmap.createScaledBitmap(source, targetWidth, targetHeight, true)
        } catch (e: Exception) {
            source
        }
    }

    private fun rotate(source: Bitmap, degrees: Int): Bitmap? {
        return try {
            val matrix = Matrix()
            matrix.postRotate(degrees.toFloat())
            Bitmap.createBitmap(source, 0, 0, source.width, source.height, matrix, true)
        } catch (e: Exception) {
            null
        }
    }
}
