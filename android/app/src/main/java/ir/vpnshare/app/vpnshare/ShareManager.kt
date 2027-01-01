package ir.vpnshare.app.vpnshare

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream

/** Shares the connection profile (QR image + text) through the Android share sheet. */
object ShareManager {

    fun shareProfile(context: Context, text: String?, imageDataUrl: String?, fileName: String, mimeType: String) {
        val image = buildImageFile(context, text, imageDataUrl, sanitize(fileName))
        val uri: Uri? = image?.let { file ->
            try {
                FileProvider.getUriForFile(context, context.packageName + ".fileprovider", file)
            } catch (e: Exception) {
                null
            }
        }

        val sendIntent = Intent(Intent.ACTION_SEND)
        if (uri != null) {
            sendIntent.type = if (mimeType.isBlank()) "image/png" else mimeType
            sendIntent.putExtra(Intent.EXTRA_STREAM, uri)
            sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        } else {
            sendIntent.type = "text/plain"
        }
        if (!text.isNullOrBlank()) {
            sendIntent.putExtra(Intent.EXTRA_TEXT, text)
        }
        if (text.isNullOrBlank() && uri == null) {
            throw IllegalStateException("محتوایی برای اشتراک‌گذاری وجود ندارد.")
        }

        val chooser = Intent.createChooser(sendIntent, "اشتراک‌گذاری پروفایل VpnShare")
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        context.startActivity(chooser)
    }

    /**
     * Prefers the PNG sent by the WebView; otherwise renders the profile text as
     * a QR bitmap so sharing always produces a scannable image.
     */
    private fun buildImageFile(context: Context, text: String?, imageDataUrl: String?, safeName: String): File? {
        val bitmap: Bitmap = decodeDataUrl(imageDataUrl)
            ?: (if (!text.isNullOrBlank()) QrManager.encode(text) else null)
            ?: return null

        return try {
            val directory = File(context.cacheDir, "share")
            if (!directory.exists()) directory.mkdirs()
            val file = File(directory, "$safeName.png")
            FileOutputStream(file).use { output ->
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)
            }
            file
        } catch (e: Exception) {
            null
        }
    }

    private fun decodeDataUrl(dataUrl: String?): Bitmap? {
        if (dataUrl.isNullOrBlank()) return null
        val payload = if (dataUrl.contains("base64,")) dataUrl.substringAfter("base64,") else dataUrl
        return try {
            val bytes = Base64.decode(payload, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        } catch (e: Exception) {
            null
        }
    }

    private fun sanitize(name: String): String {
        val cleaned = name.replace(Regex("[^A-Za-z0-9._-]"), "_")
        return if (cleaned.isEmpty()) "vpnshare-profile" else cleaned
    }
}
