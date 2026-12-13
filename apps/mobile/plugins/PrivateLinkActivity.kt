// Appended to MainActivity.kt. Android keeps the root intent in Recents and
// can kill the receiving process before it delivers the new launcher intent.
class PrivateLinkActivity : android.app.Activity() {
  companion object {
    private const val KEY = "com.paddletoday.mobile.privateLink"
    private const val TIMEOUT_MS = 60_000L

    // Only ciphertext enters the app task. Its one-use key lives in a single
    // app-private, backup-excluded slot. A newer link replaces the old key.
    private fun slot(context: android.content.Context) =
      java.io.File(context.noBackupFilesDir, "incoming-link-key")

    private fun seal(context: android.content.Context, uri: android.net.Uri, target: android.content.Intent) {
      val id = java.util.UUID.randomUUID().toString()
      val key = javax.crypto.KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()
      val cipher = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(javax.crypto.Cipher.ENCRYPT_MODE, key)
      val encrypted = cipher.doFinal(uri.toString().toByteArray(Charsets.UTF_8))
      java.io.DataOutputStream(slot(context).outputStream()).use {
        it.writeUTF(id)
        it.writeLong(android.os.SystemClock.elapsedRealtime())
        it.write(key.encoded)
      }
      target.putExtra(KEY, id)
      target.putExtra("$KEY.data", cipher.iv + encrypted)
    }

    fun consume(context: android.content.Context, source: android.content.Intent): android.content.Intent {
      val id = source.getStringExtra(KEY) ?: return source
      val payload = source.getByteArrayExtra("$KEY.data") ?: return source
      if (payload.size < 28) return source
      val file = slot(context)
      if (!file.exists()) return source
      return try {
        val secret = ByteArray(32)
        java.io.DataInputStream(file.inputStream()).use {
          if (it.readUTF() != id) return source
          val age = android.os.SystemClock.elapsedRealtime() - it.readLong()
          if (age !in 0L..TIMEOUT_MS) {
            file.delete()
            return source
          }
          it.readFully(secret)
        }
        val cipher = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(javax.crypto.Cipher.DECRYPT_MODE, javax.crypto.spec.SecretKeySpec(secret, "AES"),
          javax.crypto.spec.GCMParameterSpec(128, payload, 0, 12))
        val plain = cipher.doFinal(payload, 12, payload.size - 12)
        if (!file.delete()) return source
        android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(String(plain, Charsets.UTF_8)))
      } catch (_: java.io.IOException) {
        source
      } catch (_: java.security.GeneralSecurityException) {
        source
      }
    }
  }

  override fun onCreate(state: android.os.Bundle?) {
    super.onCreate(state)
    try {
      val uri = intent.data ?: return
      if (intent.action != android.content.Intent.ACTION_VIEW ||
          intent.flags and android.content.Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
      if (uri.scheme != "paddletoday" &&
          !(uri.scheme == "https" && uri.host == "paddletoday.com" && uri.path?.startsWith("/trips") == true)) return
      val target = android.content.Intent(this, MainActivity::class.java).apply {
        action = android.content.Intent.ACTION_MAIN
        addCategory(android.content.Intent.CATEGORY_LAUNCHER)
        addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK or android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP)
      }
      try {
        seal(this, uri, target)
      } catch (_: java.io.IOException) {
        android.widget.Toast.makeText(this, "Could not open link. Check device storage and try again.", android.widget.Toast.LENGTH_LONG).show()
        return
      }
      startActivity(target)
    } finally {
      if (isTaskRoot) finishAndRemoveTask() else finish()
    }
  }
}
